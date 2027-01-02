//! Runs ffmpeg for the clients that watch with HLS, and limits processes and disk space.

use std::{
    collections::{BTreeMap, HashMap, VecDeque},
    io,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, MutexGuard, PoisonError,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant, SystemTime},
};

use anyhow::Context;
use serde::Serialize;
use tokio::{
    fs::File,
    sync::{Mutex as AsyncMutex, OwnedSemaphorePermit, Semaphore, watch},
    task::AbortHandle,
    time::{error::Elapsed, interval, timeout},
};

use crate::gpu::{Device, Devices};
use crate::playback::{
    cache::{self, Cache},
    convert::{self, VideoFormat},
    keyframes,
    plan::{Plan, TICKS_PER_SECOND, from_seconds, to_seconds},
    remux::{Output, Remuxer, Source},
    token::{HlsSelection, VideoConversion},
};

/// ffmpeg waits when it is this far ahead of the client.
const BUFFER_AHEAD: i64 = 60 * TICKS_PER_SECOND;
/// Waiting for the next segments is faster than starting ffmpeg again.
const MAX_SEGMENTS_TO_WAIT: usize = 3;
const SEGMENT_TIMEOUT: Duration = Duration::from_secs(60);
/// A paused client loads nothing, so ffmpeg stops. It starts again as soon as the client needs the next segment.
const STOP_PROCESS_AFTER: Duration = Duration::from_secs(30);
const REMOVE_SESSION_AFTER: Duration = Duration::from_mins(10);
/// If all processes are in use, a client that has loaded nothing for this time loses its process.
const TAKE_PROCESS_AFTER: Duration = Duration::from_secs(12);
const PROCESS_EXIT_TIMEOUT: Duration = Duration::from_secs(2);
const CLEANUP_INTERVAL: Duration = Duration::from_secs(5);
const MAX_CACHED_VIDEOS: usize = 100;
/// A GPU that hangs does not report an error. Includes the time in which the first start compiles the code for the GPU.
const GPU_TIMEOUT: Duration = Duration::from_secs(if cfg!(test) { 6 } else { 15 });
/// The reason can be temporary, for example if other programs use the GPU.
const AVOID_GPU_AFTER_ERROR: Duration = Duration::from_mins(30);
/// A slow disk can be the reason as well. Long enough for the client to start the playback again.
const AVOID_GPU_AFTER_TIMEOUT: Duration = Duration::from_mins(2);

#[derive(Debug)]
pub struct Settings {
    pub ffmpeg_path: PathBuf,
    pub ffprobe_path: PathBuf,
    pub cache_path: PathBuf,
    pub max_cache_size: u64,
    pub max_processes: usize,
    pub devices: Devices,
}

#[derive(Debug)]
pub enum SessionError {
    /// The segment does not exist
    NotFound,
    /// Too many processes, or the client has already jumped to another position
    Busy,
    /// The next segments don't fit to the delivered ones. The client has to start the playback again.
    Outdated,
    Failed(anyhow::Error),
}

impl<E: Into<anyhow::Error>> From<E> for SessionError {
    fn from(error: E) -> Self {
        Self::Failed(error.into())
    }
}

struct CachedSegment {
    size: u64,
    last_used: Instant,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum RunStatus {
    Active,
    Finished,
    Failed,
}

struct Run {
    id: u64,
    next: usize,
    status: RunStatus,
    abort: AbortHandle,
}

/// What the last process has done
#[derive(Clone, Copy, Default)]
struct Work {
    /// Length of the created segments, in ticks of the plan
    created: i64,
    /// Without the time in which the process waits for the client
    duration: Duration,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
enum Encoder {
    Cpu,
    Nvidia,
    Vaapi,
}

impl From<&Device> for Encoder {
    fn from(device: &Device) -> Self {
        match device {
            Device::Cpu => Self::Cpu,
            Device::Nvidia { .. } => Self::Nvidia,
            Device::Vaapi { .. } => Self::Vaapi,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Statistics {
    /// Missing if the video is copied
    video_encoder: Option<Encoder>,
    /// How many seconds of the video are created per second
    speed: Option<f64>,
    /// In bits per second, of the segments in the cache
    bit_rate: Option<f64>,
    /// Since the start of the playback
    sent_bytes: u64,
}

#[derive(Default)]
struct State {
    run: Option<Run>,
    has_init: bool,
    work: Work,
    segments: BTreeMap<usize, CachedSegment>,
    /// Last segment that the client asked for
    requested: usize,
    /// The session has been removed. Requests that still wait must not start a process.
    is_closed: bool,
    /// The GPU has failed after the client received a part of its video
    is_outdated: bool,
}

impl State {
    fn is_covered(&self, segment: usize) -> bool {
        self.run
            .as_ref()
            .is_some_and(|run| run.status == RunStatus::Active && (run.next..=run.next + MAX_SEGMENTS_TO_WAIT).contains(&segment))
    }

    fn has_active_run(&self) -> bool {
        self.run.as_ref().is_some_and(|run| run.status == RunStatus::Active)
    }

    fn update_run(&mut self, id: u64, update: impl FnOnce(&mut Run)) {
        if let Some(run) = self.run.as_mut().filter(|run| run.id == id) {
            update(run);
        }
    }
}

pub struct Session {
    source: Source,
    plan: Arc<Plan>,
    device: Mutex<Device>,
    folder: PathBuf,
    state: watch::Sender<State>,
    /// Prevents that requests at the same time start several processes
    start: AsyncMutex<()>,
    last_used: Mutex<Instant>,
    sent_bytes: AtomicU64,
}

impl Session {
    pub fn plan(&self) -> &Plan {
        &self.plan
    }

    pub fn add_sent_bytes(&self, count: usize) {
        self.sent_bytes.fetch_add(count as u64, Ordering::Relaxed);
    }

    fn statistics(&self) -> Statistics {
        let state = self.state.borrow();
        let ratio = |value: f64, seconds: f64| (seconds > 0.0).then(|| value / seconds);
        let size: u64 = state.segments.values().map(|segment| segment.size).sum();
        let duration: i64 = state.segments.keys().map(|index| self.plan.start(index + 1) - self.plan.start(*index)).sum();
        #[expect(clippy::cast_precision_loss, reason = "The size of the cache is far below 2^52")]
        let bits = size as f64 * 8.0;
        Statistics {
            video_encoder: self.is_converting().then(|| Encoder::from(&*lock(&self.device))),
            speed: ratio(to_seconds(state.work.created), state.work.duration.as_secs_f64()).filter(|speed| *speed > 0.0),
            bit_rate: ratio(bits, to_seconds(duration)),
            sent_bytes: self.sent_bytes.load(Ordering::Relaxed),
        }
    }

    fn is_converting(&self) -> bool {
        self.source.video_format.is_some()
    }

    fn uses_gpu(&self) -> bool {
        self.is_converting() && *lock(&self.device) != Device::Cpu
    }

    fn touch(&self) {
        *lock(&self.last_used) = Instant::now();
    }

    fn idle_time(&self) -> Duration {
        lock(&self.last_used).elapsed()
    }

    fn stop_run(&self) {
        self.state.send_if_modified(|state| match state.run.take() {
            Some(run) => {
                run.abort.abort();
                true
            }
            None => false,
        });
    }
}

#[derive(PartialEq, Eq)]
struct PlanKey {
    file: PathBuf,
    modified_at: SystemTime,
    video_index: u32,
    is_converted: bool,
}

#[derive(Clone)]
struct PreparedVideo {
    plan: Arc<Plan>,
    /// Only for converted video
    format: Option<VideoFormat>,
}

pub struct Sessions {
    settings: Settings,
    cache: Cache,
    cache_size: AtomicU64,
    processes: Arc<Semaphore>,
    /// These processes are part of `processes`
    conversions: Arc<Semaphore>,
    max_conversions: Mutex<usize>,
    next_run_id: AtomicU64,
    active: AsyncMutex<HashMap<String, Arc<Session>>>,
    videos: Mutex<VecDeque<(PlanKey, PreparedVideo)>>,
    /// Files that a GPU could not convert, with the selected GPU and the time until which the CPU is used
    gpu_failures: Mutex<HashMap<(PathBuf, Option<String>), Instant>>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Sessions {
    pub fn new(settings: Settings) -> anyhow::Result<Arc<Self>> {
        Ok(Arc::new(Self {
            cache: Cache::open(&settings.cache_path)?,
            cache_size: AtomicU64::new(0),
            processes: Arc::new(Semaphore::new(settings.max_processes)),
            conversions: Arc::new(Semaphore::new(0)),
            max_conversions: Mutex::new(0),
            next_run_id: AtomicU64::new(0),
            active: AsyncMutex::default(),
            videos: Mutex::default(),
            gpu_failures: Mutex::default(),
            settings,
        }))
    }

    pub fn ffmpeg_path(&self) -> &Path {
        &self.settings.ffmpeg_path
    }

    /// Stops processes and removes sessions that nobody uses anymore.
    pub async fn clean_up_regularly(self: Arc<Self>) {
        let mut interval = interval(CLEANUP_INTERVAL);
        loop {
            interval.tick().await;
            self.clean_up(STOP_PROCESS_AFTER, REMOVE_SESSION_AFTER).await;
        }
    }

    pub async fn clean_up(&self, stop_process_after: Duration, remove_session_after: Duration) {
        let unused: Vec<_> = {
            let mut sessions = self.active.lock().await;
            for session in sessions.values().filter(|session| session.idle_time() >= stop_process_after) {
                session.stop_run();
            }
            sessions.extract_if(|_, session| session.idle_time() >= remove_session_after).map(|(_, session)| session).collect()
        };
        for session in unused {
            self.discard(&session).await;
        }
    }

    pub async fn stop(&self, id: &str) {
        let session = self.active.lock().await.remove(id);
        if let Some(session) = session {
            self.discard(&session).await;
        }
    }

    pub async fn stop_all(&self) {
        let sessions: Vec<_> = self.active.lock().await.drain().map(|(_, session)| session).collect();
        for session in sessions {
            self.discard(&session).await;
        }
    }

    async fn discard(&self, session: &Session) {
        // Waits until no request is about to start a process
        let _guard = session.start.lock().await;
        session.stop_run();
        let mut size = 0;
        session.state.send_modify(|state| {
            state.is_closed = true;
            size = std::mem::take(&mut state.segments).values().map(|segment| segment.size).sum();
        });
        self.cache_size.fetch_sub(size, Ordering::Relaxed);
        if let Err(error) = tokio::fs::remove_dir_all(&session.folder).await {
            tracing::warn!(%error, "Cannot delete the segments of a session");
        }
    }

    /// Does not count as use of the session, so that it still ends if the client only asks for statistics.
    pub async fn statistics(&self, id: &str) -> Option<Statistics> {
        self.active.lock().await.get(id).map(|session| session.statistics())
    }

    pub async fn get_or_create(&self, id: &str, file: PathBuf, selection: HlsSelection) -> Result<Arc<Session>, SessionError> {
        if let Some(session) = self.active.lock().await.get(id) {
            session.touch();
            return Ok(session.clone());
        }

        // Can take long for files without an index, so other clients must not wait for it
        let PreparedVideo { plan, format } = self.prepare_video(&file, &selection).await?;
        let mut sessions = self.active.lock().await;
        if let Some(session) = sessions.get(id) {
            return Ok(session.clone());
        }
        let session = Arc::new(Session {
            device: Mutex::new(self.pick_device(&file, selection.video_conversion.as_ref())),
            source: Source { file, selection, video_format: format },
            plan,
            folder: self.cache.create_folder(id).await?,
            state: watch::Sender::default(),
            start: AsyncMutex::default(),
            last_used: Mutex::new(Instant::now()),
            sent_bytes: AtomicU64::default(),
        });
        sessions.insert(id.into(), session.clone());
        Ok(session)
    }

    fn pick_device(&self, file: &Path, conversion: Option<&VideoConversion>) -> Device {
        let mut failures = lock(&self.gpu_failures);
        failures.retain(|_, avoid_until| *avoid_until > Instant::now());
        let selected = conversion.and_then(|conversion| conversion.device.clone());
        let device = self.settings.devices.pick(selected.as_deref());
        if failures.contains_key(&(file.to_owned(), selected)) { Device::Cpu } else { device }
    }

    /// Processes that already run stay, so a lower limit applies as soon as they end. Returns whether more run than allowed.
    fn limit_conversions(&self, conversion: &VideoConversion) -> bool {
        let limit = conversion.max_conversions.unwrap_or(self.settings.max_processes);
        let mut current = lock(&self.max_conversions);
        if limit > *current {
            self.conversions.add_permits(limit - *current);
            *current = limit;
        } else {
            *current -= self.conversions.forget_permits(*current - limit);
        }
        *current > limit
    }

    async fn prepare_video(&self, file: &Path, selection: &HlsSelection) -> anyhow::Result<PreparedVideo> {
        let key = PlanKey {
            file: file.to_owned(),
            modified_at: tokio::fs::metadata(file).await?.modified()?,
            video_index: selection.video_index,
            is_converted: selection.video_conversion.is_some(),
        };
        if let Some((_, video)) = lock(&self.videos).iter().find(|(cached, _)| *cached == key) {
            return Ok(video.clone());
        }

        let ffprobe_path = &self.settings.ffprobe_path;
        let video = if key.is_converted {
            let format = convert::probe(ffprobe_path, file, key.video_index).await?;
            let plan = Plan::with_frame_rate(format.frame_rate, format.origin, format.duration);
            PreparedVideo { plan: Arc::new(plan), format: Some(format) }
        } else {
            let index = keyframes::read(ffprobe_path, file, key.video_index).await?;
            PreparedVideo { plan: Arc::new(Plan::new(&index)), format: None }
        };
        let mut videos = lock(&self.videos);
        videos.push_back((key, video.clone()));
        if videos.len() > MAX_CACHED_VIDEOS {
            videos.pop_front();
        }
        Ok(video)
    }

    /// Starts ffmpeg before the client asks for the first segment.
    pub async fn prepare(self: &Arc<Self>, session: &Arc<Session>, start: f64) -> Result<(), SessionError> {
        let segment = session.plan.segment_at(from_seconds(start));
        let _guard = session.start.lock().await;
        let is_available = {
            let state = session.state.borrow();
            state.has_init && state.segments.contains_key(&segment) || state.is_covered(segment)
        };
        if is_available { Ok(()) } else { self.start_run(session, segment).await }
    }

    pub async fn init(self: &Arc<Self>, session: &Arc<Session>) -> Result<File, SessionError> {
        self.wait(session, None).await
    }

    pub async fn segment(self: &Arc<Self>, session: &Arc<Session>, segment: usize) -> Result<File, SessionError> {
        if segment >= session.plan.segment_count() {
            return Err(SessionError::NotFound);
        }
        session.state.send_modify(|state| state.requested = segment);
        self.wait(session, Some(segment)).await
    }

    /// Waits for a segment, or for the description of the tracks if there is no segment.
    async fn wait(self: &Arc<Self>, session: &Arc<Session>, segment: Option<usize>) -> Result<File, SessionError> {
        let is_ready = |state: &State| segment.map_or(state.has_init, |segment| state.segments.contains_key(&segment));
        let mut changes = session.state.subscribe();
        let mut started_run = None;
        loop {
            session.touch();
            let run_id = {
                let _guard = session.start.lock().await;
                if session.state.borrow().is_closed {
                    return Err(SessionError::Busy);
                }
                if is_ready(&session.state.borrow()) {
                    match Self::open(session, segment).await {
                        Err(error) if error.kind() == io::ErrorKind::NotFound => self.forget(session, segment),
                        result => return Ok(result?),
                    }
                }
                if session.state.borrow().is_outdated {
                    return Err(SessionError::Outdated);
                }

                let (requested, is_covered, run) = {
                    let state = session.state.borrow();
                    let wanted = segment.unwrap_or(state.requested);
                    let is_covered = if segment.is_some() { state.is_covered(wanted) } else { state.has_active_run() };
                    (state.requested, is_covered, state.run.as_ref().map(|run| (run.id, run.status)))
                };
                match run {
                    Some((id, status)) if started_run == Some(id) && status != RunStatus::Active => {
                        return Err(match status {
                            RunStatus::Failed => anyhow::anyhow!("ffmpeg failed").into(),
                            _ => SessionError::NotFound,
                        });
                    }
                    Some((id, _)) if is_covered => started_run = Some(id),
                    // The client has jumped to another position in the meantime. Its new request needs the process.
                    _ if started_run.is_some() && segment.is_some_and(|segment| segment != requested) => return Err(SessionError::Busy),
                    _ => {
                        self.start_run(session, segment.unwrap_or(requested)).await?;
                        started_run = session.state.borrow().run.as_ref().map(|run| run.id);
                    }
                }
                started_run
            };

            let has_changed = |state: &State| {
                is_ready(state) || state.run.as_ref().is_none_or(|run| Some(run.id) != run_id || run.status != RunStatus::Active)
            };
            // Regularly shows that the session is in use while the client waits for a slow disk
            let wait = async {
                while timeout(CLEANUP_INTERVAL, changes.wait_for(has_changed)).await.is_err() {
                    session.touch();
                }
            };
            if timeout(SEGMENT_TIMEOUT, wait).await.is_err() {
                return Err(anyhow::anyhow!("ffmpeg takes too long").into());
            }
        }
    }

    async fn open(session: &Session, segment: Option<usize>) -> io::Result<File> {
        let Some(segment) = segment else { return File::open(cache::init_path(&session.folder)).await };
        session.state.send_if_modified(|state| {
            if let Some(cached) = state.segments.get_mut(&segment) {
                cached.last_used = Instant::now();
            }
            false
        });
        File::open(cache::segment_path(&session.folder, segment)).await
    }

    /// Somebody has deleted a file of the cache.
    fn forget(&self, session: &Session, segment: Option<usize>) {
        session.state.send_modify(|state| match segment {
            Some(segment) => {
                let size = state.segments.remove(&segment).map_or(0, |segment| segment.size);
                self.cache_size.fetch_sub(size, Ordering::Relaxed);
            }
            None => state.has_init = false,
        });
    }

    /// Replaces the current process of the session. The caller holds the lock for the start.
    async fn start_run(self: &Arc<Self>, session: &Arc<Session>, segment: usize) -> Result<(), SessionError> {
        if session.state.borrow().is_closed {
            return Err(SessionError::Busy);
        }
        if session.state.borrow().is_outdated {
            return Err(SessionError::Outdated);
        }
        session.stop_run();
        let permits = self.reserve_process(session).await?;
        let id = self.next_run_id.fetch_add(1, Ordering::Relaxed);
        tracing::debug!(id, segment, file = %session.source.file.display(), "Starting ffmpeg");

        let remuxer = self.start_remuxer(session, segment)?;
        // The task must not finish before the state knows it
        let (started, wait_for_start) = tokio::sync::oneshot::channel::<()>();
        let task = tokio::spawn({
            let (sessions, session) = (self.clone(), session.clone());
            async move {
                wait_for_start.await.ok();
                let result = sessions.run_with_fallback(&session, id, remuxer, segment).await;
                drop(permits);
                let status = match result {
                    Ok(()) => RunStatus::Finished,
                    Err(error) => {
                        tracing::error!(error = format!("{error:#}"), file = %session.source.file.display(), "Cannot prepare a file for playback");
                        RunStatus::Failed
                    }
                };
                session.state.send_modify(|state| state.update_run(id, |run| run.status = status));
            }
        });
        session.state.send_modify(|state| {
            state.requested = segment;
            state.run = Some(Run { id, next: segment, status: RunStatus::Active, abort: task.abort_handle() });
        });
        started.send(()).ok();
        Ok(())
    }

    fn start_remuxer(&self, session: &Session, segment: usize) -> anyhow::Result<Remuxer> {
        let device = lock(&session.device).clone();
        Remuxer::start(&self.settings.ffmpeg_path, &session.source, &device, session.plan.clone(), segment)
    }

    /// Continues with the CPU if the GPU fails. Both create different streams, so a client that already plays has to start again.
    async fn run_with_fallback(&self, session: &Session, id: u64, remuxer: Remuxer, segment: usize) -> anyhow::Result<()> {
        let result = self.run(session, id, remuxer).await;
        let Err(error) = &result else { return result };
        if !session.uses_gpu() {
            return result;
        }

        tracing::warn!(error = format!("{error:#}"), file = %session.source.file.display(), "The GPU cannot convert a file, using the CPU");
        let device = session.source.selection.video_conversion.as_ref().and_then(|conversion| conversion.device.clone());
        let avoid_for = if error.is::<Elapsed>() { AVOID_GPU_AFTER_TIMEOUT } else { AVOID_GPU_AFTER_ERROR };
        lock(&self.gpu_failures).insert((session.source.file.clone(), device), Instant::now() + avoid_for);
        if session.state.borrow().has_init {
            session.state.send_modify(|state| state.is_outdated = true);
            return result;
        }
        *lock(&session.device) = Device::Cpu;
        self.run(session, id, self.start_remuxer(session, segment)?).await
    }

    async fn reserve_process(&self, session: &Arc<Session>) -> Result<Vec<OwnedSemaphorePermit>, SessionError> {
        let mut permits = Vec::new();
        if let Some(conversion) = &session.source.selection.video_conversion {
            let is_above_limit = self.limit_conversions(conversion);
            // Taking the place of another session would keep the number above the limit
            permits.push(self.reserve(&self.conversions, session, |other| !is_above_limit && other.is_converting()).await?);
        }
        permits.push(self.reserve(&self.processes, session, |_| true).await?);
        Ok(permits)
    }

    /// If everything is in use, takes the place of the least used session among those that occupy the semaphore.
    async fn reserve(
        &self,
        semaphore: &Arc<Semaphore>,
        session: &Arc<Session>,
        occupies: impl Fn(&Session) -> bool,
    ) -> Result<OwnedSemaphorePermit, SessionError> {
        if let Ok(permit) = semaphore.clone().try_acquire_owned() {
            return Ok(permit);
        }

        let least_used = {
            let sessions = self.active.lock().await;
            let others =
                sessions.values().filter(|other| !Arc::ptr_eq(other, session) && occupies(other) && other.state.borrow().has_active_run());
            others.max_by_key(|other| other.idle_time()).filter(|other| other.idle_time() >= TAKE_PROCESS_AFTER).cloned()
        };
        if let Some(least_used) = least_used {
            least_used.stop_run();
        }
        // Also covers the previous process of this session, which needs a moment to exit
        let permit = timeout(PROCESS_EXIT_TIMEOUT, semaphore.clone().acquire_owned()).await;
        permit.map_err(|_| SessionError::Busy)?.map_err(Into::into)
    }

    async fn run(&self, session: &Session, id: u64, mut remuxer: Remuxer) -> anyhow::Result<()> {
        let mut changes = session.state.subscribe();
        session.state.send_modify(|state| state.work = Work::default());
        let mut started_at = Instant::now();
        let time_limit = if session.uses_gpu() { GPU_TIMEOUT } else { Duration::MAX };
        while let Some(output) = timeout(time_limit, remuxer.next()).await.context("ffmpeg creates no output")?? {
            match output {
                Output::Init(data) => {
                    if !session.state.borrow().has_init {
                        cache::write_init(&session.folder, &data).await?;
                        session.state.send_modify(|state| state.has_init = true);
                    }
                }
                Output::Segment(segment) => {
                    let size = cache::write_segment(&session.folder, &segment).await?;
                    let next = segment.index + 1;
                    let mut replaced = None;
                    session.state.send_modify(|state| {
                        replaced = state.segments.insert(segment.index, CachedSegment { size, last_used: Instant::now() });
                        state.update_run(id, |run| run.next = next);
                        state.work.created += session.plan.start(next) - session.plan.start(next - 1);
                        state.work.duration += started_at.elapsed();
                    });
                    self.cache_size.fetch_add(size, Ordering::Relaxed);
                    self.cache_size.fetch_sub(replaced.map_or(0, |replaced| replaced.size), Ordering::Relaxed);
                    self.limit_cache().await;

                    changes.wait_for(|state| !self.is_far_ahead(&session.plan, state, next)).await?;
                    started_at = Instant::now();
                }
            }
        }
        Ok(())
    }

    fn is_far_ahead(&self, plan: &Plan, state: &State, next: usize) -> bool {
        if next <= state.requested + 1 {
            return false;
        }
        let max_size = self.settings.max_cache_size / (2 * self.settings.max_processes as u64);
        let size: u64 = state.segments.range(state.requested + 1..next).map(|(_, segment)| segment.size).sum();
        size > max_size || plan.start(next) - plan.start(state.requested) > BUFFER_AHEAD
    }

    /// Deletes the segments that have not been used for the longest time, but none that a client needs next.
    async fn limit_cache(&self) {
        if self.cache_size.load(Ordering::Relaxed) <= self.settings.max_cache_size {
            return;
        }

        let sessions: Vec<_> = self.active.lock().await.values().cloned().collect();
        let mut candidates = Vec::new();
        for session in &sessions {
            let state = session.state.borrow();
            let needed = state.requested..=state.run.as_ref().map_or(state.requested, |run| run.next);
            let unneeded = state.segments.iter().filter(|(index, _)| !needed.contains(index));
            candidates.extend(unneeded.map(|(index, segment)| (segment.last_used, session, *index)));
        }
        candidates.sort_by_key(|(last_used, ..)| *last_used);

        for (_, session, index) in candidates {
            if self.cache_size.load(Ordering::Relaxed) <= self.settings.max_cache_size {
                break;
            }
            let mut removed = None;
            session.state.send_modify(|state| removed = state.segments.remove(&index));
            if let Some(removed) = removed {
                self.cache_size.fetch_sub(removed.size, Ordering::Relaxed);
                tokio::fs::remove_file(cache::segment_path(&session.folder, index)).await.ok();
            }
        }
    }
}
