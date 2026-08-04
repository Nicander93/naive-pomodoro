import { useCallback, useEffect, useState } from 'react'
import { timerCommands } from '../../tauri/commands'
import { appEvents } from '../../tauri/events'
import { defaultSnapshot, type TimerSnapshot } from '../../tauri/contracts'

export function useTimerSnapshot() {
  const [snapshot, setSnapshot] = useState<TimerSnapshot>(defaultSnapshot)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true; let dispose: (() => void) | undefined
    timerCommands.getState().then(v => active && setSnapshot(v)).catch(e => active && setError(String(e))).finally(() => active && setLoading(false))
    appEvents.onTimerState(v => active && setSnapshot(v)).then(fn => { if (active) dispose = fn; else fn() }).catch(() => undefined)
    return () => { active = false; dispose?.() }
  }, [])
  const run = useCallback(async (action: () => Promise<TimerSnapshot>) => {
    setError(''); try { const value = await action(); setSnapshot(value) } catch (e) { setError(typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)) }
  }, [])
  return { snapshot, loading, error, run }
}
