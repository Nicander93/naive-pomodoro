import { invoke } from '@tauri-apps/api/core'
import type { AppSettings, DailyStatistics, TimerSnapshot } from './contracts'

export const timerCommands = {
  getState: () => invoke<TimerSnapshot>('timer_get_state'),
  start: () => invoke<TimerSnapshot>('timer_start'), pause: () => invoke<TimerSnapshot>('timer_pause'),
  resume: () => invoke<TimerSnapshot>('timer_resume'), reset: () => invoke<TimerSnapshot>('timer_reset'),
  skip: () => invoke<TimerSnapshot>('timer_skip'), snooze: () => invoke<TimerSnapshot>('timer_snooze'),
  startNextPhase: () => invoke<TimerSnapshot>('timer_start_next_phase'),
}
export const settingsCommands = { get: () => invoke<AppSettings>('settings_get'), update: (settings: AppSettings) => invoke<AppSettings>('settings_update', { settings }) }
export const soundCommands = { preview: (soundId: string) => invoke<void>('sound_preview', { soundId }) }
export const statisticsCommands = { getToday: () => invoke<DailyStatistics>('statistics_get_today') }
export const windowCommands = { closeReminder: () => invoke<void>('window_close_reminder'), openSettings: () => invoke<void>('window_open_settings') }
export const appCommands = { quit: () => invoke<void>('app_quit') }
