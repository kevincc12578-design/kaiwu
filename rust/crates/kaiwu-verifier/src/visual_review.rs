use std::{
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
};

use kaiwu_contracts::{RuntimeObservation, VisualShot, sha256_hex};
use serde_json::json;

use crate::{
    VerifierError,
    cdp::{Cdp, VIEWPORTS},
    interactions::Element,
};

pub(crate) async fn capture(
    page: &mut Cdp,
    dir: &Path,
    observation: &RuntimeObservation,
    visual_hash: &str,
) -> Result<Vec<VisualShot>, VerifierError> {
    let [desktop, tablet, mobile] = VIEWPORTS;
    let mut captured = Vec::new();
    let mut control_activated = false;
    for (label, viewport) in [
        ("1440_default", desktop),
        ("1440_interactive", desktop),
        ("1440_alt_theme", desktop),
        ("768_tablet", tablet),
        ("390_mobile", mobile),
    ] {
        page.resize(viewport).await?;
        page.reload().await?;
        match label {
            "1440_interactive" => {
                control_activated = activate_control(page).await?;
                page.settle(650).await?;
            }
            "1440_alt_theme" => {
                page.js::<()>(r#"() => {
                    const root = document.documentElement;
                    const current = root.getAttribute('data-theme') ?? document.querySelector('[data-theme]')?.getAttribute('data-theme');
                    const alternate = current === 'light' ? 'dark' : 'light';
                    root.setAttribute('data-theme', alternate);
                    for (const element of document.querySelectorAll('[data-theme]')) element.setAttribute('data-theme', alternate);
                }"#, json!([])).await?;
                page.settle(650).await?;
            }
            _ => {}
        }
        let image = page.screenshot(None).await?;
        let evidence = VisualShot {
            label: label.into(),
            file: format!("{label}.png"),
            sha256: sha256_hex(&image),
            extensions: Default::default(),
        };
        captured.push((evidence, image));
    }
    let shots: Vec<_> = captured
        .iter()
        .map(|(evidence, _)| evidence.clone())
        .collect();
    let report = serde_json::to_string_pretty(&json!({
        "artifactHash":observation.artifact_hash,"visualContractHash":visual_hash,"observedAt":observation.observed_at,
        "controlActivated":control_activated,"shots":shots,
    }))? + "\n";
    publish(dir, captured, &report)?;
    Ok(shots)
}

async fn activate_control(page: &mut Cdp) -> Result<bool, VerifierError> {
    for selector in [
        r#"button[aria-expanded="false"],[role="button"][aria-expanded="false"]"#,
        r#"[data-layout-choice][aria-pressed="false"],[role="tab"][aria-selected="false"]"#,
        r#"button:not([type="submit"]),[role="button"],input[type="checkbox"]"#,
    ] {
        let candidates: Vec<usize> = page.js(r#"selector => [...document.querySelectorAll(selector)].slice(0,12)
            .flatMap((el,index) => el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
                !el.matches(':disabled,[aria-disabled="true"]') ? [index] : [])"#, json!([selector])).await?;
        for index in candidates {
            let element = Element::expression(format!(
                "document.querySelectorAll({})[{index}]",
                json!(selector)
            ));
            match element.click(page).await {
                Ok(()) => return Ok(true),
                Err(VerifierError::Probe(detail)) => {
                    tracing::debug!(%detail, "Visual review control was not actionable")
                }
                Err(error) => return Err(error),
            }
        }
    }
    Ok(false)
}

struct PublishLock(PathBuf);

impl Drop for PublishLock {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_dir(&self.0) {
            tracing::warn!(%error, path = %self.0.display(), "Could not remove visual review lock");
        }
    }
}

fn publish(
    dir: &Path,
    captures: Vec<(VisualShot, Vec<u8>)>,
    report: &str,
) -> Result<(), VerifierError> {
    fs::create_dir_all(dir).map_err(|error| VerifierError::io(dir, error))?;
    let staging = tempfile::Builder::new()
        .prefix(".visual-")
        .tempdir_in(dir)
        .map_err(|error| VerifierError::io(dir, error))?;
    for (shot, bytes) in &captures {
        let path = staging.path().join(&shot.file);
        fs::write(&path, bytes).map_err(|error| VerifierError::io(path, error))?;
    }
    let report_file = "visual-report.json";
    let staged_report = staging.path().join(report_file);
    fs::write(&staged_report, report).map_err(|error| VerifierError::io(&staged_report, error))?;
    let lock = dir.join(".visual-publish");
    fs::create_dir(&lock).map_err(|error| VerifierError::io(&lock, error))?;
    let _lock = PublishLock(lock);
    let report_destination = dir.join(report_file);
    // Report presence is the commit marker. Publish it only after every referenced image.
    match fs::remove_file(&report_destination) {
        Ok(()) => {}
        Err(error) if error.kind() == ErrorKind::NotFound => {}
        Err(error) => return Err(VerifierError::io(&report_destination, error)),
    }
    for (shot, _) in captures {
        let destination = dir.join(&shot.file);
        fs::rename(staging.path().join(&shot.file), &destination)
            .map_err(|error| VerifierError::io(destination, error))?;
    }
    fs::rename(staged_report, &report_destination)
        .map_err(|error| VerifierError::io(report_destination, error))?;
    Ok(())
}
