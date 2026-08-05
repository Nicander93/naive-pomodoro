import { timerCommands } from '../../tauri/commands'
import type { DailyStatistics, TimerPhase, TimerSnapshot } from '../../tauri/contracts'
import { TodaySummary } from '../statistics/TodaySummary'
import { CoffeeMark, TomatoMark } from '../../shared/components/Marks'

const phaseLabel: Record<TimerPhase, string> = { focus: '专注时间', shortBreak: '短休息', longBreak: '长休息' }
const statusText = (s: TimerSnapshot) => s.status === 'idle' ? '准备好后开始' : s.status === 'paused' ? '暂停一下也没关系' : s.status === 'completed' ? (s.phase === 'focus' ? '这一轮完成了' : '可以继续了') : s.phase === 'focus' ? '保持一点专注' : '放松一会儿'
const time = (ms: number) => { const seconds = Math.ceil(ms / 1000); return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` }

export function TimerView({ snapshot, statistics, busy, onAction, onSettings }: { snapshot: TimerSnapshot; statistics: DailyStatistics; busy: boolean; onAction: (a: () => Promise<TimerSnapshot>) => void; onSettings: () => void }) {
  const progress = snapshot.durationMs ? 1 - snapshot.remainingMs / snapshot.durationMs : 0
  const dash = Math.max(0, Math.min(1, progress)) * 578
  const main = snapshot.status === 'running' ? ['暂停一下', timerCommands.pause] : snapshot.status === 'paused' ? ['继续专注', timerCommands.resume] : snapshot.status === 'completed' ? ['开始下一阶段', timerCommands.startNextPhase] : ['开始专注', timerCommands.start]
  return <main className="timer-page">
    <header className="topbar"><span className="phase">{snapshot.phase === 'focus' ? <TomatoMark/> : <CoffeeMark/>}{phaseLabel[snapshot.phase]}</span><button className="icon-button" onClick={onSettings} aria-label="打开设置">⚙</button></header>
    <section className="timer-hero" aria-live="polite">
      <svg className="progress-ring" viewBox="0 0 220 220" aria-hidden><path d="M110 18 C164 15 202 58 201 111 C204 165 161 202 109 201 C54 203 17 161 19 108 C16 56 57 17 110 18Z"/><path className="progress-value" style={{ strokeDasharray: `${dash} 578` }} d="M110 18 C164 15 202 58 201 111 C204 165 161 202 109 201 C54 203 17 161 19 108 C16 56 57 17 110 18Z"/></svg>
      <div className="time-value">{time(snapshot.remainingMs)}</div>
    </section>
    <p className="gentle-copy">{statusText(snapshot)}</p>
    <button className="primary-button" disabled={busy} onClick={() => onAction(main[1] as () => Promise<TimerSnapshot>)}>{main[0] as string}</button>
    <div className="secondary-actions"><button disabled={busy} onClick={() => onAction(timerCommands.reset)}><span aria-hidden>↻</span> 重置</button><button disabled={busy} onClick={() => onAction(timerCommands.skip)}><span aria-hidden>≫</span> 跳过</button></div>
    <TodaySummary statistics={statistics}/>
  </main>
}
