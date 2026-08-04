import { useEffect, useState } from 'react'
import { TimerView } from '../features/timer/TimerView'
import { useTimerSnapshot } from '../features/timer/useTimerSnapshot'
import { SettingsView } from '../features/settings/SettingsView'
import { settingsCommands, statisticsCommands } from '../tauri/commands'
import { appEvents } from '../tauri/events'
import type { AppSettings, DailyStatistics } from '../tauri/contracts'

export function MainApp() {
  const { snapshot, loading, error, run } = useTimerSnapshot(); const [page, setPage] = useState<'timer' | 'settings'>('timer'); const [busy, setBusy] = useState(false)
  const [appError, setAppError] = useState('')
  const [settings, setSettings] = useState<AppSettings>(); const [statistics, setStatistics] = useState<DailyStatistics>({ date: '', completedFocusCount: 0, focusedMinutes: 0, completedSessionIds: [] })
  useEffect(() => { settingsCommands.get().then(setSettings).catch(e => setAppError(String(e))); statisticsCommands.getToday().then(setStatistics).catch(e => setAppError(String(e))); let off: (() => void) | undefined; appEvents.onShowSettings(() => setPage('settings')).then(fn => off = fn).catch(e => setAppError(String(e))); return () => off?.() }, [])
  useEffect(() => { statisticsCommands.getToday().then(setStatistics).catch(e => setAppError(String(e))) }, [snapshot.status])
  const action = async (fn: () => Promise<typeof snapshot>) => { setBusy(true); await run(fn); setBusy(false) }
  if (loading) return <main className="app-shell">正在唤醒番茄钟…</main>
  if (page === 'settings' && settings) return <SettingsView value={settings} onSaved={setSettings} onBack={() => setPage('timer')}/>
  return <><TimerView snapshot={snapshot} statistics={statistics} busy={busy} onAction={action} onSettings={() => settings ? setPage('settings') : setAppError('设置尚未加载完成')}/>{(error || appError) && <div className="toast-error">{error || appError}</div>}</>
}
