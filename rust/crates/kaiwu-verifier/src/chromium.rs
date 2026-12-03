use std::{
    env, fs,
    io::{BufRead, BufReader},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    thread,
    time::Duration,
};

use http::Uri;
use tempfile::TempDir;
use tokio::{sync::oneshot, time::timeout};

use crate::VerifierError;

pub fn discover_chromium_executable(
    override_path: Option<&Path>,
) -> Result<PathBuf, VerifierError> {
    if let Some(path) = override_path {
        return executable_file(path).ok_or_else(|| {
            VerifierError::Browser(format!(
                "Chromium executable was not found at {}",
                path.display()
            ))
        });
    }
    if let Some(path) = env::var_os("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH")
        .as_ref()
        .and_then(|path| executable_file(Path::new(path)))
    {
        return Ok(path);
    }
    let mut caches = Vec::new();
    if let Some(path) = env::var_os("PLAYWRIGHT_BROWSERS_PATH").filter(|path| path != "0") {
        caches.push(PathBuf::from(path));
    }
    if let Some(path) = env::var_os("LOCALAPPDATA") {
        caches.push(PathBuf::from(path).join("ms-playwright"));
    }
    #[cfg(unix)]
    if let Some(path) = env::var_os("HOME") {
        let home = PathBuf::from(path);
        caches.push(home.join(".cache/ms-playwright"));
        #[cfg(target_os = "macos")]
        caches.push(home.join("Library/Caches/ms-playwright"));
    }
    for prefix in ["chromium_headless_shell-", "chromium-"] {
        for cache in &caches {
            if let Some(path) = cached_chromium(cache, prefix) {
                return Ok(path);
            }
        }
    }
    system_chromium()
        .ok_or_else(|| VerifierError::Browser("No local Chromium executable found".into()))
}

fn executable_file(path: &Path) -> Option<PathBuf> {
    let path = fs::canonicalize(path).ok()?;
    path.is_file().then_some(path)
}

fn cached_chromium(cache: &Path, prefix: &str) -> Option<PathBuf> {
    let mut versions: Vec<_> = fs::read_dir(cache)
        .ok()?
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let version = entry
                .file_name()
                .to_str()?
                .strip_prefix(prefix)?
                .parse::<u64>()
                .ok()?;
            Some((version, entry.path()))
        })
        .collect();
    versions.sort_unstable_by_key(|(version, _)| std::cmp::Reverse(*version));
    versions.into_iter().find_map(|(_, dir)| {
        let names: &[&str] = if cfg!(windows) {
            &["chrome-headless-shell-win64/chrome-headless-shell.exe",
                "chrome-headless-shell-win32/chrome-headless-shell.exe",
                "chrome-win64/chrome.exe", "chrome-win/chrome.exe", "chrome-win32/chrome.exe"]
        } else if cfg!(target_os = "macos") {
            &["chrome-headless-shell-mac-arm64/chrome-headless-shell",
                "chrome-headless-shell-mac-x64/chrome-headless-shell",
                "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
                "chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]
        } else {
            &["chrome-headless-shell-linux64/chrome-headless-shell",
                "chrome-linux64/chrome", "chrome-linux/chrome"]
        };
        names.iter().find_map(|name| executable_file(&dir.join(name)))
    })
}

#[cfg(windows)]
fn system_chromium() -> Option<PathBuf> {
    ["PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"]
        .into_iter()
        .filter_map(env::var_os)
        .map(PathBuf::from)
        .find_map(|directory| {
            [
                "Google/Chrome/Application/chrome.exe",
                "Microsoft/Edge/Application/msedge.exe",
                "Chromium/Application/chrome.exe",
            ]
            .into_iter()
            .find_map(|name| executable_file(&directory.join(name)))
        })
}

#[cfg(not(windows))]
fn system_chromium() -> Option<PathBuf> {
    let paths = env::var_os("PATH").unwrap_or_default();
    env::split_paths(&paths)
        .find_map(|directory| {
            [
                "chrome-headless-shell",
                "chromium",
                "chromium-browser",
                "google-chrome",
                "microsoft-edge",
            ]
            .into_iter()
            .find_map(|name| executable_file(&directory.join(name)))
        })
        .or_else(|| {
            executable_file(Path::new(
                "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            ))
        })
}

pub struct BrowserProcess {
    child: Child,
    tree: process_tree::ProcessTree,
    profile: Option<TempDir>,
    stderr: Option<thread::JoinHandle<()>>,
    endpoint: Uri,
}

impl BrowserProcess {
    pub async fn launch(
        executable: &Path,
        artifact_origin: &str,
        artifact_host: &str,
        deadline: Duration,
    ) -> Result<Self, VerifierError> {
        let loopback = artifact_host
            .parse::<std::net::SocketAddrV4>()
            .is_ok_and(|host| *host.ip() == std::net::Ipv4Addr::LOCALHOST && host.port() != 0);
        if !loopback || artifact_origin != format!("http://{artifact_host}") {
            return Err(VerifierError::Input(
                "Chromium requires the loopback artifact server as its proxy".into(),
            ));
        }
        let profile = tempfile::Builder::new()
            .prefix("kaiwu-verifier-")
            .tempdir()?;
        let mut command = Command::new(executable);
        let is_shell = executable
            .file_stem()
            .is_some_and(|name| name == "chrome-headless-shell");
        if !is_shell {
            command.arg("--headless=new");
        }
        let mut profile_arg = std::ffi::OsString::from("--user-data-dir=");
        profile_arg.push(profile.path());
        command
            .arg(profile_arg)
            .args([
                "--remote-debugging-port=0",
                "--remote-debugging-address=127.0.0.1",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-quic",
                "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
                "--disable-background-networking",
                "--disable-component-update",
                "--disable-sync",
                "--disable-default-apps",
                "--disable-domain-reliability",
                "--disable-breakpad",
                "--disable-crash-reporter",
                "--metrics-recording-only",
                "--disable-features=AutofillServerCommunication,OptimizationHints,MediaRouter,DialMediaRouteProvider",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
            ])
            .arg(format!("--proxy-server={artifact_origin}"))
            .arg(format!("--proxy-bypass-list=<-loopback>;{artifact_host}"))
            .arg("about:blank")
            .current_dir(profile.path())
            .env("TMP", profile.path())
            .env("TEMP", profile.path())
            .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped());
        // Chromium treats --disable-gpu-sandbox as a presence switch, including '=false'.
        let (mut child, tree) = process_tree::ProcessTree::spawn(&mut command)
            .map_err(|error| VerifierError::io(executable, error))?;
        let pipe = child.stderr.take().expect("piped Chromium stderr");
        let mut browser = Self {
            child,
            tree,
            profile: Some(profile),
            stderr: None,
            endpoint: Uri::default(),
        };
        let (send, receive) = oneshot::channel();
        browser.stderr = Some(
            thread::Builder::new()
                .name("kaiwu-chromium-stderr".into())
                .spawn(move || {
                    let mut send = Some(send);
                    let mut recent = std::collections::VecDeque::with_capacity(8);
                    for line in BufReader::new(pipe).lines().map_while(Result::ok) {
                        if let Some(address) = line.trim().strip_prefix("DevTools listening on ")
                            && let Some(send) = send.take()
                        {
                            let _ = send.send(parse_endpoint(address));
                        } else if send.is_some() {
                            if recent.len() == 8 {
                                recent.pop_front();
                            }
                            recent.push_back(line.chars().take(500).collect::<String>());
                        }
                    }
                    if let Some(send) = send {
                        let detail = recent.into_iter().collect::<Vec<_>>().join("\n");
                        let _ = send.send(Err(VerifierError::Browser(format!(
                            "Chromium exited before DevTools was available: {detail}"
                        ))));
                    }
                })?,
        );
        browser.endpoint = timeout(deadline, receive)
            .await
            .map_err(|_| VerifierError::Timeout("Chromium startup".into()))?
            .map_err(|_| VerifierError::Browser("Chromium stderr reader exited".into()))??;
        Ok(browser)
    }

    pub fn endpoint(&self) -> &Uri {
        &self.endpoint
    }

    pub fn shutdown(mut self) -> Result<(), VerifierError> {
        self.stop()
    }

    fn stop(&mut self) -> Result<(), VerifierError> {
        if self.profile.is_none() {
            return Ok(());
        }
        self.tree.terminate(&mut self.child).map_err(|error| {
            VerifierError::Browser(format!(
                "Could not terminate Chromium process tree: {error}"
            ))
        })?;
        if let Some(thread) = self.stderr.take() {
            thread
                .join()
                .map_err(|_| VerifierError::Browser("Chromium stderr reader panicked".into()))?;
        }
        if let Some(profile) = self.profile.take() {
            let path = profile.path().to_path_buf();
            profile
                .close()
                .map_err(|error| VerifierError::io(path, error))?;
        }
        Ok(())
    }
}

impl Drop for BrowserProcess {
    fn drop(&mut self) {
        if let Err(error) = self.stop() {
            tracing::error!(%error, "Chromium cleanup failed");
        }
    }
}

fn parse_endpoint(address: &str) -> Result<Uri, VerifierError> {
    let uri: Uri = address.parse().map_err(|error| {
        VerifierError::Browser(format!("Invalid Chromium DevTools address: {error}"))
    })?;
    if uri.scheme_str() != Some("ws")
        || uri.host() != Some("127.0.0.1")
        || !uri.port_u16().is_some_and(|port| port != 0)
        || !uri.path().starts_with("/devtools/browser/")
    {
        return Err(VerifierError::Browser(
            "Chromium DevTools did not bind to loopback".into(),
        ));
    }
    Ok(uri)
}

#[cfg(windows)]
#[path = "windows_job.rs"]
mod process_tree;

#[cfg(unix)]
mod process_tree {
    use std::{
        io,
        os::unix::process::CommandExt,
        process::{Child, Command},
    };

    unsafe extern "C" {
        fn kill(pid: i32, signal: i32) -> i32;
    }

    pub(super) struct ProcessTree;

    impl ProcessTree {
        pub(super) fn spawn(command: &mut Command) -> io::Result<(Child, Self)> {
            Ok((command.process_group(0).spawn()?, Self))
        }

        pub(super) fn terminate(&self, child: &mut Child) -> io::Result<()> {
            // SAFETY: negative pid names the process group created at spawn, SIGKILL is 9.
            let result = unsafe { kill(-(child.id() as i32), 9) };
            if result != 0 {
                let error = io::Error::last_os_error();
                if error.raw_os_error() != Some(3) {
                    // ESRCH: the group has already exited.
                    return Err(error);
                }
            }
            child.wait()?;
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{LoopbackArtifactServer, cdp::Cdp};

    #[tokio::test]
    async fn real_browser_deadline_drops_cdp_process_tree_and_temporary_profile() {
        let artifact = tempfile::tempdir().unwrap();
        fs::write(
            artifact.path().join("index.html"),
            "<!doctype html><p>Timeout fixture</p>",
        )
        .unwrap();
        let server = LoopbackArtifactServer::start(artifact.path().into())
            .await
            .unwrap();
        let executable = discover_chromium_executable(None).unwrap();
        let mut browser = BrowserProcess::launch(
            &executable,
            server.origin(),
            server.host(),
            Duration::from_secs(8),
        )
        .await
        .unwrap();
        assert!(browser.child.try_wait().unwrap().is_none());
        let profile = browser.profile.as_ref().unwrap().path().to_path_buf();
        let port = browser.endpoint().port_u16().unwrap();
        let page = Cdp::connect(
            browser.endpoint().clone(),
            server.origin(),
            server.host(),
            Duration::from_secs(8),
        )
        .await
        .unwrap();
        let operation = async move {
            let _browser = browser;
            let mut page = page;
            page.reload().await?;
            page.eval_js("new Promise(() => {})", true).await
        };
        assert!(
            timeout(Duration::from_millis(750), operation)
                .await
                .is_err()
        );
        assert!(!profile.exists());
        assert!(
            tokio::net::TcpStream::connect(("127.0.0.1", port))
                .await
                .is_err()
        );
    }
}
