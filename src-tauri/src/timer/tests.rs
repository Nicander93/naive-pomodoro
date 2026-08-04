use super::*;

fn short_settings() -> TimerSettings {
    TimerSettings {
        focus_minutes: 1,
        short_break_minutes: 1,
        long_break_minutes: 2,
        long_break_interval: 2,
        auto_start_next_phase: false,
    }
}

#[test]
fn start_pause_resume_uses_absolute_end_time() {
    let mut timer = TimerStateMachine::new(short_settings()).unwrap();
    timer.start(1_000).unwrap();
    assert_eq!(timer.snapshot(11_000).remaining_ms, 50_000);
    timer.pause(11_000).unwrap();
    assert_eq!(timer.snapshot(50_000).remaining_ms, 50_000);
    let session_id = timer.state().current_session_id.clone();
    timer.resume(100_000).unwrap();
    assert_eq!(timer.state().end_at_ms, Some(150_000));
    assert_eq!(timer.state().current_session_id, session_id);
}

#[test]
fn repeated_actions_are_idempotent() {
    let mut timer = TimerStateMachine::new(short_settings()).unwrap();
    timer.start(0).unwrap();
    let session_id = timer.state().current_session_id.clone();
    timer.start(5_000).unwrap();
    assert_eq!(timer.state().current_session_id, session_id);
    timer.pause(10_000).unwrap();
    timer.pause(20_000).unwrap();
    assert_eq!(timer.snapshot(30_000).remaining_ms, 50_000);
    timer.resume(30_000).unwrap();
    timer.resume(40_000).unwrap();
    assert_eq!(timer.state().end_at_ms, Some(80_000));
}

#[test]
fn completion_is_handled_only_once() {
    let mut timer = TimerStateMachine::new(short_settings()).unwrap();
    timer.start(0).unwrap();
    let completion = timer.tick(60_000).expect("应完成一次");
    assert_eq!(completion.next_phase, TimerPhase::ShortBreak);
    assert_eq!(timer.state().completed_focus_count, 1);
    assert!(timer.tick(61_000).is_none());
}

#[test]
fn long_break_is_selected_after_interval() {
    let settings = short_settings();
    let mut state = TimerState::new(&settings);
    state.completed_focus_count = 1;
    let mut timer = TimerStateMachine::from_state(settings, state).unwrap();
    timer.start(0).unwrap();
    assert_eq!(
        timer.tick(60_000).unwrap().next_phase,
        TimerPhase::LongBreak
    );
}

#[test]
fn skip_and_reset_do_not_add_completions() {
    let mut timer = TimerStateMachine::new(short_settings()).unwrap();
    timer.skip(0);
    assert_eq!(timer.state().phase, TimerPhase::ShortBreak);
    timer.skip(0);
    assert_eq!(timer.state().phase, TimerPhase::Focus);
    timer.start(0).unwrap();
    timer.reset();
    assert_eq!(timer.state().completed_focus_count, 0);
    assert_eq!(timer.state().status, TimerStatus::Idle);
    assert!(timer.state().current_session_id.is_none());
}

#[test]
fn extension_is_new_session_without_pomodoro_count() {
    let mut timer = TimerStateMachine::new(short_settings()).unwrap();
    timer.start(0).unwrap();
    let first_id = timer.state().current_session_id.clone();
    timer.tick(60_000).unwrap();
    timer.extend_five_minutes(70_000).unwrap();
    assert_ne!(timer.state().current_session_id, first_id);
    assert!(timer.tick(370_000).unwrap().is_extension);
    assert_eq!(timer.state().completed_focus_count, 1);
}

#[test]
fn running_duration_change_only_affects_next_round() {
    let mut timer = TimerStateMachine::new(short_settings()).unwrap();
    timer.start(0).unwrap();
    let mut changed = short_settings();
    changed.focus_minutes = 2;
    timer.update_settings(changed).unwrap();
    assert_eq!(timer.state().duration_ms, 60_000);
    timer.reset();
    assert_eq!(timer.state().duration_ms, 120_000);
}

#[test]
fn settings_ranges_are_validated() {
    let mut settings = TimerSettings::default();
    settings.focus_minutes = 0;
    assert!(settings.validate().is_err());
    settings.focus_minutes = 25;
    settings.long_break_interval = 13;
    assert!(settings.validate().is_err());
}

#[test]
fn at_least_one_reminder_must_stay_enabled() {
    let mut settings = AppSettings::default();
    settings.reminder_window_enabled = false;
    settings.native_notification_enabled = false;
    settings.sound_enabled = false;
    assert_eq!(settings.validate(), Err("至少需要启用一种提醒方式"));
}

struct FakeClock(std::sync::atomic::AtomicI64);
impl FakeClock {
    fn new(now: i64) -> Self {
        Self(std::sync::atomic::AtomicI64::new(now))
    }
    fn advance(&self, millis: i64) {
        self.0
            .fetch_add(millis, std::sync::atomic::Ordering::SeqCst);
    }
}
impl Clock for FakeClock {
    fn now_ms(&self) -> i64 {
        self.0.load(std::sync::atomic::Ordering::SeqCst)
    }
}

#[test]
fn fake_clock_completes_without_real_waiting() {
    let clock = FakeClock::new(10_000);
    let mut timer = TimerStateMachine::new(short_settings()).unwrap();
    timer.start(clock.now_ms()).unwrap();
    clock.advance(60_000);
    assert!(timer.tick(clock.now_ms()).is_some());
}

#[test]
fn expired_running_state_completes_once_after_restore() {
    let settings = short_settings();
    let mut original = TimerStateMachine::new(settings.clone()).unwrap();
    original.start(1_000).unwrap();
    let saved = original.state().clone();
    let mut restored = TimerStateMachine::from_state(settings, saved).unwrap();
    assert!(restored.tick(61_000).is_some());
    assert!(restored.tick(62_000).is_none());
}

#[test]
fn paused_state_keeps_its_remaining_time_after_restore() {
    let settings = short_settings();
    let mut original = TimerStateMachine::new(settings.clone()).unwrap();
    original.start(0).unwrap();
    original.pause(15_000).unwrap();
    let restored = TimerStateMachine::from_state(settings, original.state().clone()).unwrap();
    assert_eq!(restored.snapshot(999_000).remaining_ms, 45_000);
}
