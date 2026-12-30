//! Lists the folders and video files below the media root.

use std::{
    io,
    path::{Component, Path, PathBuf},
    time::UNIX_EPOCH,
};

use serde::Serialize;
use utoipa::ToSchema;
use walkdir::{DirEntry, WalkDir};

use crate::file_name::{self, Detected, LibraryType};

const VIDEO_EXTENSIONS: [&str; 14] = ["avi", "flv", "m2ts", "m4v", "mkv", "mov", "mp4", "mpeg", "mpg", "mts", "ogv", "ts", "webm", "wmv"];
const SYSTEM_FOLDERS: [&str; 8] =
    ["#recycle", "$recycle.bin", "@eadir", "bdmv", "lost+found", "system volume information", "theme-music", "video_ts"];
/// Folders with bonus material inside of the folder of a movie or series
const EXTRAS_FOLDERS: [&str; 12] = [
    "backdrops",
    "behind the scenes",
    "deleted scenes",
    "extras",
    "featurettes",
    "interviews",
    "other",
    "sample",
    "samples",
    "scenes",
    "shorts",
    "trailers",
];
const EXTRAS_SUFFIXES: [&str; 7] = ["-behindthescenes", "-deleted", "-featurette", "-interview", "-sample", "-short", "-trailer"];

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ListedFile {
    /// Relative to the folder of the library
    pub path: String,
    pub size: u64,
    /// Milliseconds since 1970
    pub modified_at: u64,
    /// Missing if the file cannot be assigned to a movie or an episode
    pub detected: Option<Detected>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct FileList {
    pub files: Vec<ListedFile>,
    /// Paths that could not be read. Files below them may still exist.
    pub unreadable: Vec<String>,
}

/// Turns a path from a request into an absolute path. Fails if the path is outside of the root, also through a symlink.
pub fn resolve(root: &Path, path: impl AsRef<Path>) -> io::Result<PathBuf> {
    let path = path.as_ref();
    if !path.components().all(|component| matches!(component, Component::Normal(_))) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "The path must be relative and must not contain `..`"));
    }

    let root = root.canonicalize()?;
    let resolved = root.join(path).canonicalize()?;
    if resolved.starts_with(&root) { Ok(resolved) } else { Err(io::Error::from(io::ErrorKind::NotFound)) }
}

pub fn list_folders(root: &Path, path: &str) -> io::Result<Vec<String>> {
    let mut folders: Vec<String> = resolve(root, path)?
        .read_dir()?
        .filter_map(Result::ok)
        .filter(|entry| entry.path().is_dir())
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|name| !is_system_folder(name))
        .collect();
    folders.sort_by_key(|name| name.to_lowercase());
    Ok(folders)
}

pub fn list_files(root: &Path, folder: &str, library_type: LibraryType) -> io::Result<FileList> {
    let folder = resolve(root, folder)?;
    let root = root.canonicalize()?;
    folder.read_dir()?;

    let mut list = FileList { files: Vec::new(), unreadable: Vec::new() };
    let entries = WalkDir::new(&folder).min_depth(1).follow_links(true).sort_by_file_name().into_iter();
    for entry in entries.filter_entry(|entry| is_relevant(entry, &root)) {
        match entry {
            Ok(entry) if entry.file_type().is_file() && is_video(entry.path()) => match read_file(&entry, &folder, library_type) {
                Ok(file) => list.files.push(file),
                Err(error) => report_unreadable(&mut list, &folder, Some(entry.path()), &error),
            },
            Ok(_) => {}
            Err(error) => report_unreadable(&mut list, &folder, error.path(), &error),
        }
    }
    Ok(list)
}

fn report_unreadable(list: &mut FileList, folder: &Path, path: Option<&Path>, error: &dyn std::error::Error) {
    tracing::warn!(?path, %error, "Cannot read a path in the library");
    // An empty path stands for the whole library
    let relative = path.and_then(|path| path.strip_prefix(folder).ok()).unwrap_or(Path::new(""));
    list.unreadable.push(relative.to_string_lossy().into_owned());
}

fn read_file(entry: &DirEntry, folder: &Path, library_type: LibraryType) -> io::Result<ListedFile> {
    let metadata = entry.metadata()?;
    let path = entry.path().strip_prefix(folder).map_err(io::Error::other)?;
    let modified_at = metadata.modified()?.duration_since(UNIX_EPOCH).map_or(0, |duration| duration.as_millis());

    Ok(ListedFile {
        path: path.to_str().ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "The path is not valid UTF-8"))?.to_owned(),
        size: metadata.len(),
        modified_at: u64::try_from(modified_at).map_err(io::Error::other)?,
        detected: file_name::detect(path, library_type),
    })
}

fn is_relevant(entry: &DirEntry, root: &Path) -> bool {
    let name = entry.file_name().to_string_lossy();
    if entry.path_is_symlink() && !entry.path().canonicalize().is_ok_and(|target| target.starts_with(root)) {
        return false;
    }
    if entry.file_type().is_dir() {
        !is_system_folder(&name) && (entry.depth() == 1 || !EXTRAS_FOLDERS.contains(&name.to_lowercase().as_str()))
    } else {
        !name.starts_with('.')
    }
}

fn is_system_folder(name: &str) -> bool {
    name.starts_with('.') || SYSTEM_FOLDERS.contains(&name.to_lowercase().as_str())
}

fn is_video(path: &Path) -> bool {
    let extension = path.extension().and_then(|extension| extension.to_str()).map(str::to_lowercase);
    let stem = path.file_stem().map_or_default(|stem| stem.to_string_lossy().to_lowercase());

    extension.is_some_and(|extension| VIDEO_EXTENSIONS.contains(&extension.as_str()))
        && stem != "sample"
        && !EXTRAS_SUFFIXES.iter().any(|suffix| stem.ends_with(suffix))
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::{TempDir, tempdir};

    use super::*;

    fn create(files: &[&str]) -> TempDir {
        let root = tempdir().unwrap();
        for file in files {
            let path = root.path().join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, "video").unwrap();
        }
        root
    }

    fn paths(root: &TempDir, folder: &str) -> Vec<String> {
        list_files(root.path(), folder, LibraryType::Movies).unwrap().files.into_iter().map(|file| file.path).collect()
    }

    #[test]
    fn lists_only_videos() {
        let root = create(&[
            "movies/Heat (1995)/Heat (1995).MKV",
            "movies/Heat (1995)/Heat (1995).srt",
            "movies/Heat (1995)/Heat (1995)-trailer.mkv",
            "movies/Heat (1995)/Extras/Making of.mkv",
            "movies/.trash/Old (1990).mkv",
            "movies/@eaDir/Thumb.mkv",
            "movies/Extras (2005).mp4",
            "series/Dark S01E01.mkv",
        ]);

        assert_eq!(paths(&root, "movies"), ["Extras (2005).mp4", "Heat (1995)/Heat (1995).MKV"]);
    }

    #[test]
    fn reads_size_and_detected_title() {
        let root = create(&["movies/Heat (1995).mkv"]);

        let list = list_files(root.path(), "movies", LibraryType::Movies).unwrap();

        assert_eq!(list.files[0].size, 5);
        assert!(list.files[0].modified_at > 0);
        assert_eq!(list.files[0].detected.as_ref().unwrap().title, "Heat");
        assert_eq!(list.unreadable, [""; 0]);
    }

    #[test]
    fn rejects_paths_outside_of_the_root() {
        let root = create(&["movies/Heat (1995).mkv"]);

        for path in ["../", "movies/../..", "/etc", "missing"] {
            assert!(resolve(root.path(), path).is_err(), "{path}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn ignores_symlinks_that_leave_the_root() {
        use std::os::unix::fs::symlink;

        let outside = create(&["Secret (2000).mkv"]);
        let root = create(&["movies/Heat (1995).mkv", "more/Alien (1979).mkv"]);
        symlink(outside.path(), root.path().join("movies/outside")).unwrap();
        symlink(root.path().join("more"), root.path().join("movies/more")).unwrap();

        assert_eq!(paths(&root, "movies"), ["Heat (1995).mkv", "more/Alien (1979).mkv"]);
        assert!(resolve(root.path(), "movies/outside").is_err());
    }

    #[test]
    fn lists_folders() {
        let root = create(&["Series/a.mkv", "movies/a.mkv", ".hidden/a.mkv", "file.mkv"]);

        assert_eq!(list_folders(root.path(), "").unwrap(), ["movies", "Series"]);
        assert_eq!(list_folders(root.path(), "movies").unwrap(), [""; 0]);
    }
}
