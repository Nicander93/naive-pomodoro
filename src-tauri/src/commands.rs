use crate::{
    app_state::AppState,
    storage::DailyStatistics,
    timer::{AppSettings, Clock, Completion, TimerSnapshot},
};
use serde::Serialize;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Manager, State};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::{WebviewUrl, WebviewWindowBuilder};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;
#[cfg(any(target_os = "android", target_os = "ios"))]
use tauri_plugin_notification::Schedule;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppErrorPayload {
    pub code: String,
    pub message: String,
}

type Result<T> = std::result::Result<T, AppErrorPayload>;

fn error(code: &str, message: impl Into<String>) -> AppErrorPayload {
    AppErrorPayload {
        code: code.into(),
        message: message.into(),
    }
}
fn transition(error: crate::timer::TimerError) -> String {
    match error {
        crate::timer::TimerError::InvalidTransition(message) => message.to_owned(),
    }
}

fn finish(
    app: &AppHandle,
    state: &AppState,
    result: std::result::Result<(TimerSnapshot, Option<Completion>), String>,
) -> Result<TimerSnapshot> {
    let (snapshot, completion) = result.map_err(|e| error("timer_error", e))?;
    let _ = app.emit(crate::events::TIMER_STATE_CHANGED, &snapshot);
    sync_mobile_notification(app, state, &snapshot);
    if let Some(done) = completion {
        let _ = app.emit(crate::events::TIMER_COMPLETED, &done);
        remind(app, state, &done);
    }
    Ok(snapshot)
}

fn remind(app: &AppHandle, state: &AppState, done: &Completion) {
    let settings = state.settings.read().unwrap().clone();
    let (title, body) = if done.phase == crate::timer::TimerPhase::Focus {
        ("专注完成", "休息一下吧")
    } else {
        ("休息结束", "可以继续专注了")
    };
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    if settings.native_notification_enabled {
        let _ = app.notification().builder().title(title).body(body).show();
    }
    if settings.sound_enabled {
        play_system_sound(
            &settings.sound_id,
            settings.sound_volume,
            settings.sound_repeat_count,
        );
    }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    if settings.reminder_window_enabled {
        let window = app.get_webview_window("reminder").or_else(|| {
            WebviewWindowBuilder::new(app, "reminder", WebviewUrl::App("index.html".into()))
                .title(title)
                .inner_size(440.0, 460.0)
                .min_inner_size(380.0, 380.0)
                .resizable(true)
                .decorations(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .center()
                .visible(false)
                .build()
                .ok()
        });
        if let Some(window) = window {
            // 窗口已存在（上一轮未关闭）时，强制重设尺寸，避免旧窗口尺寸残留
            let _ = window.set_size(tauri::LogicalSize::new(440.0, 460.0));
            let _ = window.set_min_size(Some(tauri::LogicalSize::new(380.0, 380.0)));
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

#[cfg(windows)]
fn play_system_sound(sound_id: &str, volume: u8, repeat: u8) {
    let sound_id = sound_id.to_owned();
    std::thread::spawn(move || {
        const SND_SYNC: u32 = 0;
        const SND_MEMORY: u32 = 0x4;
        const SND_NODEFAULT: u32 = 0x2;
        #[link(name = "winmm")]
        extern "system" {
            fn PlaySoundW(sound: *const u16, module: *mut std::ffi::c_void, flags: u32) -> i32;
        }
        let wav = synthesize_wav(&sound_id, volume);
        for _ in 0..repeat {
            unsafe {
                PlaySoundW(
                    wav.as_ptr().cast(),
                    std::ptr::null_mut(),
                    SND_MEMORY | SND_SYNC | SND_NODEFAULT,
                );
            }
        }
    });
}
#[cfg(not(windows))]
fn play_system_sound(_: &str, _: u8, _: u8) {}

#[cfg(windows)]
fn synthesize_wav(sound_id: &str, volume: u8) -> Vec<u8> {
    let sample_rate = 22_050u32;
    let duration_ms = match sound_id {
        "wood-tap" => 280,
        "simple-chime" => 900,
        _ => 700,
    };
    let count = sample_rate as usize * duration_ms / 1000;
    let gain = f32::from(volume.min(100)) / 100.0;
    let mut samples = Vec::with_capacity(count);
    for index in 0..count {
        let t = index as f32 / sample_rate as f32;
        let fade = (1.0 - index as f32 / count as f32).powf(if sound_id == "wood-tap" {
            8.0
        } else {
            2.2
        });
        let wave = match sound_id {
            "wood-tap" => {
                (t * 190.0 * std::f32::consts::TAU).sin()
                    + 0.35 * (t * 510.0 * std::f32::consts::TAU).sin()
            }
            "simple-chime" => {
                (t * 659.25 * std::f32::consts::TAU).sin()
                    + 0.45 * (t * 987.77 * std::f32::consts::TAU).sin()
            }
            _ => {
                (t * 523.25 * std::f32::consts::TAU).sin()
                    + 0.35 * (t * 783.99 * std::f32::consts::TAU).sin()
            }
        };
        samples.push((wave * fade * gain * 12_000.0).clamp(-32_767.0, 32_767.0) as i16);
    }
    let data_len = (samples.len() * 2) as u32;
    let mut wav = Vec::with_capacity(44 + data_len as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_len).to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&sample_rate.to_le_bytes());
    wav.extend_from_slice(&(sample_rate * 2).to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_len.to_le_bytes());
    for sample in samples {
        wav.extend_from_slice(&sample.to_le_bytes());
    }
    wav
}

#[tauri::command]
pub fn timer_get_state(state: State<AppState>) -> TimerSnapshot {
    state.snapshot()
}
#[tauri::command]
pub fn timer_start(app: AppHandle, state: State<AppState>) -> Result<TimerSnapshot> {
    finish(
        &app,
        &state,
        state.mutate(|t, now| t.start(now).map(|_| None).map_err(transition)),
    )
}
#[tauri::command]
pub fn timer_pause(app: AppHandle, state: State<AppState>) -> Result<TimerSnapshot> {
    finish(
        &app,
        &state,
        state.mutate(|t, now| t.pause(now).map(|_| None).map_err(transition)),
    )
}
#[tauri::command]
pub fn timer_resume(app: AppHandle, state: State<AppState>) -> Result<TimerSnapshot> {
    finish(
        &app,
        &state,
        state.mutate(|t, now| t.resume(now).map(|_| None).map_err(transition)),
    )
}
#[tauri::command]
pub fn timer_reset(app: AppHandle, state: State<AppState>) -> Result<TimerSnapshot> {
    finish(
        &app,
        &state,
        state.mutate(|t, _| {
            t.reset();
            Ok(None)
        }),
    )
}
#[tauri::command]
pub fn timer_skip(app: AppHandle, state: State<AppState>) -> Result<TimerSnapshot> {
    finish(
        &app,
        &state,
        state.mutate(|t, now| {
            t.skip(now);
            Ok(None)
        }),
    )
}
#[tauri::command]
pub fn timer_snooze(app: AppHandle, state: State<AppState>) -> Result<TimerSnapshot> {
    finish(
        &app,
        &state,
        state.mutate(|t, now| t.snooze(now).map(|_| None).map_err(transition)),
    )
}
#[tauri::command]
pub fn timer_start_next_phase(app: AppHandle, state: State<AppState>) -> Result<TimerSnapshot> {
    finish(
        &app,
        &state,
        state.mutate(|t, now| t.start_next_phase(now).map(|_| None).map_err(transition)),
    )
}
#[tauri::command]
pub fn settings_get(state: State<AppState>) -> AppSettings {
    state.settings.read().unwrap().clone()
}
#[tauri::command]
pub fn settings_update(
    app: AppHandle,
    state: State<AppState>,
    settings: AppSettings,
) -> Result<AppSettings> {
    settings
        .validate()
        .map_err(|e| error("invalid_settings", e))?;
    // The autostart plugin resolves the installed executable. Calling it for every
    // unrelated setting update breaks development/portable builds with os error 2.
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let launch_at_login_changed = state
            .settings
            .read()
            .map(|current| current.launch_at_login != settings.launch_at_login)
            .unwrap_or(false);
        if launch_at_login_changed {
            let autostart_result = if settings.launch_at_login {
                app.autolaunch().enable()
            } else {
                app.autolaunch().disable()
            };
            autostart_result.map_err(|e| error("autostart_error", e.to_string()))?;
        }
    }
    state
        .timer
        .lock()
        .unwrap()
        .update_settings(settings.timer_settings())
        .map_err(|e| error("invalid_settings", e))?;
    state
        .repositories
        .save_settings(&settings)
        .map_err(|e| error("storage_error", e))?;
    *state.settings.write().unwrap() = settings.clone();
    let snapshot = state.snapshot();
    sync_mobile_notification(&app, &state, &snapshot);
    let _ = app.emit(crate::events::SETTINGS_CHANGED, &settings);
    Ok(settings)
}
#[tauri::command]
pub fn statistics_get_today(state: State<AppState>) -> DailyStatistics {
    state.repositories.load_today()
}
#[tauri::command]
pub fn sound_preview(sound_id: String) -> Result<()> {
    if !["soft-bell", "wood-tap", "simple-chime"].contains(&sound_id.as_str()) {
        return Err(error("invalid_sound", "未知的提示音类型"));
    }
    play_system_sound(&sound_id, 60, 1);
    Ok(())
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn sync_mobile_notification(app: &AppHandle, state: &AppState, snapshot: &TimerSnapshot) {
    let notification = app.notification();
    let _ = notification.cancel_all();
    let settings = state.settings.read().unwrap().clone();
    if !settings.native_notification_enabled {
        return;
    }
    if snapshot.status != crate::timer::TimerStatus::Running {
        return;
    }
    let Some(end_at_ms) = snapshot.end_at_ms else {
        return;
    };
    let Ok(date) = time::OffsetDateTime::from_unix_timestamp(end_at_ms / 1000) else {
        return;
    };
    let (title, body) = if snapshot.phase == crate::timer::TimerPhase::Focus {
        ("专注完成", "休息一下吧")
    } else {
        ("休息结束", "可以继续专注了")
    };
    let mut builder = notification
        .builder()
        .id(10_001)
        .title(title)
        .body(body)
        .schedule(Schedule::At {
            date,
            repeating: false,
            allow_while_idle: true,
        });
    if settings.sound_enabled {
        builder = builder.sound("default");
    }
    let _ = builder.show();
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn sync_mobile_notification(_: &AppHandle, _: &AppState, _: &TimerSnapshot) {}

#[tauri::command]
pub fn window_show_main(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}
#[tauri::command]
pub fn window_close_reminder(app: AppHandle) {
    if let Some(w) = app.get_webview_window("reminder") {
        let _ = w.hide();
    }
}
#[tauri::command]
pub fn window_open_settings(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    let _ = app.emit(crate::events::SHOW_SETTINGS, ());
}
#[tauri::command]
pub fn app_quit(app: AppHandle, state: State<AppState>) {
    state.is_quitting.store(true, Ordering::SeqCst);
    if let Ok(timer) = state.timer.lock() {
        let _ = state.repositories.save_state(timer.state());
    }
    app.exit(0);
}

pub fn tick(app: &AppHandle, state: &AppState) {
    let now = crate::timer::SystemClock.now_ms();
    let (snapshot, completion) = {
        let mut timer = match state.timer.lock() {
            Ok(value) => value,
            Err(_) => return,
        };
        let completion = timer.tick(now);
        let snapshot = timer.snapshot(now);
        if completion.is_some() {
            let _ = state.repositories.save_state(timer.state());
        }
        (snapshot, completion)
    };
    let _ = app.emit(crate::events::TIMER_STATE_CHANGED, &snapshot);
    if completion.is_some() {
        sync_mobile_notification(app, state, &snapshot);
    }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    if let Some(tray) = app.tray_by_id("main-tray") {
        let phase = match snapshot.phase {
            crate::timer::TimerPhase::Focus => "专注中",
            crate::timer::TimerPhase::ShortBreak => "短休息",
            crate::timer::TimerPhase::LongBreak => "长休息",
        };
        let seconds = (snapshot.remaining_ms + 999) / 1000;
        let _ = tray.set_tooltip(Some(format!(
            "番茄钟 · {phase} · {:02}:{:02}",
            seconds / 60,
            seconds % 60
        )));
        if let Ok(item) = state.tray_status.read() {
            if let Some(item) = item.as_ref() {
                let _ = item.set_text(format!(
                    "🍅 {phase} · {:02}:{:02}",
                    seconds / 60,
                    seconds % 60
                ));
            }
        }
        if let Ok(item) = state.tray_toggle.read() {
            if let Some(item) = item.as_ref() {
                let text = match snapshot.status {
                    crate::timer::TimerStatus::Running => "暂停",
                    crate::timer::TimerStatus::Paused => "继续",
                    crate::timer::TimerStatus::Completed => "开始下一阶段",
                    crate::timer::TimerStatus::Idle => "开始",
                };
                let _ = item.set_text(text);
            }
        }
        let controls_enabled = snapshot.status != crate::timer::TimerStatus::Idle;
        if let Ok(item) = state.tray_reset.read() {
            if let Some(item) = item.as_ref() {
                let _ = item.set_enabled(controls_enabled);
            }
        }
        if let Ok(item) = state.tray_skip.read() {
            if let Some(item) = item.as_ref() {
                let _ = item.set_enabled(controls_enabled);
            }
        }
    }
    if let Some(done) = completion {
        if done.phase == crate::timer::TimerPhase::Focus && !done.is_extension {
            let _ = state
                .repositories
                .record_focus(&done.session_id, done.duration_ms);
        }
        let _ = app.emit(crate::events::TIMER_COMPLETED, &done);
        remind(app, state, &done);
    }
}
