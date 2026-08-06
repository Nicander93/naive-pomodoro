import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { TimerView } from './TimerView'
import { defaultSnapshot } from '../../tauri/contracts'

vi.mock('../../tauri/commands', () => ({ timerCommands: { start: vi.fn(), pause: vi.fn(), resume: vi.fn(), reset: vi.fn(), skip: vi.fn(), startNextPhase: vi.fn() } }))
const statistics = { date: '2026-08-04', completedFocusCount: 3, focusedMinutes: 75, completedSessionIds: [] }

describe('TimerView', () => {
  it('shows idle state and invokes the primary action', () => {
    const onAction = vi.fn()
    render(<TimerView snapshot={defaultSnapshot} statistics={statistics} busy={false} onAction={onAction} onSettings={() => undefined}/>)
    expect(screen.getByText('25:00')).toBeInTheDocument()
    expect(screen.getByText('准备好后开始')).toBeInTheDocument()
    expect(screen.getByText((_, element) => element?.tagName === 'FOOTER')).toHaveTextContent('今日 3 个 · 75 分钟')
    fireEvent.click(screen.getByRole('button', { name: '开始专注' }))
    expect(onAction).toHaveBeenCalledOnce()
  })

  it('shows the correct action for running and paused states', () => {
    const { rerender } = render(<TimerView snapshot={{ ...defaultSnapshot, status: 'running', completedFocusCount: 1 }} statistics={statistics} longBreakInterval={4} busy={false} onAction={() => undefined} onSettings={() => undefined}/>)
    expect(screen.getByRole('button', { name: '暂停一下' })).toBeInTheDocument()
    expect(screen.getByText('保持一点专注')).toBeInTheDocument()
    expect(screen.getByText('专注中 · 第 2/4 个番茄')).toBeInTheDocument()
    rerender(<TimerView snapshot={{ ...defaultSnapshot, status: 'paused' }} statistics={statistics} busy={false} onAction={() => undefined} onSettings={() => undefined}/>)
    expect(screen.getByRole('button', { name: '继续专注' })).toBeInTheDocument()
  })

  it('shows end-break action while a break is running', () => {
    render(<TimerView snapshot={{ ...defaultSnapshot, phase: 'shortBreak', status: 'running', completedFocusCount: 1 }} statistics={statistics} busy={false} onAction={() => undefined} onSettings={() => undefined}/>)
    expect(screen.getByRole('button', { name: '结束休息' })).toBeInTheDocument()
    expect(screen.getByText('休息中 · 第 1/4 个番茄')).toBeInTheDocument()
  })
})
