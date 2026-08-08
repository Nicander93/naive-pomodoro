use serde::{Deserialize, Serialize};

/// 番茄钟当前阶段。
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TimerPhase {
    Focus,
    ShortBreak,
    LongBreak,
}

/// 番茄钟运行状态。
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TimerStatus {
    Idle,
    Running,
    Paused,
    Completed,
}

/// 影响计时阶段的设置。
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TimerSettings {
    pub focus_minutes: u32,
    pub short_break_minutes: u32,
    pub long_break_minutes: u32,
    pub long_break_interval: u32,
    pub auto_start_next_phase: bool,
}

/// 应用的全部可持久化设置。
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub focus_minutes: u32,
    pub short_break_minutes: u32,
    pub long_break_minutes: u32,
    pub long_break_interval: u32,
    pub auto_start_next_phase: bool,
    pub reminder_window_enabled: bool,
    pub native_notification_enabled: bool,
    pub sound_enabled: bool,
    pub sound_id: String,
    pub sound_volume: u8,
    pub sound_repeat_count: u8,
    pub launch_at_login: bool,
    pub close_to_tray: bool,
    pub show_window_on_launch: bool,
    #[serde(default = "default_theme_color")]
    pub theme_color: String,
}

fn default_theme_color() -> String {
    "red".into()
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            focus_minutes: 25,
            short_break_minutes: 5,
            long_break_minutes: 15,
            long_break_interval: 4,
            auto_start_next_phase: false,
            reminder_window_enabled: true,
            native_notification_enabled: true,
            sound_enabled: true,
            sound_id: "soft-bell".into(),
            sound_volume: 60,
            sound_repeat_count: 1,
            launch_at_login: false,
            close_to_tray: true,
            show_window_on_launch: true,
            theme_color: default_theme_color(),
        }
    }
}

impl AppSettings {
    pub fn timer_settings(&self) -> TimerSettings {
        TimerSettings {
            focus_minutes: self.focus_minutes,
            short_break_minutes: self.short_break_minutes,
            long_break_minutes: self.long_break_minutes,
            long_break_interval: self.long_break_interval,
            auto_start_next_phase: self.auto_start_next_phase,
        }
    }

    pub fn validate(&self) -> Result<(), &'static str> {
        self.timer_settings().validate()?;
        if self.sound_volume > 100 {
            return Err("音量必须在 0 到 100 之间");
        }
        if !(1..=5).contains(&self.sound_repeat_count) {
            return Err("播放次数必须在 1 到 5 之间");
        }
        if !["soft-bell", "wood-tap", "simple-chime"].contains(&self.sound_id.as_str()) {
            return Err("未知的提示音类型");
        }
        if !["red", "green", "blue", "purple", "gray"].contains(&self.theme_color.as_str()) {
            return Err("未知的主题颜色");
        }
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        if !self.reminder_window_enabled && !self.native_notification_enabled && !self.sound_enabled
        {
            return Err("至少需要启用一种提醒方式");
        }
        #[cfg(any(target_os = "android", target_os = "ios"))]
        if !self.native_notification_enabled && !self.sound_enabled {
            return Err("移动端至少需要启用系统通知或提示音");
        }
        Ok(())
    }
}

impl Default for TimerSettings {
    fn default() -> Self {
        Self {
            focus_minutes: 25,
            short_break_minutes: 5,
            long_break_minutes: 15,
            long_break_interval: 4,
            auto_start_next_phase: false,
        }
    }
}

impl TimerSettings {
    /// 校验计划中定义的输入范围。
    pub fn validate(&self) -> Result<(), &'static str> {
        if !(1..=180).contains(&self.focus_minutes) {
            return Err("专注时长必须在 1 到 180 分钟之间");
        }
        if !(1..=60).contains(&self.short_break_minutes) {
            return Err("短休息时长必须在 1 到 60 分钟之间");
        }
        if !(1..=120).contains(&self.long_break_minutes) {
            return Err("长休息时长必须在 1 到 120 分钟之间");
        }
        if !(1..=12).contains(&self.long_break_interval) {
            return Err("长休息间隔必须在 1 到 12 之间");
        }
        Ok(())
    }

    pub fn duration_ms(&self, phase: TimerPhase) -> u64 {
        let minutes = match phase {
            TimerPhase::Focus => self.focus_minutes,
            TimerPhase::ShortBreak => self.short_break_minutes,
            TimerPhase::LongBreak => self.long_break_minutes,
        };
        u64::from(minutes) * 60_000
    }
}

/// Rust 内部持有的完整计时状态。
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TimerState {
    pub phase: TimerPhase,
    pub status: TimerStatus,
    pub duration_ms: u64,
    pub started_at_ms: Option<i64>,
    pub end_at_ms: Option<i64>,
    pub remaining_when_paused_ms: Option<u64>,
    pub completed_focus_count: u32,
    pub current_session_id: Option<String>,
    pub last_handled_session_id: Option<String>,
    pub is_extension: bool,
}

impl TimerState {
    pub fn new(settings: &TimerSettings) -> Self {
        Self {
            phase: TimerPhase::Focus,
            status: TimerStatus::Idle,
            duration_ms: settings.duration_ms(TimerPhase::Focus),
            started_at_ms: None,
            end_at_ms: None,
            remaining_when_paused_ms: None,
            completed_focus_count: 0,
            current_session_id: None,
            last_handled_session_id: None,
            is_extension: false,
        }
    }
}

/// 提供给前端的只读计时快照。
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TimerSnapshot {
    pub phase: TimerPhase,
    pub status: TimerStatus,
    pub duration_ms: u64,
    pub remaining_ms: u64,
    pub end_at_ms: Option<i64>,
    pub completed_focus_count: u32,
    pub next_phase: TimerPhase,
}
