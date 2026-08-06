import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReminderApp } from './ReminderApp'
import { defaultSnapshot } from '../tauri/contracts'

const mocks = vi.hoisted(() => ({ getState: vi.fn(), startNext: vi.fn(), snooze: vi.fn(), close: vi.fn(), onCompleted: vi.fn(), getSettings: vi.fn() }))
vi.mock('../tauri/commands', () => ({
  timerCommands: { getState: mocks.getState, startNextPhase: mocks.startNext, snooze: mocks.snooze },
  windowCommands: { closeReminder: mocks.close, openSettings: vi.fn() },
  settingsCommands: { get: mocks.getSettings, update: vi.fn() },
}))
vi.mock('../tauri/events', () => ({ appEvents: { onTimerCompleted: mocks.onCompleted } }))

describe('ReminderApp', () => {
  it('shows focus completion actions and starts the next phase', async () => {
    mocks.getState.mockResolvedValue({ ...defaultSnapshot, status: 'completed', nextPhase: 'shortBreak' })
    mocks.onCompleted.mockResolvedValue(vi.fn())
    mocks.startNext.mockResolvedValue(defaultSnapshot)
    mocks.close.mockResolvedValue(undefined)
    mocks.getSettings.mockResolvedValue({ reminderWindowEnabled: true, focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15 } as any)
    render(<ReminderApp />)
    expect(screen.getByRole('heading', { name: '专注时间结束！' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /开始休息（5 分钟）/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /再专注 5 分钟/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /提醒设置/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /开始休息/ }))
    await waitFor(() => expect(mocks.startNext).toHaveBeenCalledOnce())
    expect(mocks.close).toHaveBeenCalledOnce()
  })

  it('shows focus minutes after a break completes', async () => {
    mocks.getState.mockResolvedValue({ ...defaultSnapshot, phase: 'shortBreak', status: 'completed', nextPhase: 'focus' })
    mocks.onCompleted.mockResolvedValue(vi.fn())
    mocks.getSettings.mockResolvedValue({ reminderWindowEnabled: true, focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15 } as any)
    render(<ReminderApp />)
    expect(await screen.findByRole('heading', { name: '休息结束！' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /开始专注（25 分钟）/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /再休息 5 分钟/ })).toBeInTheDocument()
  })
})
