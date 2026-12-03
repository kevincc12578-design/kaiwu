use std::{
    collections::BTreeMap,
    fs, io,
    path::{Component, Path, PathBuf},
    sync::atomic::{AtomicU64, Ordering},
};

use serde::de::DeserializeOwned;
use walkdir::WalkDir;

use crate::{CompilerError, ExportedFile};

pub(crate) type FileMap = BTreeMap<String, String>;

pub(crate) fn io_error(path: &Path, source: io::Error) -> CompilerError {
    CompilerError::Io {
        path: path.into(),
        source,
    }
}

pub(crate) fn canonicalize(path: &Path) -> Result<PathBuf, CompilerError> {
    fs::canonicalize(path).map_err(|error| io_error(path, error))
}

pub(crate) fn read_text(path: &Path) -> Result<String, CompilerError> {
    fs::read_to_string(path).map_err(|error| io_error(path, error))
}

pub(crate) fn read_json<T: DeserializeOwned>(path: &Path) -> Result<T, CompilerError> {
    serde_json::from_str(&read_text(path)?).map_err(|source| CompilerError::Json {
        path: path.into(),
        source,
    })
}

pub(crate) fn create_dir_all(path: &Path) -> Result<(), CompilerError> {
    fs::create_dir_all(path).map_err(|error| io_error(path, error))
}

pub(crate) fn check_relative(path: &str) -> Result<(), CompilerError> {
    let unsafe_segment = |part: &str| {
        part.is_empty()
            || part == "."
            || part.contains("..")
            || part.ends_with(['.', ' '])
            || part
                .bytes()
                .any(|ch| ch.is_ascii_control() || b"\\:<>\"|?*".contains(&ch))
            || windows_device(part)
    };
    if path.split('/').any(unsafe_segment) {
        return Err(CompilerError::UnsafePath(path.into()));
    }
    Ok(())
}

fn windows_device(segment: &str) -> bool {
    let name = segment
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end()
        .to_ascii_uppercase();
    matches!(
        name.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) || name
        .strip_prefix("COM")
        .or_else(|| name.strip_prefix("LPT"))
        .is_some_and(|suffix| {
            matches!(
                suffix,
                "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
            )
        })
}

fn relative_text(path: &Path) -> Result<String, CompilerError> {
    let mut parts = Vec::new();
    for part in path.components() {
        let Component::Normal(part) = part else {
            return Err(CompilerError::UnsafePath(path.into()));
        };
        parts.push(
            part.to_str()
                .ok_or_else(|| CompilerError::UnsafePath(path.into()))?,
        );
    }
    Ok(parts.join("/"))
}

pub(crate) fn read_source_tree(
    source: &Path,
    prefix: &str,
    include: impl Fn(&Path) -> bool,
) -> Result<FileMap, CompilerError> {
    check_relative(prefix)?;
    let mut files = FileMap::new();
    for entry in WalkDir::new(source)
        .follow_root_links(false)
        .sort_by_file_name()
    {
        let entry = entry.map_err(|error| {
            let path = error.path().unwrap_or(source).to_owned();
            io_error(&path, error.into())
        })?;
        if entry.file_type().is_symlink() {
            return Err(CompilerError::UnsafePath(entry.path().into()));
        }
        if entry.file_type().is_file() && include(entry.path()) {
            let relative = entry
                .path()
                .strip_prefix(source)
                .expect("WalkDir returns descendants");
            let path = format!("{prefix}/{}", relative_text(relative)?);
            check_relative(&path)?;
            files.insert(path, read_text(entry.path())?);
        }
    }
    Ok(files)
}

pub(crate) fn sorted_files(map: FileMap) -> Vec<ExportedFile> {
    let mut files: Vec<_> = map
        .into_iter()
        .map(|(path, content)| ExportedFile { path, content })
        .collect();
    // Export paths are ASCII. Compare letters case-insensitively, as the TS export's localeCompare does.
    files.sort_by_cached_key(|file| file.path.to_ascii_lowercase());
    files
}

pub(crate) fn write_export(root: &Path, files: &[ExportedFile]) -> Result<(), CompilerError> {
    for file in files {
        check_relative(&file.path)?;
    }
    create_dir_all(root)?;
    let root = canonicalize(root)?;
    let mut destinations = Vec::with_capacity(files.len());
    for file in files {
        let (parents, filename) = file.path.rsplit_once('/').unwrap_or(("", &file.path));
        let mut parent = root.clone();
        for part in parents.split('/').filter(|part| !part.is_empty()) {
            parent.push(part);
            match fs::create_dir(&parent) {
                Ok(()) => (),
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => (),
                Err(error) => return Err(io_error(&parent, error)),
            }
            let metadata =
                fs::symlink_metadata(&parent).map_err(|error| io_error(&parent, error))?;
            if !metadata.is_dir()
                || is_link(&metadata)
                || !canonicalize(&parent)?.starts_with(&root)
            {
                return Err(CompilerError::UnsafePath(parent));
            }
        }
        let path = parent.join(filename);
        match fs::symlink_metadata(&path) {
            Ok(metadata) if !metadata.is_file() || is_link(&metadata) => {
                return Err(CompilerError::UnsafePath(path));
            }
            Ok(_) => (),
            Err(error) if error.kind() == io::ErrorKind::NotFound => (),
            Err(error) => return Err(io_error(&path, error)),
        }
        destinations.push(path);
    }
    for (file, path) in files.iter().zip(destinations) {
        write_atomic(&path, &file.content)?;
    }
    Ok(())
}

fn is_link(metadata: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
        metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
    }
    #[cfg(not(windows))]
    {
        metadata.file_type().is_symlink()
    }
}

pub(crate) fn write_atomic(path: &Path, content: &str) -> Result<(), CompilerError> {
    let parent = path
        .parent()
        .ok_or_else(|| CompilerError::UnsafePath(path.into()))?;
    let scratch = ScratchDir::new_in(parent)?;
    let stage = scratch.path().join("write.tmp");
    fs::write(&stage, content).map_err(|error| io_error(&stage, error))?;
    fs::rename(stage, path).map_err(|error| io_error(path, error))
}

pub(crate) struct ScratchDir(PathBuf);

impl ScratchDir {
    pub(crate) fn new_in(base: &Path) -> Result<Self, CompilerError> {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        loop {
            let serial = NEXT.fetch_add(1, Ordering::Relaxed);
            let path = base.join(format!(".kaiwu-compiler-{}-{serial}", std::process::id()));
            match fs::create_dir(&path) {
                Ok(()) => return Ok(Self(path)),
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => (),
                Err(error) => return Err(io_error(&path, error)),
            }
        }
    }

    pub(crate) fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for ScratchDir {
    fn drop(&mut self) {
        // The directory is exclusively owned by this guard and never backs a published file.
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_every_export_path_before_writing_any_file() {
        let scratch = tempfile::tempdir().unwrap();
        let root = scratch.path().join("export");
        for unsafe_path in [
            "../escaped",
            "folder/../escaped",
            "folder\\escaped",
            "C:/escaped",
            "NUL.css",
        ] {
            let files = [
                ExportedFile {
                    path: "components/index.ts".into(),
                    content: "export {};".into(),
                },
                ExportedFile {
                    path: unsafe_path.into(),
                    content: String::new(),
                },
            ];
            assert!(
                matches!(
                    write_export(&root, &files),
                    Err(CompilerError::UnsafePath(_))
                ),
                "{unsafe_path}"
            );
            assert!(!root.exists());
        }
    }
}
