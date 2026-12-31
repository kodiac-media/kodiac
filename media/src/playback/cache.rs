//! Folder for the segments. Its content can be deleted at any time.

use std::{
    io,
    path::{Path, PathBuf},
    sync::atomic::{AtomicU64, Ordering},
};

use anyhow::Context;
use tokio::{
    fs::{self, File},
    io::{AsyncWriteExt, BufWriter},
};

use crate::playback::{mp4, remux::Segment};

/// The cache only deletes things in its own folder, in case somebody configures a folder that contains other files.
const FOLDER_NAME: &str = "kodiac-streams";
const WRITE_BUFFER_SIZE: usize = 256 * 1024;

#[derive(Debug)]
pub struct Cache {
    folder: PathBuf,
}

impl Cache {
    /// Also deletes segments that are left from a crash.
    pub fn open(path: &Path) -> anyhow::Result<Self> {
        let folder = path.join(FOLDER_NAME);
        let context = || format!("Cannot write to the cache in {}", path.display());
        match std::fs::remove_dir_all(&folder) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error).with_context(context),
            _ => {}
        }
        std::fs::create_dir_all(&folder).with_context(context)?;
        Ok(Self { folder })
    }

    pub async fn create_folder(&self, session: &str) -> io::Result<PathBuf> {
        let folder = self.folder.join(session);
        fs::create_dir_all(&folder).await?;
        Ok(folder)
    }
}

pub fn init_path(folder: &Path) -> PathBuf {
    folder.join("init.mp4")
}

pub fn segment_path(folder: &Path, segment: usize) -> PathBuf {
    folder.join(format!("{segment}.m4s"))
}

/// Readers must never see a file that is not complete. The names are unique, because a stopped remuxer can still finish
/// its last write while the next one already runs.
fn temporary_path(folder: &Path) -> PathBuf {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    folder.join(format!("{}.tmp", COUNTER.fetch_add(1, Ordering::Relaxed)))
}

pub async fn write_init(folder: &Path, data: &[u8]) -> io::Result<()> {
    let temporary = temporary_path(folder);
    fs::write(&temporary, data).await?;
    fs::rename(temporary, init_path(folder)).await
}

/// Returns the size of the file.
pub async fn write_segment(folder: &Path, segment: &Segment) -> anyhow::Result<u64> {
    let temporary = temporary_path(folder);
    let header = mp4::segment_header(u32::try_from(segment.index + 1)?, &segment.tracks)?;

    let mut size = header.len();
    let mut file = BufWriter::with_capacity(WRITE_BUFFER_SIZE, File::create(&temporary).await?);
    file.write_all(&header).await?;
    for sample in segment.tracks.iter().flat_map(|track| &track.samples) {
        file.write_all(&sample.data).await?;
        size += sample.data.len();
    }
    file.flush().await?;
    drop(file);

    fs::rename(temporary, segment_path(folder, segment.index)).await?;
    Ok(size as u64)
}
