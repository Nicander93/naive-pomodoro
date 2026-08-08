mod app_state;
mod commands;
mod events;
mod storage;
mod timer;

use app_state::AppState;
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex, RwLock,
    },
    time::Duration,
};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::include_image;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri_plugin_autostart::ManagerExt;
use timer::TimerService;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use timer::TimerStatus;

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn show_main(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn setup_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    let status = MenuItem::with_id(app, "status", "🍅 准备开始", false, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", "打开番茄钟", true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle_pause", "开始", true, None::<&str>)?;
    let reset = MenuItem::with_id(app, "reset", "重置", false, None::<&str>)?;
    let skip = MenuItem::with_id(app, "skip", "跳过当前阶段", false, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "设置", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[
            &status, &separator, &open, &toggle, &reset, &skip, &separator, &settings, &quit,
        ],
    )?;
    TrayIconBuilder::with_id("main-tray")
        .icon(include_image!("icons/tray.png"))
        .tooltip("番茄钟 · 准备开始")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| {
            let state = app.state::<AppState>();
            let action = match event.id().as_ref() {
                "open" => {
                    show_main(app);
                    return;
                }
                "settings" => {
                    show_main(app);
                    let _ = app.emit(events::SHOW_SETTINGS, ());
                    return;
                }
                "quit" => {
                    state.is_quitting.store(true, Ordering::SeqCst);
                    app.exit(0);
                    return;
                }
                "reset" => state.mutate(|t, _| {
                    t.reset();
                    Ok(None)
                }),
                "skip" => state.mutate(|t, now| {
                    t.skip(now);
                    Ok(None)
                }),
                "toggle_pause" => state.mutate(|t, now| match t.state().status {
                    TimerStatus::Idle => t.start(now).map(|_| None).map_err(|e| format!("{e:?}")),
                    TimerStatus::Completed => t
                        .start_next_phase(now)
                        .map(|_| None)
                        .map_err(|e| format!("{e:?}")),
                    TimerStatus::Running => {
                        t.pause(now).map(|_| None).map_err(|e| format!("{e:?}"))
                    }
                    TimerStatus::Paused => {
                        t.resume(now).map(|_| None).map_err(|e| format!("{e:?}"))
                    }
                }),
                _ => return,
            };
            if let Ok((snapshot, _)) = action {
                let _ = app.emit(events::TIMER_STATE_CHANGED, snapshot);
            }
        })
        .build(app)?;
    let state = app.state::<AppState>();
    *state.tray_status.write().unwrap() = Some(status);
    *state.tray_toggle.write().unwrap() = Some(toggle);
    *state.tray_reset.write().unwrap() = Some(reset);
    *state.tray_skip.write().unwrap() = Some(skip);
    Ok(())
}

/// 启动桌面应用。
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_notification::init());
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show_main(app)
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ));
    builder
        .setup(|app| {
            let repositories = storage::Repositories::new(app.path().app_data_dir()?);
            let settings = repositories.load_settings();
            let timer = match repositories.load_state() {
                Some(saved) => TimerService::from_state(settings.timer_settings(), saved),
                None => TimerService::new(settings.timer_settings()),
            }
            .map_err(std::io::Error::other)?;
            app.manage(AppState {
                timer: Mutex::new(timer),
                settings: RwLock::new(settings.clone()),
                repositories,
                is_quitting: AtomicBool::new(false),
                #[cfg(not(any(target_os = "android", target_os = "ios")))]
                tray_status: RwLock::new(None),
                #[cfg(not(any(target_os = "android", target_os = "ios")))]
                tray_toggle: RwLock::new(None),
                #[cfg(not(any(target_os = "android", target_os = "ios")))]
                tray_reset: RwLock::new(None),
                #[cfg(not(any(target_os = "android", target_os = "ios")))]
                tray_skip: RwLock::new(None),
            });
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            {
                setup_tray(app.handle())?;
                let autostart = app.autolaunch();
                let _ = if settings.launch_at_login {
                    autostart.enable()
                } else {
                    autostart.disable()
                };
                if std::env::args().any(|arg| arg == "--autostart")
                    && !settings.show_window_on_launch
                {
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.hide();
                    }
                }
            }
            let handle = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_secs(1));
                let state = handle.state::<AppState>();
                if state.is_quitting.load(Ordering::SeqCst) {
                    break;
                }
                commands::tick(&handle, &state);
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            {
                if window.label() == "main" {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        let state = window.state::<AppState>();
                        let close_to_tray = state
                            .settings
                            .read()
                            .map(|s| s.close_to_tray)
                            .unwrap_or(true);
                        if close_to_tray && !state.is_quitting.load(Ordering::SeqCst) {
                            api.prevent_close();
                            let _ = window.hide();
                        } else {
                            state.is_quitting.store(true, Ordering::SeqCst);
                            window.app_handle().exit(0);
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::timer_get_state,
            commands::timer_start,
            commands::timer_pause,
            commands::timer_resume,
            commands::timer_reset,
            commands::timer_skip,
            commands::timer_snooze,
            commands::timer_start_next_phase,
            commands::settings_get,
            commands::settings_update,
            commands::statistics_get_today,
            commands::sound_preview,
            commands::window_show_main,
            commands::window_close_reminder,
            commands::window_open_settings,
            commands::app_quit,
        ])
        .run(tauri::generate_context!())
        .expect("启动番茄钟失败");
}
