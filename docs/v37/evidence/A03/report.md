# A03 · 独立 Shift 的 CDP 编码

基点 992ab12ad456adec6811ee5b4c3b31df81796a1f。interactions.rs 与 cc1f648 相同。两次均从仓根执行

```powershell
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-verifier shift
```

## 修复前 · 退出码 101

仅提取原编码到 key_events 并加入独立 Shift 测试。冷编译 47.44 秒，命令耗时 47.88 秒。以下为原始输出末段。

```text
    Finished `test` profile [unoptimized + debuginfo] target(s) in 47.44s
     Running unittests src\lib.rs (rust\target\debug\deps\kaiwu_verifier-cd1bf0b60bf7fb0d.exe)

running 1 test
test interactions::shift_tests::standalone_shift_is_pressed_and_released_without_text ... FAILED

failures:

---- interactions::shift_tests::standalone_shift_is_pressed_and_released_without_text stdout ----

thread 'interactions::shift_tests::standalone_shift_is_pressed_and_released_without_text' (39480) panicked at crates\kaiwu-verifier\src\interactions.rs:970:46:
called `Result::unwrap()` on an `Err` value: Probe("Unsupported key: Shift")
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace


failures:
    interactions::shift_tests::standalone_shift_is_pressed_and_released_without_text

test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 2 filtered out; finished in 0.00s

error: test failed, to rerun pass `-p kaiwu-verifier --lib`
```

## 修复后 · 退出码 0

命令耗时 6.45 秒。press 依次发送 key_events 返回的两条 Input.dispatchKeyEvent 参数。独立 Shift 的键名为 Shift，物理键为 ShiftLeft，location 为 1，虚拟键为 16。rawKeyDown 的修饰位为 8，keyUp 为 0，两者都没有 text 或 unmodifiedText。Shift+Tab 仍为 Tab 的按下和释放，两次修饰位均为 8。Shift+Unknown、Unknown+Shift、Shift+ 均在派发前拒绝。以下为原始测试输出。

```text
    Finished `test` profile [unoptimized + debuginfo] target(s) in 4.80s
     Running unittests src\lib.rs (rust\target\debug\deps\kaiwu_verifier-cd1bf0b60bf7fb0d.exe)

running 5 tests
test interactions::shift_tests::shift_rejects_unknown_keys_and_modifiers ... ok
test interactions::shift_tests::shift_preserves_other_modifiers_on_release ... ok
test interactions::shift_tests::standalone_shift_is_pressed_and_released_without_text ... ok
test interactions::shift_tests::shift_text_only_on_printable_key_down_without_shortcut_modifiers ... ok
test interactions::shift_tests::shift_tab_keeps_its_modifier_only_for_the_chord ... ok

test result: ok. 5 passed; 0 failed; 0 ignored; 0 measured; 2 filtered out; finished in 0.00s

     Running tests\isolation.rs (rust\target\debug\deps\isolation-38d369e7083b389e.exe)

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 3 filtered out; finished in 0.00s

     Running tests\native_browser.rs (rust\target\debug\deps\native_browser-ee33043bbc21a73e.exe)

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 2 filtered out; finished in 0.00s

```

## V09 待管控实测

本次只断言 CDP 参数。集成测试被过滤，未启动浏览器。按以下命令静态定位含 Shift 的 21 份契约。

```powershell
rg -n 'Shift' apps/workbench/templates -g contract.json
```

管控需在隔离环境用合入后重新构建的验证器逐份执行原计划，留存真实事件和焦点读回。例如 v34-nothing-dot 的 edge-nd-focus 先点击 #nd-diag-trigger，再在 #nd-dialog-close 按 Escape，最后对 #nd-diag-trigger:focus 按 Shift 并核对 aria-expanded 为 false。另验焦点域内 Tab、Tab、Shift+Tab 后 Escape 恢复焦点。缺少这些记录时 V09 仍待验。
