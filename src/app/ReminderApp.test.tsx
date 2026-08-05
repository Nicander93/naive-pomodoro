import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReminderApp } from './ReminderApp'
import { defaultSnapshot } from '../tauri/contracts'

const mocks = vi.hoisted(() => ({ getState: vi.fn(), startNext: vi.fn(), snooze: vi.fn(), close: vi.fn(), onCompleted: vi.fn() }))
vi.mock('../tauri/commands', () => ({
  timerCommands: { getState: mocks.getState, startNextPhase: mocks.startNext, snooze: mocks.snooze },
  windowCommands: { closeReminder: mocks.close },
}))
vi.mock('../tauri/events', () => ({ appEvents: { onTimerCompleted: mocks.onCompleted } }))

describe('ReminderApp', () => {
  it('shows focus completion actions and starts the next phase', async () => {
    mocks.getState.mockResolvedValue({ ...defaultSnapshot, status: 'completed' })
    mocks.onCompleted.mockResolvedValue(vi.fn())
    mocks.startNext.mockResolvedValue(defaultSnapshot)
    mocks.close.mockResolvedValue(undefined)
    render(<ReminderApp />)
    expect(screen.getByRole('heading', { name: '专注时间结束！' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /开始休息/ }))
    await waitFor(() => expect(mocks.startNext).toHaveBeenCalledOnce())
    expect(mocks.close).toHaveBeenCalledOnce()
  })
})
