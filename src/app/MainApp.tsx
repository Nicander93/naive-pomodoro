import { useEffect, useState } from 'react'
import { TimerView } from '../features/timer/TimerView'
import { useTimerSnapshot } from '../features/timer/useTimerSnapshot'
import { SettingsView } from '../features/settings/SettingsView'
import { TitleBar } from '../shared/components/TitleBar'
import { notificationCommands, settingsCommands, soundCommands, statisticsCommands } from '../tauri/commands'
import { appEvents } from '../tauri/events'
import type { AppSettings, DailyStatistics } from '../tauri/contracts'
import { isIos } from '../shared/platform'

export function MainApp() {
  const { snapshot, loading, error, run } = useTimerSnapshot()
  const [page, setPage] = useState<'timer' | 'settings'>('timer')
  const [busy, setBusy] = useState(false)
  const [appError, setAppError] = useState('')
  const [settings, setSettings] = useState<AppSettings>()
  const [statistics, setStatistics] = useState<DailyStatistics>({
    date: '', completedFocusCount: 0, focusedMinutes: 0, completedSessionIds: [],
  })

  useEffect(() => {
    settingsCommands.get().then(s => {
      setSettings(s)
      document.documentElement.dataset.theme = s.themeColor || 'red'
    }).catch(e => setAppError(String(e)))
    statisticsCommands.getToday().then(setStatistics).catch(e => setAppError(String(e)))
    let off: (() => void) | undefined
    appEvents.onShowSettings(() => setPage('settings')).then(fn => off = fn).catch(e => setAppError(String(e)))
    return () => off?.()
  }, [])

  useEffect(() => {
    statisticsCommands.getToday().then(setStatistics).catch(e => setAppError(String(e)))
  }, [snapshot.status])

  useEffect(() => {
    if (!isIos() || !settings?.soundEnabled) return
    let off: (() => void) | undefined
    appEvents.onTimerCompleted(() => {
      soundCommands.playMobile(
        settings.soundId,
        settings.soundVolume,
        settings.soundRepeatCount,
      ).catch(e => setAppError(String(e)))
    }).then(fn => off = fn).catch(e => setAppError(String(e)))
    return () => off?.()
  }, [settings?.soundEnabled, settings?.soundId, settings?.soundVolume, settings?.soundRepeatCount])

  useEffect(() => {
    if (!isIos() || !settings?.nativeNotificationEnabled) return
    notificationCommands.ensurePermission().catch(e => setAppError(String(e)))
  }, [settings?.nativeNotificationEnabled])

  const action = async (fn: () => Promise<typeof snapshot>) => {
    setBusy(true)
    await run(fn)
    setBusy(false)
  }

  const onSaved = (v: AppSettings) => {
    setSettings(v)
    document.documentElement.dataset.theme = v.themeColor || 'red'
  }

  if (loading) {
    return (
      <div className="app-frame">
        <TitleBar />
        <main className="app-shell">正在唤醒番茄钟…</main>
      </div>
    )
  }

  return (
    <div className="app-frame">
      <TitleBar />
      <div className="app-body">
        {page === 'settings' && settings
          ? <SettingsView value={settings} onSaved={onSaved} onBack={() => setPage('timer')} />
          : (
            <TimerView
              snapshot={snapshot}
              statistics={statistics}
              longBreakInterval={settings?.longBreakInterval ?? 4}
              busy={busy}
              onAction={action}
              onSettings={() => settings ? setPage('settings') : setAppError('设置尚未加载完成')}
            />
          )}
        {(error || appError) && <div className="toast-error">{error || appError}</div>}
      </div>
    </div>
  )
}
