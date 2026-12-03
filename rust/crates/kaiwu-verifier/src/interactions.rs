use std::{collections::BTreeSet, time::Duration};

use kaiwu_contracts::{
    AssertionValue, CausalEdge, CausalEdgeType, EUContractGraph, InteractionReplayResult,
    ParamValue, ReplayAction, ReplayPlanStep,
};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::time::Instant;

use crate::{
    VerifierError,
    cdp::{Cdp, VIEWPORTS},
};

const CONTROLS: &str = r#"button,a[href],input,select,textarea,[role="button"],[role="tab"],[role="switch"],[tabindex]"#;
const EDITABLE: &str = r#"input,textarea,[contenteditable]:not([contenteditable="false"])"#;
const ACTION_TIMEOUT: Duration = Duration::from_millis(1200);
const READBACK_TIMEOUT: Duration = Duration::from_millis(650);

#[derive(Clone)]
pub(crate) struct Element(String);

impl Element {
    pub(crate) fn expression(expression: String) -> Self {
        Self(expression)
    }

    pub(crate) fn bound(id: &str) -> Self {
        let id = json!(id);
        Self(format!(
            r#"(() => {{
            const matches = document.querySelectorAll('[data-eu-id="' + CSS.escape({id}) + '"]');
            return matches.length === 1 ? matches[0] : null;
        }})()"#
        ))
    }

    fn preferred(&self, selectors: &str, fallback: bool) -> Self {
        let selectors = json!(selectors);
        Self(format!(
            r#"((el) => el && (el.matches({selectors}) ? el :
            el.querySelector({selectors}) {}))({})"#,
            if fallback { "?? el" } else { "" },
            self.0
        ))
    }

    fn with_selector(&self, selectors: &str) -> Self {
        let selectors = json!(selectors);
        Self(format!(
            r#"((el) => {{
            const scoped = el?.querySelectorAll({selectors});
            const matches = scoped?.length ? scoped : document.querySelectorAll({selectors});
            return matches.length === 1 ? matches[0] : null;
        }})({})"#,
            self.0
        ))
    }

    pub(crate) fn nth(&self, selector: &str, index: usize) -> Self {
        Self(format!(
            "({})?.querySelectorAll({})[{index}]",
            self.0,
            json!(selector)
        ))
    }

    pub(crate) async fn eval<T: serde::de::DeserializeOwned>(
        &self,
        page: &mut Cdp,
        function: &str,
        args: Value,
    ) -> Result<T, VerifierError> {
        let result = page
            .eval_js(&format!("({function})({}, ...{args})", self.0), true)
            .await?;
        Ok(serde_json::from_value(result)?)
    }

    async fn exists(&self, page: &mut Cdp) -> Result<bool, VerifierError> {
        self.eval(page, "el => !!el", json!([])).await
    }

    pub(crate) async fn focus(&self, page: &mut Cdp) -> Result<(), VerifierError> {
        self.eval(page, r#"el => {
            if (!el || typeof el.focus !== 'function' || el.matches(':disabled')) throw Error('Control cannot receive focus');
            el.focus();
            if (el.ownerDocument.activeElement !== el) throw Error('Focus did not reach the control');
        }"#, json!([])).await
    }

    async fn scroll_into_view(&self, page: &mut Cdp) -> Result<(), VerifierError> {
        self.eval(
            page,
            r#"el => {
            if (!el) throw Error('Missing or ambiguous control');
            const box = el.getBoundingClientRect();
            if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) {
                el.scrollIntoView({block:'center', inline:'center', behavior:'instant'});
            }
        }"#,
            json!([]),
        )
        .await
    }

    async fn point(&self, page: &mut Cdp) -> Result<[f64; 2], VerifierError> {
        self.scroll_into_view(page).await?;
        let end = Instant::now() + ACTION_TIMEOUT;
        let mut previous = None;
        loop {
            let point: Option<[f64; 2]> = self
                .eval(
                    page,
                    r#"el => {
                if (!el || el.matches(':disabled,[aria-disabled="true"]') ||
                    !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return null;
                const rect = el.getBoundingClientRect();
                const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
                const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
                if (right <= left || bottom <= top) return null;
                const x = (left + right) / 2, y = (top + bottom) / 2;
                return el.contains(document.elementFromPoint(x, y)) ? [x, y] : null;
            }"#,
                    json!([]),
                )
                .await?;
            if let Some(point) = point
                && previous == Some(point)
            {
                return Ok(point);
            }
            if Instant::now() >= end {
                return Err(VerifierError::Probe(
                    "Control has no stable, unobstructed pointer target".into(),
                ));
            }
            previous = point;
            page.frames(1).await?;
        }
    }

    async fn hover(&self, page: &mut Cdp) -> Result<[f64; 2], VerifierError> {
        let point = self.point(page).await?;
        mouse(page, "mouseMoved", point, 0).await?;
        Ok(point)
    }

    pub(crate) async fn click(&self, page: &mut Cdp) -> Result<(), VerifierError> {
        let point = self.hover(page).await?;
        mouse(page, "mousePressed", point, 1).await?;
        mouse(page, "mouseReleased", point, 0).await
    }

    async fn fill(&self, page: &mut Cdp, value: &str) -> Result<(), VerifierError> {
        self.focus(page).await?;
        self.eval::<()>(page, r#"el => {
            if (!(el.isContentEditable || el.matches('input,textarea')) || el.readOnly) throw Error('Control cannot be filled');
        }"#, json!([])).await?;
        press(
            page,
            if cfg!(target_os = "macos") {
                "Meta+a"
            } else {
                "Control+a"
            },
        )
        .await?;
        if value.is_empty() {
            press(page, "Backspace").await?;
        } else {
            page.call("Input.insertText", json!({"text":value})).await?;
        }
        let applied: bool = self
            .eval(
                page,
                "(el, expected) => (el.isContentEditable ? el.textContent : el.value) === expected",
                json!([value]),
            )
            .await?;
        if !applied {
            return Err(VerifierError::Probe(
                "Input control did not retain its replay value".into(),
            ));
        }
        Ok(())
    }
}

async fn mouse(
    page: &mut Cdp,
    event: &str,
    [x, y]: [f64; 2],
    buttons: u8,
) -> Result<(), VerifierError> {
    page.call(
        "Input.dispatchMouseEvent",
        json!({
            "type": event, "x":x, "y":y, "buttons":buttons,
            "button":if event == "mouseMoved" {"none"} else {"left"},
            "clickCount":if event == "mouseMoved" {0} else {1},
        }),
    )
    .await?;
    Ok(())
}

pub(crate) async fn press(page: &mut Cdp, chord: &str) -> Result<(), VerifierError> {
    let mut modifiers = 0;
    let mut parts = chord.split('+').peekable();
    let mut key = parts.next().unwrap_or_default();
    while parts.peek().is_some() {
        modifiers |= match key {
            "Alt" => 1,
            "Control" | "Ctrl" => 2,
            "Meta" => 4,
            "Shift" => 8,
            _ => {
                return Err(VerifierError::Probe(format!(
                    "Unsupported key modifier: {key}"
                )));
            }
        };
        key = parts.next().unwrap();
    }
    let (key, code, virtual_key, text) = match key {
        "Enter" => (key, "Enter".into(), 13, "\r"),
        "Space" | " " => (" ", "Space".into(), 32, " "),
        "Tab" => (key, key.into(), 9, ""),
        "Escape" | "Esc" => ("Escape", "Escape".into(), 27, ""),
        "Backspace" => (key, key.into(), 8, ""),
        "PageUp" => (key, key.into(), 33, ""),
        "PageDown" => (key, key.into(), 34, ""),
        "End" => (key, key.into(), 35, ""),
        "Home" => (key, key.into(), 36, ""),
        "ArrowLeft" => (key, key.into(), 37, ""),
        "ArrowUp" => (key, key.into(), 38, ""),
        "ArrowRight" => (key, key.into(), 39, ""),
        "ArrowDown" => (key, key.into(), 40, ""),
        "Insert" => (key, key.into(), 45, ""),
        "Delete" => (key, key.into(), 46, ""),
        other if other.len() == 1 && other.as_bytes()[0].is_ascii_alphanumeric() => {
            let character = other.as_bytes()[0].to_ascii_uppercase();
            let prefix = if character.is_ascii_digit() {
                "Digit"
            } else {
                "Key"
            };
            (
                other,
                format!("{prefix}{}", char::from(character)),
                character as u32,
                other,
            )
        }
        other
            if other
                .strip_prefix('F')
                .and_then(|number| number.parse::<u32>().ok())
                .is_some_and(|number| (1..=12).contains(&number)) =>
        {
            (
                other,
                other.into(),
                111 + other[1..].parse::<u32>().unwrap(),
                "",
            )
        }
        _ => return Err(VerifierError::Probe(format!("Unsupported key: {key}"))),
    };
    let mut input = json!({
        "type":"rawKeyDown","key":key,"code":code,"modifiers":modifiers,"windowsVirtualKeyCode":virtual_key
    });
    if !text.is_empty() && modifiers & 7 == 0 {
        input["type"] = json!("keyDown");
        input["text"] = json!(text);
        input["unmodifiedText"] = json!(text);
    }
    page.call("Input.dispatchKeyEvent", input.clone()).await?;
    input["type"] = json!("keyUp");
    input.as_object_mut().unwrap().remove("text");
    input.as_object_mut().unwrap().remove("unmodifiedText");
    page.call("Input.dispatchKeyEvent", input).await?;
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Snapshot {
    visible: bool,
    focused: bool,
    intersects_viewport: bool,
    state: Option<String>,
    text: Option<String>,
    content: String,
    transforms: String,
}

async fn snapshot(page: &mut Cdp, element: &Element) -> Result<Option<Snapshot>, VerifierError> {
    element.eval(page, r#"el => {
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        const visible = rect.width > 0 && rect.height > 0 && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
        const attributes = ['aria-expanded','aria-hidden','aria-selected','aria-checked','aria-pressed',
            'aria-current','aria-disabled','aria-valuenow','aria-valuetext','data-state','data-kaiwu-state','open','hidden'];
        const scope = [el, ...el.querySelectorAll('button,input,select,[role],[data-state],[data-kaiwu-state]')];
        const accessibility = scope.map(node => attributes.map(name => node.getAttribute(name)));
        return {
            visible, focused: el.contains(document.activeElement),
            intersectsViewport: visible && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth,
            state: el.getAttribute('data-state') ?? el.getAttribute('data-kaiwu-state'), text: el.textContent,
            content: JSON.stringify([visible, visible && (el.innerText ?? el.textContent), accessibility,
                visible && el.querySelectorAll('*').length]),
            transforms: [el, ...el.querySelectorAll('*')].slice(0, 150).map(node => {
                const style = getComputedStyle(node);
                return [style.transform,style.scale,style.translate,style.rotate].join('|');
            }).join('\n'),
        };
    }"#, json!([])).await
}

pub(crate) fn has_plan(edge: &CausalEdge) -> bool {
    edge.replay_plan
        .as_ref()
        .is_some_and(|plan| !plan.steps.is_empty())
}

pub(crate) fn replayable(edge: &CausalEdge) -> bool {
    has_plan(edge)
        || matches!(
            edge.edge_type,
            CausalEdgeType::TriggersState
                | CausalEdgeType::FiltersView
                | CausalEdgeType::RestoresFocus
                | CausalEdgeType::ScrollsIndependently
                | CausalEdgeType::ModulatesNeighbor
        )
}

pub(crate) fn skipped(edge: &CausalEdge, detail: impl Into<String>) -> InteractionReplayResult {
    InteractionReplayResult {
        edge_id: edge.edge_id.clone(),
        edge_type: edge.edge_type,
        executed: false,
        passed: false,
        detail: detail.into(),
        metrics: Default::default(),
        extensions: Default::default(),
    }
}

fn outcome(
    edge: &CausalEdge,
    passed: bool,
    detail: impl Into<String>,
    metrics: Value,
) -> Result<InteractionReplayResult, VerifierError> {
    Ok(InteractionReplayResult {
        executed: true,
        passed,
        metrics: serde_json::from_value(metrics)?,
        ..skipped(edge, detail)
    })
}

pub(crate) async fn replay(
    page: &mut Cdp,
    edge: &CausalEdge,
    contract: &EUContractGraph,
) -> Result<InteractionReplayResult, VerifierError> {
    let source = Element::bound(&edge.source_eu_id);
    let target = Element::bound(&edge.target_eu_id);
    if let Some(plan) = edge
        .replay_plan
        .as_ref()
        .filter(|plan| !plan.steps.is_empty())
    {
        for (index, step) in plan.steps.iter().enumerate() {
            if let Err(error) = replay_step(page, &source, &target, step).await {
                return outcome(
                    edge,
                    false,
                    format!("Replay step {} ({:?}): {error}", index + 1, step.action),
                    json!({"planSteps":plan.steps.len(),"stepsPassed":index,"failedStep":index + 1}),
                );
            }
        }
        return outcome(
            edge,
            true,
            "All replay plan steps passed",
            json!({"planSteps":plan.steps.len(),"stepsPassed":plan.steps.len()}),
        );
    }
    if edge.edge_type == CausalEdgeType::RestoresFocus {
        return restore_focus(page, edge, contract, &source, &target).await;
    }
    if !source.exists(page).await? {
        return Ok(skipped(
            edge,
            format!(
                "Source EU is missing or has duplicate bindings: {}",
                edge.source_eu_id
            ),
        ));
    }
    match edge.edge_type {
        CausalEdgeType::ScrollsIndependently => {
            independent_scroll(page, edge, &source, &target).await
        }
        CausalEdgeType::ModulatesNeighbor => modulate_neighbor(page, edge, &source, &target).await,
        _ => state_transition(page, edge, contract, &source, &target).await,
    }
}

async fn replay_step(
    page: &mut Cdp,
    source: &Element,
    target: &Element,
    step: &ReplayPlanStep,
) -> Result<(), VerifierError> {
    let control = if let Some(selector) = &step.selector {
        source.with_selector(selector)
    } else {
        source.preferred(
            if step.action == ReplayAction::Input {
                EDITABLE
            } else {
                CONTROLS
            },
            true,
        )
    };
    let before = snapshot(page, target).await?;
    match step.action {
        ReplayAction::Click => control.click(page).await?,
        ReplayAction::Hover => {
            control.hover(page).await?;
        }
        ReplayAction::Input => {
            control
                .fill(page, step.input_value.as_deref().unwrap_or_default())
                .await?
        }
        ReplayAction::Keypress => {
            control.focus(page).await?;
            press(page, step.key.as_deref().unwrap_or("Enter")).await?;
        }
        ReplayAction::Drag => {
            let [x, y] = control.hover(page).await?;
            let (dx, dy) = step
                .drag_delta
                .as_ref()
                .map_or((40.0, 0.0), |delta| (delta.dx, delta.dy));
            mouse(page, "mousePressed", [x, y], 1).await?;
            let moved = async {
                for index in 1..=6 {
                    let fraction = f64::from(index) / 6.0;
                    mouse(
                        page,
                        "mouseMoved",
                        [x + dx * fraction, y + dy * fraction],
                        1,
                    )
                    .await?;
                }
                Ok::<_, VerifierError>(())
            }
            .await;
            let released = mouse(page, "mouseReleased", [x + dx, y + dy], 0).await;
            moved.and(released)?;
        }
    }
    page.frames(3).await?;
    let after = snapshot(page, target).await?;
    if let Some(attribute) = &step.expect_attr {
        let matches = " (el, name, expected) => !!el && el.hasAttribute(name) && (expected === null || el.getAttribute(name) === expected)";
        let args = json!([attribute, step.expect_attr_value]);
        if !target.eval::<bool>(page, matches, args.clone()).await?
            && !control.eval::<bool>(page, matches, args).await?
        {
            return Err(VerifierError::Probe(format!(
                "Expected attribute {attribute} was missing or mismatched"
            )));
        }
    }
    let left = before.as_ref();
    let right = after.as_ref();
    if step.expect_text_delta == Some(true) {
        let before = left
            .and_then(|sample| sample.text.as_deref())
            .unwrap_or_default();
        if right.is_none_or(|after| after.text.as_deref().unwrap_or_default() == before) {
            return Err(VerifierError::Probe("Target EU text did not change".into()));
        }
    } else if step.expect_attr.is_none()
        && left.map(|s| (&s.visible, &s.content, &s.transforms))
            == right.map(|s| (&s.visible, &s.content, &s.transforms))
    {
        return Err(VerifierError::Probe(
            "Target EU visibility, content, and transform did not change".into(),
        ));
    }
    Ok(())
}

async fn operate(page: &mut Cdp, source: &Element, event: &str) -> Result<bool, VerifierError> {
    let event: String = event
        .chars()
        .filter(|character| !character.is_whitespace() && !matches!(character, '-' | '_'))
        .flat_map(char::to_lowercase)
        .collect();
    let control = source.preferred(CONTROLS, true);
    match event.as_str() {
        "click" | "activate" | "toggle" | "openpalette" | "submit" => control.click(page).await?,
        "hover" | "mouseenter" | "pointerenter" | "pointermove" | "mousemove" => {
            control.hover(page).await?;
        }
        "change" | "input" | "filter" | "filterquery" | "clearfilter" => {
            let input = source.preferred("select,textarea,input", false);
            let kind: Option<String> = input
                .eval(
                    page,
                    "el => el ? (el.type || el.tagName.toLowerCase()) : null",
                    json!([]),
                )
                .await?;
            match kind.as_deref() {
                Some("select-one" | "select-multiple") => {
                    let changed: bool = input.eval(page, r#"el => {
                        const option = [...el.options].find(option => !option.matches(':disabled') && option.value !== el.value);
                        if (!option || el.matches(':disabled')) return false;
                        el.selectedIndex = option.index;
                        el.dispatchEvent(new Event('input', {bubbles:true,composed:true}));
                        el.dispatchEvent(new Event('change', {bubbles:true}));
                        return true;
                    }"#, json!([])).await?;
                    return Ok(changed);
                }
                Some("checkbox" | "radio") => input.click(page).await?,
                Some(_) => {
                    input
                        .fill(
                            page,
                            if event == "clearfilter" {
                                ""
                            } else {
                                "kaiwu-filter-unmatched"
                            },
                        )
                        .await?
                }
                None => control.click(page).await?,
            }
        }
        "escape" | "esc" | "escapeclose" => press(page, "Escape").await?,
        "tab" => press(page, "Tab").await?,
        "shifttab" => press(page, "Shift+Tab").await?,
        key @ ("enter" | "space" | "arrowleft" | "arrowright" | "arrowup" | "arrowdown") => {
            let key = match key {
                "enter" => "Enter",
                "space" => "Space",
                "arrowleft" => "ArrowLeft",
                "arrowright" => "ArrowRight",
                "arrowup" => "ArrowUp",
                _ => "ArrowDown",
            };
            control.focus(page).await?;
            press(page, key).await?;
        }
        _ => return Ok(false),
    }
    Ok(true)
}

async fn state_transition(
    page: &mut Cdp,
    edge: &CausalEdge,
    contract: &EUContractGraph,
    source: &Element,
    target: &Element,
) -> Result<InteractionReplayResult, VerifierError> {
    let transition = contract
        .nodes
        .iter()
        .find(|node| node.id == edge.source_eu_id)
        .and_then(|node| node.fsm.as_ref())
        .and_then(|fsm| {
            fsm.transitions.iter().find(|transition| {
                transition.causal_edge == edge.edge_type
                    && transition.target_eu_id == edge.target_eu_id
            })
        });
    let event = transition.map_or(
        if edge.edge_type == CausalEdgeType::FiltersView {
            "change"
        } else {
            "click"
        },
        |transition| transition.on.as_str(),
    );
    source.scroll_into_view(page).await?;
    let start_source = snapshot(page, source).await?;
    let start_target = snapshot(page, target).await?;
    if !operate(page, source, event).await? {
        return Ok(skipped(
            edge,
            format!("Could not dispatch declared event: {event}"),
        ));
    }
    let end = Instant::now() + READBACK_TIMEOUT;
    let passed = loop {
        let after_target = snapshot(page, target).await?;
        let after_source = snapshot(page, source).await?;
        let target_changed =
            after_target.as_ref().map(|s| &s.content) != start_target.as_ref().map(|s| &s.content);
        let source_changed =
            after_source.as_ref().map(|s| &s.content) != start_source.as_ref().map(|s| &s.content);
        let same = edge.source_eu_id == edge.target_eu_id;
        let target_state = after_target.as_ref().and_then(|s| s.state.as_deref());
        let source_state = after_source.as_ref().and_then(|s| s.state.as_deref());
        let success = if start_target.is_none() && after_target.is_none() {
            false
        } else if edge.edge_type == CausalEdgeType::FiltersView {
            target_changed
        } else if let Some(transition) =
            transition.filter(|_| target_state.is_some() || source_state.is_some())
        {
            (target_changed && target_state == Some(&transition.target))
                || (source_changed && source_state == Some(&transition.target))
        } else {
            target_changed
                || source_changed
                || (!same
                    && after_target.as_ref().is_some_and(|after| {
                        (after.focused && !start_target.as_ref().is_some_and(|start| start.focused))
                            || (after.intersects_viewport
                                && !start_target
                                    .as_ref()
                                    .is_some_and(|start| start.intersects_viewport))
                    }))
        };
        if success || Instant::now() >= end {
            break success;
        }
        page.frames(2).await?;
    };
    let mut metrics = json!({"event":event});
    if let Some(transition) = transition {
        metrics["expectedState"] = json!(transition.target);
    }
    outcome(
        edge,
        passed,
        format!("{event} followed by a causal DOM/ARIA state readback"),
        metrics,
    )
}

async fn restore_focus(
    page: &mut Cdp,
    edge: &CausalEdge,
    contract: &EUContractGraph,
    source: &Element,
    target: &Element,
) -> Result<InteractionReplayResult, VerifierError> {
    if !snapshot(page, source)
        .await?
        .is_some_and(|sample| sample.visible)
    {
        let opener = contract
            .edges
            .iter()
            .find(|candidate| {
                candidate.edge_type == CausalEdgeType::TriggersState
                    && candidate.target_eu_id == edge.source_eu_id
            })
            .map_or(edge.target_eu_id.as_str(), |candidate| {
                &candidate.source_eu_id
            });
        let opener = Element::bound(opener);
        if !opener.exists(page).await? {
            return Ok(skipped(
                edge,
                "No uniquely bound control opens the focus scope",
            ));
        }
        operate(page, &opener, "click").await?;
    }
    let end = Instant::now() + READBACK_TIMEOUT;
    let mut stayed_inside = loop {
        if let Some(sample) = snapshot(page, source)
            .await?
            .filter(|sample| sample.visible)
        {
            break sample.focused;
        }
        if Instant::now() >= end {
            return Ok(skipped(edge, "The source focus scope did not open"));
        }
        page.frames(2).await?;
    };
    for key in ["Tab", "Tab", "Shift+Tab"] {
        press(page, key).await?;
        stayed_inside &= snapshot(page, source)
            .await?
            .is_some_and(|sample| sample.focused);
    }
    press(page, "Escape").await?;
    let end = Instant::now() + READBACK_TIMEOUT;
    let restored = loop {
        let restored = snapshot(page, target)
            .await?
            .is_some_and(|sample| sample.focused)
            && !snapshot(page, source)
                .await?
                .is_some_and(|sample| sample.visible);
        if restored || Instant::now() >= end {
            break restored;
        }
        page.frames(2).await?;
    };
    outcome(
        edge,
        stayed_inside && restored,
        "Native Tab traversal followed by Escape and target focus readback",
        json!({"focusStayedInside":stayed_inside,"focusRestored":restored}),
    )
}

fn scroller(element: &Element, exclude: Option<&Element>, fallback: bool) -> Element {
    let exclude = exclude.map_or("null", |element| &element.0);
    Element(format!(
        r#"((el, omit) => el && ([el, ...el.querySelectorAll('*')].find(candidate => {{
        if (omit?.contains(candidate)) return false;
        const style = getComputedStyle(candidate);
        const scrollable = axis => ['auto','scroll','overlay'].includes(axis);
        return (scrollable(style.overflowX) && candidate.scrollWidth > candidate.clientWidth) ||
            (scrollable(style.overflowY) && candidate.scrollHeight > candidate.clientHeight);
    }}) {}))({}, {exclude})"#,
        if fallback { "?? el" } else { "" },
        element.0
    ))
}

async fn independent_scroll(
    page: &mut Cdp,
    edge: &CausalEdge,
    source: &Element,
    target: &Element,
) -> Result<InteractionReplayResult, VerifierError> {
    let source = scroller(source, None, false);
    if !source.exists(page).await? {
        return Ok(skipped(edge, "Source has no scrollable region"));
    }
    let target = scroller(target, Some(&source), true);
    if !target.exists(page).await? {
        return Ok(skipped(
            edge,
            "Neighbor EU is missing or has duplicate bindings",
        ));
    }
    let [cx, cy] = source.hover(page).await?;
    let [x, y, max_x, max_y]: [f64; 4] = source.eval(page,
        "el => [el.scrollLeft,el.scrollTop,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]", json!([])).await?;
    let offsets = "el => [el.scrollLeft,el.scrollTop,scrollX,scrollY]";
    let baseline: [f64; 4] = target.eval(page, offsets, json!([])).await?;
    let vertical = max_y > 1.0;
    let (offset, max) = if vertical { (y, max_y) } else { (x, max_x) };
    let room = max - offset.abs();
    let amount = if room > 1.0 {
        room.min(100.0)
    } else {
        -offset.abs().min(100.0)
    };
    let (dx, dy) = if vertical {
        (0.0, amount)
    } else {
        (amount, 0.0)
    };
    page.call(
        "Input.dispatchMouseEvent",
        json!({"type":"mouseWheel","x":cx,"y":cy,"deltaX":dx,"deltaY":dy}),
    )
    .await?;
    let end = Instant::now() + READBACK_TIMEOUT;
    let delta = |left: [f64; 2], right: [f64; 2]| {
        (left[0] - right[0]).abs().max((left[1] - right[1]).abs())
    };
    loop {
        let after = source
            .eval(page, "el => [el.scrollLeft,el.scrollTop]", json!([]))
            .await?;
        if delta(after, [x, y]) > 0.0 || Instant::now() >= end {
            break;
        }
        page.frames(2).await?;
    }
    page.frames(4).await?;
    let source_delta = delta(
        source
            .eval(page, "el => [el.scrollLeft,el.scrollTop]", json!([]))
            .await?,
        [x, y],
    );
    let after: [f64; 4] = target.eval(page, offsets, json!([])).await?;
    let target_delta = after
        .into_iter()
        .zip(baseline)
        .map(|(after, before)| (after - before).abs())
        .fold(0.0, f64::max);
    outcome(
        edge,
        source_delta > 0.0 && target_delta == 0.0,
        "Trusted wheel input and independent source, neighbor and document scroll offsets",
        json!({"sourceDelta":source_delta,"targetDelta":target_delta}),
    )
}

async fn modulate_neighbor(
    page: &mut Cdp,
    edge: &CausalEdge,
    source: &Element,
    target: &Element,
) -> Result<InteractionReplayResult, VerifierError> {
    source.scroll_into_view(page).await?;
    let [left, right, top, bottom]: [f64; 4] = source
        .eval(
            page,
            "el => {const r=el.getBoundingClientRect(); return [r.left,r.right,r.top,r.bottom];}",
            json!([]),
        )
        .await?;
    let width = f64::from(VIEWPORTS[0].width - 1);
    let height = f64::from(VIEWPORTS[0].height - 1);
    let Some(outside) = [[width, height], [0.0, 0.0], [0.0, height], [width, 0.0]]
        .into_iter()
        .find(|&[x, y]| x < left || x >= right || y < top || y >= bottom)
    else {
        return Ok(skipped(
            edge,
            "No pointer position is outside the hover source",
        ));
    };
    mouse(page, "mouseMoved", outside, 0).await?;
    page.frames(3).await?;
    let Some(before) = snapshot(page, target)
        .await?
        .filter(|sample| sample.visible)
    else {
        return Ok(skipped(edge, "Neighbor is not rendered"));
    };
    source.hover(page).await?;
    let modulated = wait_for_transform(page, target, &before.transforms, false).await?;
    mouse(page, "mouseMoved", outside, 0).await?;
    let reset = wait_for_transform(page, target, &before.transforms, true).await?;
    outcome(
        edge,
        modulated && reset,
        "Computed transform changes on pointer entry and returns on pointer exit",
        json!({"modulated":modulated,"reset":reset}),
    )
}

async fn wait_for_transform(
    page: &mut Cdp,
    element: &Element,
    baseline: &str,
    equal: bool,
) -> Result<bool, VerifierError> {
    let end = Instant::now() + READBACK_TIMEOUT;
    loop {
        if snapshot(page, element)
            .await?
            .is_some_and(|sample| (sample.transforms == baseline) == equal)
        {
            return Ok(true);
        }
        if Instant::now() >= end {
            return Ok(false);
        }
        page.frames(2).await?;
    }
}

pub(crate) async fn keyboard(
    page: &mut Cdp,
    contract: &EUContractGraph,
) -> Result<Vec<InteractionReplayResult>, VerifierError> {
    let slots: Vec<_> = contract
        .nodes
        .iter()
        .filter(|node| {
            node.rendered
                && (node.template_slot.is_some()
                    || node.assertions.iter().any(|assertion| {
                        assertion.rule_id == "UI-03"
                            && ["requireKeyboardFocus", "requireFocusRing"]
                                .iter()
                                .any(|param| {
                                    assertion.params.get(*param)
                                        == Some(&AssertionValue::Scalar(ParamValue::Boolean(true)))
                                })
                    }))
        })
        .map(|node| node.id.clone())
        .collect();
    let (candidates, limit): (Vec<String>, usize) = page.js(r#"([slots, selector]) => {
        const controls = [...document.querySelectorAll(selector)];
        const candidates = controls.flatMap(el => {
            if (el.tabIndex < 0 || el.matches(':disabled') || !el.checkVisibility({checkVisibilityCSS:true})) return [];
            const scope = el.closest('[data-eu-id]');
            for (let parent=scope; parent; parent=parent.parentElement?.closest('[data-eu-id]')) {
                if (slots.includes(parent.getAttribute('data-eu-id'))) return [parent.getAttribute('data-eu-id')];
            }
            return scope && slots.length === 0 ? [scope.getAttribute('data-eu-id')] : [];
        });
        return [[...new Set(candidates)], controls.length + 2];
    }"#, json!([[slots, CONTROLS]])).await?;
    let mut observed = BTreeSet::new();
    for _ in 0..limit {
        if candidates.iter().all(|id| observed.contains(id)) {
            break;
        }
        press(page, "Tab").await?;
        let ids: Vec<String> = page
            .js(
                r#"() => {
            const ids = [];
            for (let el=document.activeElement; el; el=el.parentElement) {
                const id = el.getAttribute('data-eu-id');
                if (id) ids.push(id);
            }
            return ids;
        }"#,
                json!([]),
            )
            .await?;
        observed.extend(ids);
    }
    let mut results = Vec::new();
    for eu_id in if slots.is_empty() { candidates } else { slots } {
        let reached = observed.contains(&eu_id);
        results.push(InteractionReplayResult {
            edge_id: format!("keyboard-focus:{eu_id}"),
            edge_type: CausalEdgeType::RestoresFocus,
            executed: true,
            passed: reached,
            detail: "Native Tab traversal to the rendered EU".into(),
            metrics: serde_json::from_value(json!({"euId":eu_id,"focusReached":reached}))?,
            extensions: Default::default(),
        });
    }
    Ok(results)
}
