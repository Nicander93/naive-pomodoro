use super::{
    Completion, TimerError, TimerSettings, TimerSnapshot, TimerState, TimerStateMachine,
    TimerStatus,
};

/// 应用层唯一的计时服务；窗口和 Command 不直接持有领域状态。
pub struct TimerService {
    machine: TimerStateMachine,
}

impl TimerService {
    pub fn new(settings: TimerSettings) -> Result<Self, &'static str> {
        Ok(Self {
            machine: TimerStateMachine::new(settings)?,
        })
    }
    pub fn from_state(settings: TimerSettings, state: TimerState) -> Result<Self, &'static str> {
        Ok(Self {
            machine: TimerStateMachine::from_state(settings, state)?,
        })
    }
    pub fn state(&self) -> &TimerState {
        self.machine.state()
    }
    pub fn status(&self) -> TimerStatus {
        self.machine.state().status
    }
    pub fn snapshot(&self, now_ms: i64) -> TimerSnapshot {
        self.machine.snapshot(now_ms)
    }
    pub fn start(&mut self, now_ms: i64) -> Result<(), TimerError> {
        self.machine.start(now_ms)
    }
    pub fn pause(&mut self, now_ms: i64) -> Result<(), TimerError> {
        self.machine.pause(now_ms)
    }
    pub fn resume(&mut self, now_ms: i64) -> Result<(), TimerError> {
        self.machine.resume(now_ms)
    }
    pub fn reset(&mut self) {
        self.machine.reset()
    }
    pub fn skip(&mut self, now_ms: i64) {
        self.machine.skip(now_ms)
    }
    pub fn snooze(&mut self, now_ms: i64) -> Result<(), TimerError> {
        self.machine.extend_five_minutes(now_ms)
    }
    pub fn start_next_phase(&mut self, now_ms: i64) -> Result<(), TimerError> {
        self.machine.start_next_phase(now_ms)
    }
    pub fn tick(&mut self, now_ms: i64) -> Option<Completion> {
        self.machine.tick(now_ms)
    }
    pub fn update_settings(&mut self, settings: TimerSettings) -> Result<(), &'static str> {
        self.machine.update_settings(settings)
    }
}
