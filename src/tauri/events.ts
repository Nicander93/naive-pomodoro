import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import type { AppSettings, TimerCompletedEvent, TimerSnapshot } from './contracts'
export const appEvents = {
  onTimerState: (handler: (value: TimerSnapshot) => void): Promise<UnlistenFn> => listen<TimerSnapshot>('timer://state-changed', e => handler(e.payload)),
  onTimerCompleted: (handler: (value: TimerCompletedEvent) => void): Promise<UnlistenFn> => listen<TimerCompletedEvent>('timer://completed', e => handler(e.payload)),
  onSettingsChanged: (handler: (value: AppSettings) => void): Promise<UnlistenFn> => listen<AppSettings>('settings://changed', e => handler(e.payload)),
  onShowSettings: (handler: () => void): Promise<UnlistenFn> => listen('app://show-settings', handler),
}
