import { useEffect, useState } from 'react'
import { settingsCommands, timerCommands, windowCommands } from '../tauri/commands'
import { appEvents } from '../tauri/events'
import type { AppSettings, TimerPhase } from '../tauri/contracts'
import { ClockMark, CoffeeMark, GearMark, TomatoMark } from '../shared/components/Marks'

function nextPhaseMinutes(settings: AppSettings | undefined, nextPhase: TimerPhase) {
  if (!settings) {
    return nextPhase === 'focus' ? 25 : nextPhase === 'longBreak' ? 15 : 5
  }
  if (nextPhase === 'focus') return settings.focusMinutes
  if (nextPhase === 'longBreak') return settings.longBreakMinutes
  return settings.shortBreakMinutes
}

export function ReminderApp() {
  const [phase, setPhase] = useState<TimerPhase>('focus')
  const [nextPhase, setNextPhase] = useState<TimerPhase>('shortBreak')
  const [error, setError] = useState('')
  const [settings, setSettings] = useState<AppSettings>()
  const [suppress, setSuppress] = useState(false)
  const focus = phase === 'focus'
  const minutes = nextPhaseMinutes(settings, nextPhase)
  useEffect(() => {
    let off: (() => void) | undefined
    appEvents.onTimerCompleted(e => { setPhase(e.phase); setNextPhase(e.nextPhase) }).then(fn => off = fn).catch(e => setError(String(e)))
    timerCommands.getState().then(s => { setPhase(s.phase); setNextPhase(s.nextPhase) }).catch(e => setError(String(e)))
    settingsCommands.get().then(s => { setSettings(s); setSuppress(!s.reminderWindowEnabled) }).catch(() => {})
    return () => off?.()
  }, [])
  const act = async (fn: () => Promise<unknown>) => {
    setError('')
    try {
      await fn()
      await windowCommands.closeReminder()
    } catch (e) {
      setError(typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e))
    }
  }
  const toggleSuppress = async (next: boolean) => {
    setSuppress(next)
    if (!settings) return
    try {
      const updated = await settingsCommands.update({ ...settings, reminderWindowEnabled: !next })
      setSettings(updated)
    } catch (e) {
      setError(typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e))
    }
  }
  const openSettings = async () => {
    try {
      await windowCommands.openSettings()
      await windowCommands.closeReminder()
    } catch (e) {
      setError(typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e))
    }
  }
  return (
    <main className="reminder-page">
      <button className="reminder-close" onClick={() => windowCommands.closeReminder()} aria-label="关闭提醒">×</button>
      <div className="reminder-inner">
        <div className="reminder-art">{focus ? <TomatoMark /> : <CoffeeMark />}</div>
        <h1>{focus ? '专注时间结束！' : '休息结束！'}</h1>
        <p>{focus ? '做得很好，休息一下吧 ❤️' : '活动一下，再继续专注'}</p>
        <div className="reminder-actions">
          <button className="primary-button" onClick={() => act(timerCommands.startNextPhase)}>
            <span className="button-mark" aria-hidden>{focus ? <CoffeeMark /> : <TomatoMark />}</span>
            {focus ? '开始休息' : '开始专注'}（{minutes} 分钟）
          </button>
          <button className="outline-button" onClick={() => act(timerCommands.snooze)}>
            <ClockMark className="inline-mark" /> {focus ? '再专注 5 分钟' : '再休息 5 分钟'}
          </button>
          <button className="outline-button" onClick={() => windowCommands.closeReminder()}>关闭</button>
        </div>
        <label className="reminder-suppress">
          <input type="checkbox" checked={suppress} onChange={e => toggleSuppress(e.target.checked)} />
          不再自动弹出
        </label>
        <button type="button" className="reminder-settings-link" onClick={openSettings}>
          <GearMark className="inline-mark" /> 提醒设置
        </button>
        {error && <p className="error-message">{error}</p>}
      </div>
    </main>
  )
}
