import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSnapshot } from '../../tauri/contracts'
import { useTimerSnapshot } from './useTimerSnapshot'

const mocks = vi.hoisted(() => ({ getState: vi.fn(), onTimerState: vi.fn(), unlisten: vi.fn() }))
vi.mock('../../tauri/commands', () => ({ timerCommands: { getState: mocks.getState } }))
vi.mock('../../tauri/events', () => ({ appEvents: { onTimerState: mocks.onTimerState } }))

describe('useTimerSnapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getState.mockResolvedValue(defaultSnapshot)
    mocks.onTimerState.mockResolvedValue(mocks.unlisten)
  })

  it('loads the Rust snapshot and removes the event listener on unmount', async () => {
    const { result, unmount } = renderHook(() => useTimerSnapshot())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.snapshot).toEqual(defaultSnapshot)
    await waitFor(() => expect(mocks.onTimerState).toHaveBeenCalledOnce())
    unmount()
    expect(mocks.unlisten).toHaveBeenCalledOnce()
  })

  it('exposes command errors to the UI', async () => {
    mocks.getState.mockRejectedValueOnce(new Error('无法读取计时状态'))
    const { result } = renderHook(() => useTimerSnapshot())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toContain('无法读取计时状态')
  })
})
