"""Offline Chromium smoke test with a synthetic Framework and real WebGL."""
import json
import os
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

root = Path(os.environ["ORCA_CHAT_SCRATCH_DIR"]) / "L04"
root.mkdir(exist_ok=True)
out = Path(tempfile.mkdtemp(dir=root))
print(out)
subprocess.run(["pnpm.cmd", "exec", "tsc", "--strict", "--noUncheckedIndexedAccess",
                "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler",
                "--skipLibCheck", "--outDir", str(out), "packages/live2d-runtime/src/index.ts"], check=True)
html = """<!doctype html><meta charset=utf-8><style>
body{margin:40px;background:#eef3f1;color:#193647;font:18px/1.7 "Microsoft YaHei"}
article{background:white;padding:24px;display:flex;align-items:center;gap:28px;border-radius:16px}
output{color:#006358}canvas,div{border-radius:14px;background:#d6ece6}
</style><header>开物　/　L04　·　模拟框架测试，无真实模型</header>
<h2>日衡　产品讲解</h2><article>
<div><svg width="176" height="176" viewBox="0 0 176 176" aria-label="静态测试角色">
<circle cx="88" cy="88" r="66" fill="#f7bd58"/>
<path d="M65 72v9 M111 72v9 M68 104q20 19 40 0" fill="none" stroke="#193647"
 stroke-width="7" stroke-linecap="round"/></svg></div>
<canvas width="176" height="176" hidden></canvas>
<section><b>产品信息　日衡展示样机</b><p>字幕　欢迎查看产品介绍。</p><output></output></section>
</article><script type=module src="./fixture.js"></script>"""
files = {"/": html, "/fixture.js": Path(__file__).with_name("fixture.js").read_text(encoding="utf8")}
for name in ("index.js", "loader.js", "web.js", "lip-sync.js", "performance.js"):
    files["/" + name] = (out / name).read_text(encoding="utf8")

events = []
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(args=["--enable-unsafe-swiftshader"])
    ctx = browser.new_context(viewport={"width": 800, "height": 420}, record_video_dir=out,
                              record_video_size={"width": 800, "height": 420}, reduced_motion="no-preference")
    def serve(route):
        key = route.request.url.removeprefix("https://preview.invalid")
        if key in files:
            route.fulfill(body=files[key], content_type="text/html" if key == "/" else "text/javascript")
        else:
            route.abort()
    ctx.route("**/*", serve)
    page = ctx.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("https://preview.invalid/")
    page.wait_for_function("!!window.lab")

    def record(label, active=False):
        row = page.evaluate("lab.report()")
        expect(page.locator("div")).to_be_visible(visible=not active)
        expect(page.locator("canvas")).to_be_visible(visible=active)
        for tag in ("b", "p"):
            expect(page.locator(tag)).to_be_visible()
        assert row["live"] == row["textures"] == int(active) and row["active"] == active, row
        events.append(dict(case=label, ms=page.evaluate("Math.round(performance.now())"),
                           **{k: v for k, v in row.items() if k != "log"}))
        print(label, row["status"])
        return row["log"]

    for case, detail in [
        ("deny", "未获许可"), ("expired", "许可过期"), ("sdk", "SDK"), ("core", "Core"),
        ("hang", "已退出"), ("missing", "缺失 · cast/atlas.png"), ("rename", "缺失 · cast/hello.motion3.json"),
        ("tamper", "摘要不符 · cast/demo.moc3"), ("unchecked", "未预检 · cast/smile.exp3.json"),
        ("decode", "加载失败"), ("draw", "加载失败"),
    ]:
        assert page.evaluate("test => lab.start(test)", case) is None
        expect(page.locator("output")).to_contain_text(detail)
        log = record(case)
        if case in ("deny", "expired", "sdk", "core", "hang"):
            assert not log
        page.wait_for_timeout(130)
    page.evaluate("lab.delay()")
    page.wait_for_function("lab.waiting()")
    model = page.evaluate("lab.start()")
    assert page.evaluate("lab.finish()") is None
    record("stale-read", True)
    assert model["motions"] == ["greet/0"] and model["expressions"] == ["neutral", "smile"]
    assert page.evaluate("lab.switch()") == [True, True, True, False]
    assert record("switch", True)[-6:] == ["stop", "greet/0", "stop", "neutral", "stop", "smile"]
    page.wait_for_timeout(500)
    page.evaluate("lab.revoke()")
    record("revoke")
    page.evaluate("lab.start()")
    page.emulate_media(reduced_motion="reduce")
    expect(page.locator("output")).to_contain_text("减少动效")
    record("reduce")
    page.emulate_media(reduced_motion="no-preference")
    for i in range(5):
        assert page.evaluate("lab.start()")
        assert page.evaluate("lab.start()")
        page.evaluate("lab.close();lab.close()")
        record(f"reopen-{i}")
    assert page.evaluate("lab.start()")
    page.wait_for_timeout(400)
    page.evaluate("lab.lose()")
    expect(page.locator("output")).to_contain_text("图形上下文丢失")
    log = record("context-lost")
    page.screenshot(path=out / "fallback.png")
    page.wait_for_timeout(700)
    page.evaluate("lab.replaceCanvas()")
    assert page.evaluate("lab.start()")
    record("fresh-canvas", True)
    page.evaluate("lab.close()")
    log = record("exit")
    assert log.count("create") == log.count("release") == log.count("free smile") == 16
    assert not errors, errors
    page.wait_for_timeout(700)
    ctx.close()
    page.video.save_as(out / "offline.webm")
    version = browser.version
    browser.close()
(out / "results.json").write_text(json.dumps(dict(browser=version, synthetic=model, events=events,
    created=log.count("create"), released=log.count("release")), ensure_ascii=False, indent=2), encoding="utf8")
print(len(events), "passed")
