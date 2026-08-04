import { useEffect, useState } from 'react'
import { timerCommands, windowCommands } from '../tauri/commands'
import { appEvents } from '../tauri/events'
import type { TimerPhase } from '../tauri/contracts'
export function ReminderApp() {
  const [phase, setPhase] = useState<TimerPhase>('focus'); const [error, setError] = useState(''); const focus = phase === 'focus'
  useEffect(() => { let off: (() => void) | undefined; appEvents.onTimerCompleted(e => setPhase(e.phase)).then(fn => off = fn).catch(e => setError(String(e))); timerCommands.getState().then(s => setPhase(s.phase)).catch(e => setError(String(e))); return () => off?.() }, [])
  const act = async (fn: () => Promise<unknown>) => { setError(''); try { await fn(); await windowCommands.closeReminder() } catch (e) { setError(typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)) } }
  return <main className="reminder-page"><div className="reminder-mark">✓</div><h1>{focus ? '专注完成' : '休息结束'}</h1><p>{focus ? '休息一下吧' : '可以继续专注了'}</p><button className="primary-button" onClick={() => act(timerCommands.startNextPhase)}>{focus ? '开始休息' : '开始专注'}</button><button className="outline-button" onClick={() => act(timerCommands.snooze)}>{focus ? '再专注 5 分钟' : '再休息 5 分钟'}</button><button className="text-button" onClick={() => windowCommands.closeReminder()}>稍后处理</button>{error && <p className="error-message">{error}</p>}</main>
}
