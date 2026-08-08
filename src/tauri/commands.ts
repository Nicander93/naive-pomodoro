import { invoke } from '@tauri-apps/api/core'
import { getVersion } from '@tauri-apps/api/app'
import type { AppSettings, DailyStatistics, TimerSnapshot, UpdateInfo } from './contracts'
import { isIos } from '../shared/platform'

type SoundId = 'soft-bell' | 'wood-tap' | 'simple-chime'

let mobileAudioContext: AudioContext | undefined

const playMobileSound = async (soundId: string, volume = 60, repeat = 1) => {
  const AudioContextClass = window.AudioContext
    || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextClass) throw new Error('当前设备不支持音频播放')
  mobileAudioContext ??= new AudioContextClass()
  const context = mobileAudioContext
  if (context.state === 'suspended') await context.resume()

  const sound = soundId as SoundId
  const duration = sound === 'wood-tap' ? 0.28 : sound === 'simple-chime' ? 0.9 : 0.7
  const frequencies = sound === 'wood-tap' ? [190, 510]
    : sound === 'simple-chime' ? [659.25, 987.77]
      : [523.25, 783.99]
  const level = Math.max(0.0001, Math.min(1, volume / 100) * 0.22)

  for (let index = 0; index < Math.max(1, repeat); index += 1) {
    const startsAt = context.currentTime + index * (duration + 0.12)
    frequencies.forEach((frequency, harmonic) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = sound === 'wood-tap' ? 'triangle' : 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(level / (harmonic + 1), startsAt)
      gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + duration)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(startsAt)
      oscillator.stop(startsAt + duration)
    })
  }
}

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
export const soundCommands = {
  preview: (soundId: string) => isIos()
    ? playMobileSound(soundId)
    : invoke<void>('sound_preview', { soundId }),
  playMobile: playMobileSound,
}
export const statisticsCommands = { getToday: () => invoke<DailyStatistics>('statistics_get_today') }
export const windowCommands = { closeReminder: () => invoke<void>('window_close_reminder'), openSettings: () => invoke<void>('window_open_settings') }
export const notificationCommands = {
  ensurePermission: async () => {
    const granted = await invoke<boolean>('plugin:notification|is_permission_granted')
    if (granted) return true
    const permission = await invoke<string>('plugin:notification|request_permission')
    return permission === 'granted'
  },
}
export const appCommands = {
  quit: () => invoke<void>('app_quit'),
  checkUpdate,
}
