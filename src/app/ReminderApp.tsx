import { useEffect, useState } from 'react'
import { timerCommands, windowCommands } from '../tauri/commands'
import { appEvents } from '../tauri/events'
import type { TimerPhase } from '../tauri/contracts'
import { ClockMark, CoffeeMark, TomatoMark } from '../shared/components/Marks'

export function ReminderApp() {
  const [phase, setPhase] = useState<TimerPhase>('focus')
  const [error, setError] = useState('')
  const focus = phase === 'focus'
  useEffect(() => {
    let off: (() => void) | undefined
    appEvents.onTimerCompleted(e => setPhase(e.phase)).then(fn => off = fn).catch(e => setError(String(e)))
    timerCommands.getState().then(s => setPhase(s.phase)).catch(e => setError(String(e)))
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
  return (
    <main className="reminder-page">
      <button className="reminder-close" onClick={() => windowCommands.closeReminder()} aria-label="关闭提醒">×</button>
      <div className="reminder-art">{focus ? <TomatoMark /> : <CoffeeMark />}</div>
      <h1>{focus ? '专注时间结束！' : '休息结束！'}</h1>
      <p>{focus ? '做得很好，休息一下吧' : '活动一下，再继续专注'}</p>
      <div className="reminder-actions">
        <button className="primary-button" onClick={() => act(timerCommands.startNextPhase)}>
          <span className="button-mark" aria-hidden>{focus ? <CoffeeMark /> : <TomatoMark />}</span>
          {focus ? '开始休息' : '开始专注'}
          <small aria-hidden>（5 分钟）</small>
        </button>
        <button className="outline-button" onClick={() => act(timerCommands.snooze)}>
          <ClockMark className="inline-mark" /> 再等 5 分钟
        </button>
        <button className="outline-button" onClick={() => windowCommands.closeReminder()}>关闭</button>
      </div>
      {error && <p className="error-message">{error}</p>}
    </main>
  )
}
