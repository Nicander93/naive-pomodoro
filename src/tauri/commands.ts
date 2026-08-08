import { invoke } from '@tauri-apps/api/core'
import { getVersion } from '@tauri-apps/api/app'
import type { AppSettings, DailyStatistics, TimerSnapshot, UpdateInfo } from './contracts'

const isNewerVersion = (latest: string, current: string) => {
  const latestParts = latest.split('-', 1)[0].split('.').map(Number)
  const currentParts = current.split('-', 1)[0].split('.').map(Number)
  const length = Math.max(latestParts.length, currentParts.length)
  for (let i = 0; i < length; i += 1) {
    const difference = (latestParts[i] || 0) - (currentParts[i] || 0)
    if (difference !== 0) return difference > 0
  }
  return false
}

const checkUpdate = async (): Promise<UpdateInfo> => {
  const [currentVersion, response] = await Promise.all([
    getVersion(),
    fetch('https://api.github.com/repos/Nicander93/naive-pomodoro/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    }),
  ])
  if (!response.ok) throw new Error(`更新服务器返回错误：HTTP ${response.status}`)
  const release = await response.json() as { tag_name?: string; html_url?: string }
  if (!release.tag_name || !release.html_url) throw new Error('更新服务器返回了无效数据')
  const latestVersion = release.tag_name.replace(/^[vV]/, '')
  return {
    currentVersion,
    latestVersion,
    updateAvailable: isNewerVersion(latestVersion, currentVersion),
    releaseUrl: release.html_url,
  }
}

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
export const appCommands = {
  quit: () => invoke<void>('app_quit'),
  checkUpdate,
}
