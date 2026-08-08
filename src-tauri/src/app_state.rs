use crate::{
    storage::Repositories,
    timer::{AppSettings, Clock, Completion, SystemClock, TimerService, TimerSnapshot},
};
use std::sync::{atomic::AtomicBool, Mutex, RwLock};

pub struct AppState {
    pub timer: Mutex<TimerService>,
    pub settings: RwLock<AppSettings>,
    pub repositories: Repositories,
    pub is_quitting: AtomicBool,
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    pub tray_status: RwLock<Option<tauri::menu::MenuItem<tauri::Wry>>>,
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    pub tray_toggle: RwLock<Option<tauri::menu::MenuItem<tauri::Wry>>>,
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    pub tray_reset: RwLock<Option<tauri::menu::MenuItem<tauri::Wry>>>,
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    pub tray_skip: RwLock<Option<tauri::menu::MenuItem<tauri::Wry>>>,
}

impl AppState {
    pub fn snapshot(&self) -> TimerSnapshot {
        self.timer.lock().unwrap().snapshot(SystemClock.now_ms())
    }
    pub fn mutate<F>(&self, action: F) -> Result<(TimerSnapshot, Option<Completion>), String>
    where
        F: FnOnce(&mut TimerService, i64) -> Result<Option<Completion>, String>,
    {
        let now = SystemClock.now_ms();
        let mut timer = self
            .timer
            .lock()
            .map_err(|_| "计时状态不可用".to_string())?;
        let completion = action(&mut timer, now)?;
        let snapshot = timer.snapshot(now);
        self.repositories.save_state(timer.state())?;
        drop(timer);
        if let Some(done) = &completion {
            if done.phase == crate::timer::TimerPhase::Focus && !done.is_extension {
                self.repositories
                    .record_focus(&done.session_id, done.duration_ms)?;
            }
        }
        Ok((snapshot, completion))
    }
}
