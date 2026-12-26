"""Temporary Flow UI selection for gflow-cli 0.118. Run with its own Python.

Only the visible project preferences are used. All generation, reference
binding, downloads and authentication remain in the unmodified gflow CLI.
"""
import argparse
import asyncio
import json
import re
from importlib.metadata import version
from pathlib import Path
from uuid import UUID


GEAR = "flow-creative-agent-prompt-box button.agent-settings-button:visible"
CLASSIC = "button.settings-trigger-button:visible"
NEW = re.compile(r"^(?:使用新的 ?Flow ?智能体|Use the new Flow agent)$", re.I)
TRY = re.compile(r"(?:试用新的 ?Flow ?智能体|Try (?:the )?new Flow agent)", re.I)
GENERAL = re.compile(r"常规|General", re.I)


async def unique(control):
    await control.first.wait_for(state="visible", timeout=10000)
    if await control.count() != 1:
        raise RuntimeError("Ambiguous Flow control")
    return control.first


async def check(page, selector):
    await unique(page.locator(selector))
    # A page reload proves that the preference was saved before the CLI starts.
    await page.reload(wait_until="domcontentloaded", timeout=45000)
    await unique(page.locator(selector))


async def select(page, action, marker, identity):
    agent = page.locator(GEAR)
    classic = page.locator(CLASSIC)
    await page.locator(f"{GEAR}, {CLASSIC}").first.wait_for(state="visible", timeout=30000)
    if action == "restore":
        if not marker.exists():
            return "unchanged"
        if json.loads(marker.read_text(encoding="utf8")) != identity:
            raise RuntimeError("Different project owns editor restoration")
        if not await agent.count():
            await unique(classic)
            opener = await unique(page.get_by_role("button", name=TRY))
            await opener.click(timeout=5000)
        await check(page, GEAR)
        marker.unlink()
        return "restored"
    if marker.exists():
        raise RuntimeError("Previous restoration outstanding")
    if await classic.count():
        await unique(classic)
        return "already-classic"
    gear = await unique(agent)
    await gear.click(timeout=5000)
    row = await unique(page.locator(".cdk-overlay-pane:visible button.image-defaults-row:visible"))
    await row.click(timeout=5000)
    dialog = page.locator("flow-settings-dialog:visible")
    general = await unique(dialog.locator(".settings-nav-item").filter(has_text=GENERAL))
    await general.click(timeout=5000)
    toggle = await unique(dialog.get_by_role("switch", name=NEW))
    if await toggle.get_attribute("aria-checked") != "true":
        raise RuntimeError("Unexpected switch state")
    marker.parent.mkdir(parents=True, exist_ok=True)
    with marker.open("x", encoding="utf8") as f:
        json.dump(identity, f)
    await toggle.click(timeout=5000)
    await unique(classic)
    await page.keyboard.press("Escape")
    await check(page, CLASSIC)
    return "temporary-classic"


async def run(args):
    from gflow_cli.api.client import FlowApiClient
    from gflow_cli.api.submit_policy import BrowserVisibility
    from gflow_cli.config import get_settings

    if version("gflow-cli") != args.version or str(UUID(args.project)) != args.project.lower():
        raise RuntimeError("Invalid gflow runtime or project")
    settings = get_settings()
    async with FlowApiClient(profile_dir=settings.profile_subdir(args.profile),
                             visibility=BrowserVisibility.HEADLESS) as client:
        page = await client._checkout_page()
        try:
            await page.goto("https://flow.google.com/project/" + args.project,
                            wait_until="domcontentloaded", timeout=45000)
            return await select(page, args.action, args.marker,
                                dict(profile=args.profile, project=args.project))
        finally:
            client._checkin_page(page)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["prepare", "restore"])
    parser.add_argument("--profile", required=True)
    parser.add_argument("--project", required=True)
    parser.add_argument("--marker", type=Path, required=True)
    parser.add_argument("--version", required=True)
    args = parser.parse_args()
    try:
        status = asyncio.run(run(args))
    except Exception as exc:
        print("EDITOR_RESULT=failed-" + type(exc).__name__)
        raise SystemExit(1)
    print("EDITOR_RESULT=" + status)
