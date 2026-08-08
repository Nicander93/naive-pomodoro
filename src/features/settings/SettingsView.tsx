import { useEffect, useRef, useState } from 'react'
import { appCommands, settingsCommands, soundCommands } from '../../tauri/commands'
import type { AppSettings } from '../../tauri/contracts'
import {
  BackMark, GearMark, InfoNavMark, SoundNavMark, TimerNavMark, TomatoMark,
} from '../../shared/components/Marks'
import { isIos } from '../../shared/platform'

const SOUNDS = [
  { id: 'soft-bell', label: '叮咚', icon: '🔔' },
  { id: 'wood-tap', label: '木鱼', icon: '🪵' },
  { id: 'simple-chime', label: '钟声', icon: '⏰' },
] as const

const THEMES = [
  { id: 'red', color: '#d95f4d' },
  { id: 'green', color: '#5e8868' },
  { id: 'blue', color: '#4a7c9b' },
  { id: 'purple', color: '#7a6a9b' },
  { id: 'gray', color: '#6e6a66' },
] as const

function Stepper({ label, value, min, max, unit, onChange }: {
  label: string; value: number; min: number; max: number; unit?: string; onChange: (n: number) => void
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  return (
    <label className="setting-row">
      <span>{label}</span>
      <span className="stepper">
        <button type="button" aria-label={`减少${label}`} onClick={() => onChange(clamp(value - 1))}>−</button>
        <strong>{value}{unit ? <em>{unit}</em> : null}</strong>
        <button type="button" aria-label={`增加${label}`} onClick={() => onChange(clamp(value + 1))}>+</button>
      </span>
    </label>
  )
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="setting-row">
      <span>{label}</span>
      <input className="switch" type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
    </label>
  )
}

export function SettingsView({ value, onSaved, onBack }: {
  value: AppSettings; onSaved: (v: AppSettings) => void; onBack: () => void
}) {
  const mobile = isIos()
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const [updateStatus, setUpdateStatus] = useState('')
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [active, setActive] = useState<'timer' | 'sound' | 'general' | 'about'>('timer')
  const draftRef = useRef(value)
  const saveQueue = useRef(Promise.resolve())

  useEffect(() => {
    document.documentElement.dataset.theme = draft.themeColor || 'red'
  }, [draft.themeColor])

  const set = <K extends keyof AppSettings>(key: K, v: AppSettings[K]) => {
    const next = { ...draftRef.current, [key]: v }
    draftRef.current = next
    setDraft(next)
    setError('')
    saveQueue.current = saveQueue.current.catch(() => undefined)
      .then(() => settingsCommands.update(next))
      .then(onSaved)
      .catch(e => setError(typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)))
  }

  const nav = [
    { id: 'timer' as const, icon: <TimerNavMark />, label: '时间设置' },
    { id: 'sound' as const, icon: <SoundNavMark />, label: '声音设置' },
    { id: 'general' as const, icon: <GearMark />, label: '常规设置' },
    { id: 'about' as const, icon: <InfoNavMark />, label: '关于我们' },
  ]

  const checkUpdate = async () => {
    setCheckingUpdate(true)
    setUpdateStatus('')
    setError('')
    try {
      const info = await appCommands.checkUpdate()
      setUpdateStatus(info.updateAvailable
        ? `发现新版本 ${info.latestVersion}`
        : `已是最新版本 ${info.currentVersion}`)
    } catch (e) {
      setError(typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e))
    } finally {
      setCheckingUpdate(false)
    }
  }

  return (
    <main className="settings-page">
      <div className="settings-shell">
        <aside className="settings-nav">
          <button className="settings-back" onClick={onBack} aria-label="返回计时"><BackMark /></button>
          {nav.map(item => (
            <button key={item.id} className={active === item.id ? 'active' : ''} onClick={() => setActive(item.id)} aria-current={active === item.id ? 'page' : undefined}>
              {item.icon}<span>{item.label}</span>
            </button>
          ))}
        </aside>
        <div className="settings-panel">
          <header className="settings-panel-head">
            <h1>{nav.find(item => item.id === active)?.label}</h1>
            <span>自动保存</span>
          </header>
          <div className="settings-scroll">
            {active === 'timer' && (
              <section>
                <h2>时间设置</h2>
                <Stepper label="专注时间" value={draft.focusMinutes} min={1} max={180} unit="分钟" onChange={v => set('focusMinutes', v)} />
                <Stepper label="短休息时间" value={draft.shortBreakMinutes} min={1} max={60} unit="分钟" onChange={v => set('shortBreakMinutes', v)} />
                <Stepper label="长休息时间" value={draft.longBreakMinutes} min={1} max={120} unit="分钟" onChange={v => set('longBreakMinutes', v)} />
                <Stepper label="长休息间隔" value={draft.longBreakInterval} min={1} max={12} onChange={v => set('longBreakInterval', v)} />
                <Switch label="自动开始下一阶段" checked={draft.autoStartNextPhase} onChange={v => set('autoStartNextPhase', v)} />
                <p className="setting-hint">修改后只对新一轮计时生效</p>
              </section>
            )}
            {active === 'sound' && (
              <section>
                <h2>声音设置</h2>
                <div className="setting-block">
                  <span className="setting-block-label">提示音</span>
                  <div className="sound-grid" role="listbox" aria-label="提示音类型">
                    {SOUNDS.map(s => (
                      <button
                        key={s.id}
                        type="button"
                        role="option"
                        aria-selected={draft.soundId === s.id}
                        className={draft.soundId === s.id ? 'active' : ''}
                        onClick={() => {
                          set('soundId', s.id)
                          soundCommands.preview(s.id).catch(e => setError(String(e)))
                        }}
                      >
                        <span aria-hidden>{s.icon}</span>
                        <small>{s.label}</small>
                      </button>
                    ))}
                  </div>
                </div>
                <label className="setting-row">
                  <span>音量</span>
                  <span className="volume-wrap">
                    <input type="range" min={0} max={100} value={draft.soundVolume} onChange={e => set('soundVolume', Number(e.target.value))} />
                    <em>{draft.soundVolume}%</em>
                  </span>
                </label>
                <label className="setting-row">
                  <span>播放次数</span>
                  <select value={draft.soundRepeatCount} onChange={e => set('soundRepeatCount', Number(e.target.value))}>
                    {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} 次</option>)}
                  </select>
                </label>
                <Switch label="启用提示音" checked={draft.soundEnabled} onChange={v => set('soundEnabled', v)} />
                {!mobile && <Switch label="提醒窗口" checked={draft.reminderWindowEnabled} onChange={v => set('reminderWindowEnabled', v)} />}
                <Switch label={mobile ? '系统通知' : 'Windows 通知'} checked={draft.nativeNotificationEnabled} onChange={v => set('nativeNotificationEnabled', v)} />
              </section>
            )}
            {active === 'general' && (
              <section>
                <h2>常规设置</h2>
                {!mobile && <>
                  <Switch label="开机启动" checked={draft.launchAtLogin} onChange={v => set('launchAtLogin', v)} />
                  <Switch label="关闭到托盘" checked={draft.closeToTray} onChange={v => set('closeToTray', v)} />
                  <Switch label="启动时显示窗口" checked={draft.showWindowOnLaunch} onChange={v => set('showWindowOnLaunch', v)} />
                </>}
                <div className="setting-block">
                  <span className="setting-block-label">主题颜色</span>
                  <div className="theme-grid" role="listbox" aria-label="主题颜色">
                    {THEMES.map(t => (
                      <button
                        key={t.id}
                        type="button"
                        role="option"
                        aria-label={t.id}
                        aria-selected={(draft.themeColor || 'red') === t.id}
                        className={(draft.themeColor || 'red') === t.id ? 'active' : ''}
                        style={{ background: t.color }}
                        onClick={() => set('themeColor', t.id)}
                      />
                    ))}
                  </div>
                </div>
                {!mobile && <button className="danger-button" onClick={() => appCommands.quit()}>退出应用</button>}
              </section>
            )}
            {active === 'about' && (
              <section className="about-panel">
                <TomatoMark className="about-tomato" />
                <h2>番茄钟</h2>
                <p>保持一点专注，遇见更好的自己。❤️</p>
                <small>版本 0.1.6</small>
                <div className="about-links">
                  <button type="button" className="text-link" disabled={checkingUpdate} onClick={checkUpdate}>
                    {checkingUpdate ? '正在检查…' : '检查更新'}
                  </button>
                  <button type="button" className="text-link">用户协议</button>
                  <button type="button" className="text-link">隐私政策</button>
                </div>
                {updateStatus && <p className="update-status" role="status">{updateStatus}</p>}
              </section>
            )}
            {error && <p className="error-message" role="status">{error}</p>}
          </div>
        </div>
      </div>
    </main>
  )
}
