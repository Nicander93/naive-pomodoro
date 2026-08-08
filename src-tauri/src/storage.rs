use crate::timer::{AppSettings, TimerState};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DailyStatistics {
    pub date: String,
    pub completed_focus_count: u32,
    pub focused_minutes: u32,
    pub completed_session_ids: Vec<String>,
}

impl DailyStatistics {
    pub fn today() -> Self {
        Self {
            date: local_date(),
            ..Self::default()
        }
    }
}

#[derive(Clone)]
pub struct Repositories {
    root: PathBuf,
}

impl Repositories {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }
    fn path(&self, name: &str) -> PathBuf {
        self.root.join(name)
    }
    pub fn load_settings(&self) -> AppSettings {
        self.load("settings.json").unwrap_or_default()
    }
    pub fn save_settings(&self, value: &AppSettings) -> Result<(), String> {
        self.save("settings.json", value)
    }
    pub fn load_state(&self) -> Option<TimerState> {
        self.load("session.json")
    }
    pub fn save_state(&self, value: &TimerState) -> Result<(), String> {
        self.save("session.json", value)
    }
    pub fn load_today(&self) -> DailyStatistics {
        let value: DailyStatistics = self
            .load("statistics.json")
            .unwrap_or_else(DailyStatistics::today);
        if value.date == local_date() {
            value
        } else {
            DailyStatistics::today()
        }
    }
    pub fn record_focus(
        &self,
        session_id: &str,
        duration_ms: u64,
    ) -> Result<DailyStatistics, String> {
        let mut value = self.load_today();
        if !value
            .completed_session_ids
            .iter()
            .any(|id| id == session_id)
        {
            value.completed_session_ids.push(session_id.to_owned());
            value.completed_focus_count += 1;
            value.focused_minutes += (duration_ms / 60_000) as u32;
            self.save("statistics.json", &value)?;
        }
        Ok(value)
    }
    fn load<T: DeserializeOwned>(&self, name: &str) -> Option<T> {
        let path = self.path(name);
        let content = fs::read_to_string(&path).ok()?;
        match serde_json::from_str(&content) {
            Ok(value) => Some(value),
            Err(_) => {
                let broken = self.path(&format!("{name}.broken-{}", timestamp_ms()));
                let _ = fs::rename(path, broken);
                None
            }
        }
    }
    fn save<T: Serialize>(&self, name: &str, value: &T) -> Result<(), String> {
        fs::create_dir_all(&self.root).map_err(|e| e.to_string())?;
        let path = self.path(name);
        let temp = self.path(&format!("{name}.tmp"));
        let bytes = serde_json::to_vec_pretty(value).map_err(|e| e.to_string())?;
        let mut file = fs::File::create(&temp).map_err(|e| e.to_string())?;
        file.write_all(&bytes)
            .and_then(|_| file.sync_all())
            .map_err(|e| e.to_string())?;
        replace_file(&temp, &path).map_err(|e| e.to_string())
    }
}

fn timestamp_ms() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

#[cfg(windows)]
fn local_date() -> String {
    #[repr(C)]
    struct SystemTime {
        year: u16,
        month: u16,
        day_of_week: u16,
        day: u16,
        hour: u16,
        minute: u16,
        second: u16,
        milliseconds: u16,
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetLocalTime(value: *mut SystemTime);
    }
    let mut value = SystemTime {
        year: 0,
        month: 0,
        day_of_week: 0,
        day: 0,
        hour: 0,
        minute: 0,
        second: 0,
        milliseconds: 0,
    };
    unsafe {
        GetLocalTime(&mut value);
    }
    format!("{:04}-{:02}-{:02}", value.year, value.month, value.day)
}

#[cfg(target_vendor = "apple")]
fn local_date() -> String {
    use std::ffi::{c_char, c_int, c_long};

    #[repr(C)]
    struct Tm {
        second: c_int,
        minute: c_int,
        hour: c_int,
        day: c_int,
        month: c_int,
        year: c_int,
        week_day: c_int,
        year_day: c_int,
        is_dst: c_int,
        utc_offset: c_long,
        zone: *const c_char,
    }
    extern "C" {
        fn time(value: *mut i64) -> i64;
        fn localtime_r(value: *const i64, result: *mut Tm) -> *mut Tm;
    }

    let timestamp = unsafe { time(std::ptr::null_mut()) };
    let mut value = Tm {
        second: 0,
        minute: 0,
        hour: 0,
        day: 1,
        month: 0,
        year: 70,
        week_day: 0,
        year_day: 0,
        is_dst: 0,
        utc_offset: 0,
        zone: std::ptr::null(),
    };
    if unsafe { localtime_r(&timestamp, &mut value) }.is_null() {
        return "1970-01-01".into();
    }
    format!(
        "{:04}-{:02}-{:02}",
        value.year + 1900,
        value.month + 1,
        value.day
    )
}

#[cfg(all(not(windows), not(target_vendor = "apple")))]
fn local_date() -> String {
    "1970-01-01".into()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn focus_statistics_are_deduplicated() {
        let root = std::env::temp_dir().join(format!("naive-pomodoro-test-{}", timestamp_ms()));
        let repositories = Repositories::new(root.clone());
        repositories
            .record_focus("same-session", 25 * 60_000)
            .unwrap();
        let value = repositories
            .record_focus("same-session", 25 * 60_000)
            .unwrap();
        assert_eq!(value.completed_focus_count, 1);
        assert_eq!(value.focused_minutes, 25);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn broken_settings_are_backed_up_and_defaults_are_used() {
        let root = std::env::temp_dir().join(format!("naive-pomodoro-broken-{}", timestamp_ms()));
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("settings.json"), b"{not-json").unwrap();
        let repositories = Repositories::new(root.clone());
        assert_eq!(repositories.load_settings(), AppSettings::default());
        assert!(fs::read_dir(&root).unwrap().any(|entry| entry
            .unwrap()
            .file_name()
            .to_string_lossy()
            .starts_with("settings.json.broken-")));
        let _ = fs::remove_dir_all(root);
    }
}

fn replace_file(temp: &Path, target: &Path) -> std::io::Result<()> {
    replace_file_platform(temp, target)
}

#[cfg(windows)]
fn replace_file_platform(temp: &Path, target: &Path) -> std::io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    const MOVEFILE_REPLACE_EXISTING: u32 = 1;
    const MOVEFILE_WRITE_THROUGH: u32 = 8;
    #[link(name = "kernel32")]
    extern "system" {
        fn MoveFileExW(existing: *const u16, replacement: *const u16, flags: u32) -> i32;
    }
    let existing: Vec<u16> = temp.as_os_str().encode_wide().chain(Some(0)).collect();
    let replacement: Vec<u16> = target.as_os_str().encode_wide().chain(Some(0)).collect();
    let result = unsafe {
        MoveFileExW(
            existing.as_ptr(),
            replacement.as_ptr(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
        )
    };
    if result == 0 {
        Err(std::io::Error::last_os_error())
    } else {
        Ok(())
    }
}

#[cfg(not(windows))]
fn replace_file_platform(temp: &Path, target: &Path) -> std::io::Result<()> {
    fs::rename(temp, target)
}
