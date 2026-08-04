use super::{TimerPhase, TimerSettings, TimerSnapshot, TimerState, TimerStatus};
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TimerError {
    InvalidTransition(&'static str),
}

/// 某个 Session 首次完成时产生的结果。
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Completion {
    pub session_id: String,
    pub phase: TimerPhase,
    pub duration_ms: u64,
    pub is_extension: bool,
    pub next_phase: TimerPhase,
}

/// 计时状态转换的唯一实现，不依赖 Tauri 窗口。
pub struct TimerStateMachine {
    state: TimerState,
    settings: TimerSettings,
    next_session_number: u64,
}

impl TimerStateMachine {
    pub fn new(settings: TimerSettings) -> Result<Self, &'static str> {
        settings.validate()?;
        Ok(Self {
            state: TimerState::new(&settings),
            settings,
            next_session_number: 1,
        })
    }

    pub fn from_state(settings: TimerSettings, state: TimerState) -> Result<Self, &'static str> {
        settings.validate()?;
        Ok(Self {
            state,
            settings,
            next_session_number: 1,
        })
    }

    pub fn state(&self) -> &TimerState {
        &self.state
    }

    pub fn settings(&self) -> &TimerSettings {
        &self.settings
    }

    pub fn update_settings(&mut self, settings: TimerSettings) -> Result<(), &'static str> {
        settings.validate()?;
        self.settings = settings;
        if self.state.status == TimerStatus::Idle {
            self.state.duration_ms = self.settings.duration_ms(self.state.phase);
        }
        Ok(())
    }

    /// 开始当前阶段；重复开始保持幂等。
    pub fn start(&mut self, now_ms: i64) -> Result<(), TimerError> {
        if self.state.status == TimerStatus::Running {
            return Ok(());
        }
        if self.state.status == TimerStatus::Paused {
            return Err(TimerError::InvalidTransition("暂停状态应使用继续操作"));
        }
        self.state.duration_ms = self.settings.duration_ms(self.state.phase);
        self.begin_session(now_ms, self.state.duration_ms, false);
        Ok(())
    }

    pub fn pause(&mut self, now_ms: i64) -> Result<(), TimerError> {
        if self.state.status == TimerStatus::Paused {
            return Ok(());
        }
        if self.state.status != TimerStatus::Running {
            return Err(TimerError::InvalidTransition("只有运行中的计时可以暂停"));
        }
        self.state.remaining_when_paused_ms = Some(self.remaining_ms(now_ms));
        self.state.end_at_ms = None;
        self.state.status = TimerStatus::Paused;
        Ok(())
    }

    pub fn resume(&mut self, now_ms: i64) -> Result<(), TimerError> {
        if self.state.status == TimerStatus::Running {
            return Ok(());
        }
        if self.state.status != TimerStatus::Paused {
            return Err(TimerError::InvalidTransition("只有暂停的计时可以继续"));
        }
        let remaining = self.state.remaining_when_paused_ms.unwrap_or_default();
        self.state.started_at_ms = Some(now_ms);
        self.state.end_at_ms = Some(now_ms.saturating_add(remaining as i64));
        self.state.remaining_when_paused_ms = None;
        self.state.status = TimerStatus::Running;
        Ok(())
    }

    pub fn reset(&mut self) {
        self.state.status = TimerStatus::Idle;
        self.state.duration_ms = self.settings.duration_ms(self.state.phase);
        self.clear_active_session();
    }

    pub fn skip(&mut self, now_ms: i64) {
        self.enter_next_phase(now_ms);
    }

    pub fn start_next_phase(&mut self, now_ms: i64) -> Result<(), TimerError> {
        if self.state.status != TimerStatus::Completed {
            return Err(TimerError::InvalidTransition(
                "只有已完成阶段可以开始下一阶段",
            ));
        }
        self.enter_next_phase(now_ms);
        if self.state.status == TimerStatus::Idle {
            self.start(now_ms)?;
        }
        Ok(())
    }

    pub fn extend_five_minutes(&mut self, now_ms: i64) -> Result<(), TimerError> {
        if self.state.status != TimerStatus::Completed {
            return Err(TimerError::InvalidTransition("只有已完成阶段可以延长"));
        }
        self.begin_session(now_ms, 5 * 60_000, true);
        Ok(())
    }

    /// Tick 只在首次处理当前 Session 时返回完成结果。
    pub fn tick(&mut self, now_ms: i64) -> Option<Completion> {
        if self.state.status != TimerStatus::Running || self.remaining_ms(now_ms) > 0 {
            return None;
        }
        let session_id = self.state.current_session_id.clone()?;
        if self.state.last_handled_session_id.as_deref() == Some(&session_id) {
            return None;
        }
        let completed_phase = self.state.phase;
        if completed_phase == TimerPhase::Focus && !self.state.is_extension {
            self.state.completed_focus_count += 1;
        }
        let next_phase = self.resolve_next_phase();
        self.state.status = TimerStatus::Completed;
        self.state.end_at_ms = None;
        self.state.remaining_when_paused_ms = Some(0);
        self.state.last_handled_session_id = Some(session_id.clone());

        let completion = Completion {
            session_id,
            phase: completed_phase,
            duration_ms: self.state.duration_ms,
            is_extension: self.state.is_extension,
            next_phase,
        };
        if self.settings.auto_start_next_phase {
            self.enter_next_phase(now_ms);
        }
        Some(completion)
    }

    pub fn snapshot(&self, now_ms: i64) -> TimerSnapshot {
        TimerSnapshot {
            phase: self.state.phase,
            status: self.state.status,
            duration_ms: self.state.duration_ms,
            remaining_ms: self.remaining_ms(now_ms),
            end_at_ms: self.state.end_at_ms,
            completed_focus_count: self.state.completed_focus_count,
            next_phase: self.resolve_next_phase(),
        }
    }

    fn begin_session(&mut self, now_ms: i64, duration_ms: u64, is_extension: bool) {
        let session_id = format!("{}-{}", now_ms, self.next_session_number);
        self.next_session_number += 1;
        self.state.status = TimerStatus::Running;
        self.state.duration_ms = duration_ms;
        self.state.started_at_ms = Some(now_ms);
        self.state.end_at_ms = Some(now_ms.saturating_add(duration_ms as i64));
        self.state.remaining_when_paused_ms = None;
        self.state.current_session_id = Some(session_id);
        self.state.is_extension = is_extension;
    }

    fn enter_next_phase(&mut self, now_ms: i64) {
        self.state.phase = self.resolve_next_phase();
        self.state.status = TimerStatus::Idle;
        self.state.duration_ms = self.settings.duration_ms(self.state.phase);
        self.clear_active_session();
        if self.settings.auto_start_next_phase {
            let duration = self.state.duration_ms;
            self.begin_session(now_ms, duration, false);
        }
    }

    fn clear_active_session(&mut self) {
        self.state.started_at_ms = None;
        self.state.end_at_ms = None;
        self.state.remaining_when_paused_ms = None;
        self.state.current_session_id = None;
        self.state.is_extension = false;
    }

    fn remaining_ms(&self, now_ms: i64) -> u64 {
        match self.state.status {
            TimerStatus::Running => self
                .state
                .end_at_ms
                .map(|end| end.saturating_sub(now_ms).max(0) as u64)
                .unwrap_or_default(),
            TimerStatus::Paused => self.state.remaining_when_paused_ms.unwrap_or_default(),
            TimerStatus::Idle => self.state.duration_ms,
            TimerStatus::Completed => 0,
        }
    }

    fn resolve_next_phase(&self) -> TimerPhase {
        if self.state.phase != TimerPhase::Focus {
            return TimerPhase::Focus;
        }
        if self.state.completed_focus_count > 0
            && self.state.completed_focus_count % self.settings.long_break_interval == 0
        {
            TimerPhase::LongBreak
        } else {
            TimerPhase::ShortBreak
        }
    }
}
