export type TimerPhase = 'focus' | 'shortBreak' | 'longBreak'
export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed'
export interface TimerSnapshot { phase: TimerPhase; status: TimerStatus; durationMs: number; remainingMs: number; endAtMs: number | null; completedFocusCount: number; nextPhase: TimerPhase }
export interface AppSettings {
  focusMinutes: number; shortBreakMinutes: number; longBreakMinutes: number; longBreakInterval: number
  autoStartNextPhase: boolean; reminderWindowEnabled: boolean; nativeNotificationEnabled: boolean
  soundEnabled: boolean; soundId: string; soundVolume: number; soundRepeatCount: number
  launchAtLogin: boolean; closeToTray: boolean; showWindowOnLaunch: boolean
  themeColor: string
}

export interface UpdateInfo {
  currentVersion: string
  latestVersion: string
  updateAvailable: boolean
  releaseUrl: string
}
export interface DailyStatistics { date: string; completedFocusCount: number; focusedMinutes: number; completedSessionIds: string[] }
export interface TimerCompletedEvent { sessionId: string; phase: TimerPhase; nextPhase: TimerPhase }
export const defaultSnapshot: TimerSnapshot = { phase: 'focus', status: 'idle', durationMs: 1_500_000, remainingMs: 1_500_000, endAtMs: null, completedFocusCount: 0, nextPhase: 'shortBreak' }
