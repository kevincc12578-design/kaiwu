use std::{
    ffi::OsStr,
    fs::{self, File, FileTimes, Metadata, OpenOptions},
    io::{self, Write},
    path::{Path, PathBuf},
    sync::mpsc::{self, Sender},
    thread::{self, JoinHandle},
    time::{Duration, Instant, SystemTime},
};

use kaiwu_contracts::parse_canonical_json;
use serde::Serialize;
use serde_json::Value;
use uuid::Uuid;

use crate::{KernelError, error::WRITE_LOCK_TIMEOUT};

const WAIT: Duration = Duration::from_secs(5);
const STALE: Duration = Duration::from_secs(30);
const RETRY: Duration = Duration::from_millis(15);

pub(super) fn io_error(path: &Path, error: io::Error) -> KernelError {
    KernelError::new("STORE_IO", format!("{}: {error}", path.display()))
}

fn invalid_path(path: &Path, expected: &str) -> KernelError {
    KernelError::new(
        "INVALID_STORE_PATH",
        format!("Expected a real {expected} at {}.", path.display()),
    )
}

fn exists(path: &Path) -> Result<Option<Metadata>, KernelError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => Ok(Some(metadata)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(io_error(path, error)),
    }
}

fn reparse_point(metadata: &Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        metadata.file_attributes() & 0x400 != 0
    }
    #[cfg(not(windows))]
    {
        metadata.file_type().is_symlink()
    }
}

pub(super) fn is_directory(path: &Path) -> Result<bool, KernelError> {
    match exists(path)? {
        Some(metadata) if metadata.is_dir() && !reparse_point(&metadata) => Ok(true),
        Some(_) => Err(invalid_path(path, "directory")),
        None => Ok(false),
    }
}

pub(super) fn ensure_directory(path: &Path) -> Result<(), KernelError> {
    if !is_directory(path)? {
        fs::create_dir_all(path).map_err(|error| io_error(path, error))?;
        if !is_directory(path)? {
            return Err(invalid_path(path, "directory"));
        }
    }
    Ok(())
}

pub(super) fn read_file(path: &Path) -> Result<Option<Vec<u8>>, KernelError> {
    let Some(metadata) = exists(path)? else {
        return Ok(None);
    };
    if !metadata.is_file() || reparse_point(&metadata) {
        return Err(invalid_path(path, "file"));
    }
    fs::read(path)
        .map(Some)
        .map_err(|error| io_error(path, error))
}

pub(super) fn read_json(path: &Path) -> Result<Option<Value>, KernelError> {
    read_file(path)?
        .map(|bytes| {
            let text = std::str::from_utf8(&bytes).map_err(|error| {
                KernelError::new("CORRUPT_STORE_JSON", format!("{}: {error}", path.display()))
            })?;
            parse_canonical_json(text).map_err(|error| {
                KernelError::new("CORRUPT_STORE_JSON", format!("{}: {error}", path.display()))
            })
        })
        .transpose()
}

pub(super) fn write_json(path: &Path, value: &impl Serialize) -> Result<(), KernelError> {
    atomic_write(path, &serde_json::to_vec(value)?)
}

pub(super) fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), KernelError> {
    let filename = path.file_name().ok_or_else(|| invalid_path(path, "file"))?;
    let mut temp_name = filename.to_os_string();
    temp_name.push(format!(".{}.tmp", Uuid::new_v4()));
    let temp = path.with_file_name(temp_name);
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options
        .open(&temp)
        .map_err(|error| io_error(&temp, error))?;
    let result = file.write_all(bytes).and_then(|()| file.sync_all());
    drop(file);
    let result = result.and_then(|()| rename_file(&temp, path));
    match result {
        Ok(()) => Ok(()),
        Err(error) => {
            // The temporary file belongs to this call and has never been published.
            drop(fs::remove_file(&temp));
            Err(io_error(path, error))
        }
    }
}

fn rename_file(from: &Path, to: &Path) -> io::Result<()> {
    for attempt in 0..5 {
        match fs::rename(from, to) {
            Err(error) if windows_busy(&error) => {
                thread::sleep(Duration::from_millis(5 << attempt))
            }
            result => return result,
        }
    }
    fs::rename(from, to)
}

fn windows_busy(error: &io::Error) -> bool {
    cfg!(windows) && matches!(error.raw_os_error(), Some(5 | 32 | 33))
}

fn transient_lock_error(error: &io::Error) -> bool {
    matches!(
        error.kind(),
        io::ErrorKind::AlreadyExists
            | io::ErrorKind::DirectoryNotEmpty
            | io::ErrorKind::NotFound
            | io::ErrorKind::PermissionDenied
            | io::ErrorKind::ResourceBusy
    ) || windows_busy(error)
}

struct LockOwner {
    directory: PathBuf,
    marker: String,
}

impl LockOwner {
    fn release(&self) -> io::Result<()> {
        match fs::remove_file(self.directory.join(&self.marker)) {
            Ok(()) => remove_empty_lock(&self.directory),
            // A reclaimed lock may already belong to another writer.
            Err(error) if transient_lock_error(&error) => Ok(()),
            Err(error) => Err(error),
        }
    }
}

impl Drop for LockOwner {
    fn drop(&mut self) {
        drop(self.release());
    }
}

pub struct RevisionWriteGuard {
    project: PathBuf,
    owner: LockOwner,
    heartbeat_stop: Sender<()>,
    heartbeat: Option<JoinHandle<()>>,
}

impl RevisionWriteGuard {
    pub(super) fn acquire(project: PathBuf) -> Result<Self, KernelError> {
        ensure_directory(&project)?;
        let lock = project.join(".write-lock");
        let pending_name = format!(".write-lock-{}", Uuid::new_v4());
        let pending = project.join(&pending_name);
        fs::create_dir(&pending).map_err(|error| io_error(&pending, error))?;
        let marker = format!("{pending_name}.owner");
        let mut owner = LockOwner {
            directory: pending,
            marker,
        };
        if let Err(error) = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(owner.directory.join(&owner.marker))
        {
            remove_empty_lock(&owner.directory)
                .map_err(|error| io_error(&owner.directory, error))?;
            return Err(io_error(&owner.directory, error));
        }
        let deadline = Instant::now() + WAIT;
        loop {
            // Publishing a nonempty directory prevents a competing rename from replacing the owner.
            match fs::symlink_metadata(&lock) {
                Ok(metadata) if metadata.is_dir() && !reparse_point(&metadata) => {
                    clear_stale(&lock, &metadata)?
                }
                Ok(_) => return Err(invalid_path(&lock, "directory")),
                Err(error) if error.kind() == io::ErrorKind::NotFound => {
                    match fs::rename(&owner.directory, &lock) {
                        Ok(()) => {
                            owner.directory = lock;
                            break;
                        }
                        Err(error) if transient_lock_error(&error) => {}
                        Err(error) => return Err(io_error(&lock, error)),
                    }
                }
                Err(error) if windows_busy(&error) => {}
                Err(error) => return Err(io_error(&lock, error)),
            }
            if Instant::now() >= deadline {
                return Err(lock_timeout());
            }
            thread::sleep(RETRY);
        }
        let (heartbeat_stop, stopped) = mpsc::channel();
        let path = owner.directory.join(&owner.marker);
        let heartbeat = thread::Builder::new()
            .name("kaiwu-write-lock".into())
            .spawn(move || {
                while let Err(mpsc::RecvTimeoutError::Timeout) = stopped.recv_timeout(STALE / 3) {
                    if let Ok(file) = File::options().write(true).open(&path) {
                        drop(file.set_times(FileTimes::new().set_modified(SystemTime::now())));
                    } else {
                        // A reclaimed marker cannot be recreated under another writer's lock.
                        return;
                    }
                }
            })
            .map_err(|error| io_error(&owner.directory, error))?;
        Ok(Self {
            project,
            owner,
            heartbeat_stop,
            heartbeat: Some(heartbeat),
        })
    }

    pub(crate) fn project(&self) -> &Path {
        &self.project
    }

    pub(super) fn ensure_owned(&self) -> Result<(), KernelError> {
        let marker = self.owner.directory.join(&self.owner.marker);
        if exists(&marker)?.is_some_and(|metadata| metadata.is_file() && !reparse_point(&metadata))
        {
            return Ok(());
        }
        Err(lock_timeout())
    }
}

impl Drop for RevisionWriteGuard {
    fn drop(&mut self) {
        let _ = self.heartbeat_stop.send(());
        if let Some(heartbeat) = self.heartbeat.take() {
            drop(heartbeat.join());
        }
    }
}

fn lock_timeout() -> KernelError {
    KernelError::new(
        WRITE_LOCK_TIMEOUT,
        "Project revision storage is locked by another writer.",
    )
}

fn is_stale(metadata: &Metadata) -> bool {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.elapsed().ok())
        .is_some_and(|age| age > STALE)
}

fn is_owner_marker(name: &OsStr) -> bool {
    name.to_str()
        .and_then(|name| name.strip_prefix(".write-lock-"))
        .and_then(|name| name.strip_suffix(".owner"))
        .is_some_and(|name| {
            !name.is_empty()
                && name
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
        })
}

fn clear_stale(lock: &Path, metadata: &Metadata) -> Result<(), KernelError> {
    if !is_stale(metadata) {
        return Ok(());
    }
    let result = (|| {
        let mut entries = fs::read_dir(lock)?;
        let Some(entry) = entries.next().transpose()? else {
            return remove_empty_lock(lock);
        };
        if entries.next().is_some() || !is_owner_marker(&entry.file_name()) {
            return Ok(());
        }
        let path = entry.path();
        let owner = fs::symlink_metadata(&path)?;
        if owner.is_file() && !reparse_point(&owner) && is_stale(&owner) {
            fs::remove_file(path)?;
            remove_empty_lock(lock)?;
        }
        Ok(())
    })();
    match result {
        Err(error) if transient_lock_error(&error) => Ok(()),
        result => result.map_err(|error| io_error(lock, error)),
    }
}

fn remove_empty_lock(path: &Path) -> io::Result<()> {
    match fs::remove_dir(path) {
        Err(error) if transient_lock_error(&error) => Ok(()),
        result => result,
    }
}
