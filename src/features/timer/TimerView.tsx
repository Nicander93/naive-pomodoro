import { timerCommands } from '../../tauri/commands'
import type { DailyStatistics, TimerPhase, TimerSnapshot } from '../../tauri/contracts'
import { TodaySummary } from '../statistics/TodaySummary'
import { CoffeeMark, GearMark, PauseMark, PlayMark, ResetMark, SkipMark, TomatoMark } from '../../shared/components/Marks'

const RING = 2 * Math.PI * 96
const phaseLabel: Record<TimerPhase, string> = { focus: '专注时间', shortBreak: '短休息', longBreak: '长休息' }

function statusCopy(s: TimerSnapshot) {
  if (s.status === 'idle') return '准备好后开始'
  if (s.status === 'paused') return '暂停一下也没关系'
  if (s.status === 'completed') return s.phase === 'focus' ? '这一轮完成了' : '可以继续了'
  return s.phase === 'focus' ? '保持一点专注' : '起来走动一下吧'
}

function cycleLabel(s: TimerSnapshot, interval: number) {
  if (s.status === 'idle' || s.status === 'completed') return null
  const n = s.phase === 'focus'
    ? (s.completedFocusCount % interval) + 1
    : ((s.completedFocusCount - 1 + interval) % interval) + 1
  const prefix = s.phase === 'focus' ? '专注中' : '休息中'
  return `${prefix} · 第 ${n}/${interval} 个番茄`
}

const time = (ms: number) => {
  const seconds = Math.ceil(ms / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function TimerView({ snapshot, statistics, longBreakInterval = 4, busy, onAction, onSettings }: {
  snapshot: TimerSnapshot
  statistics: DailyStatistics
  longBreakInterval?: number
  busy: boolean
  onAction: (a: () => Promise<TimerSnapshot>) => void
  onSettings: () => void
}) {
  const progress = snapshot.durationMs ? 1 - snapshot.remainingMs / snapshot.durationMs : 0
  const dash = Math.max(0, Math.min(1, progress)) * RING
  const isBreak = snapshot.phase !== 'focus'
  const runningBreak = snapshot.status === 'running' && isBreak
  const main = snapshot.status === 'running'
    ? (runningBreak ? ['结束休息', timerCommands.skip] as const : ['暂停一下', timerCommands.pause] as const)
    : snapshot.status === 'paused'
      ? [isBreak ? '继续休息' : '继续专注', timerCommands.resume] as const
      : snapshot.status === 'completed'
        ? ['开始下一阶段', timerCommands.startNextPhase] as const
        : (isBreak ? ['开始休息', timerCommands.start] as const : ['开始专注', timerCommands.start] as const)
  const cycle = cycleLabel(snapshot, longBreakInterval)

  const mainIcon = snapshot.status === 'running'
    ? (runningBreak ? <PlayMark /> : <PauseMark />)
    : snapshot.status === 'paused'
      ? <PlayMark />
      : null

  return <main className="timer-page" data-phase={snapshot.phase} data-status={snapshot.status}>
    <header className="topbar">
      <span className="phase">{snapshot.phase === 'focus' ? <TomatoMark/> : <CoffeeMark/>}{phaseLabel[snapshot.phase]}</span>
      <button className="icon-button" onClick={onSettings} aria-label="打开设置"><GearMark/></button>
    </header>
    <section className="timer-hero" aria-live="polite">
      <svg className="progress-ring" viewBox="0 0 220 220" aria-hidden>
        <circle className="progress-track" cx="110" cy="110" r="96"/>
        <circle className="progress-value" cx="110" cy="110" r="96" style={{ strokeDasharray: `${dash} ${RING}` }}/>
        <g className="progress-marker">
          <circle cx="104" cy="14" r="3.2"/>
          <circle cx="116" cy="14" r="3.2"/>
        </g>
      </svg>
      <div className="time-value">{time(snapshot.remainingMs)}</div>
    </section>
    <p className="gentle-copy">{statusCopy(snapshot)}</p>
    <span className="phase-icon" aria-hidden>{snapshot.phase === 'focus' ? <TomatoMark /> : <CoffeeMark />}</span>
    <p className={`cycle-copy${cycle ? '' : ' is-empty'}`}>{cycle ?? ''}</p>
    <button className="primary-button" disabled={busy} onClick={() => onAction(main[1])}>
      {mainIcon && <span className="primary-icon" aria-hidden>{mainIcon}</span>}
      {main[0]}
    </button>
    <div className="secondary-actions">
      <button disabled={busy} onClick={() => onAction(timerCommands.reset)}><ResetMark/> 重置</button>
      <button disabled={busy} onClick={() => onAction(timerCommands.skip)}><SkipMark/> 跳过</button>
    </div>
    <TodaySummary statistics={statistics}/>
  </main>
}
