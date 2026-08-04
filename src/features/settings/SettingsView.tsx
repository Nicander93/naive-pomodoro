import { useState } from 'react'
import { appCommands, settingsCommands, soundCommands } from '../../tauri/commands'
import type { AppSettings } from '../../tauri/contracts'

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return <label className="setting-row"><span>{label}</span><span className="number-wrap"><input type="number" value={value} min={min} max={max} onChange={e => onChange(Number(e.target.value))}/><em>分钟</em></span></label>
}
function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="setting-row"><span>{label}</span><input className="switch" type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/></label>
}
export function SettingsView({ value, onSaved, onBack }: { value: AppSettings; onSaved: (v: AppSettings) => void; onBack: () => void }) {
  const [draft, setDraft] = useState(value); const [error, setError] = useState(''); const [saving, setSaving] = useState(false)
  const set = <K extends keyof AppSettings>(key: K, v: AppSettings[K]) => setDraft(d => ({ ...d, [key]: v }))
  const save = async () => { setSaving(true); setError(''); try { onSaved(await settingsCommands.update(draft)); onBack() } catch (e) { setError(typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e)) } finally { setSaving(false) } }
  return <main className="settings-page"><header className="settings-header"><button className="back-button" onClick={onBack}>←</button><h1>设置</h1><button className="text-button" disabled={saving} onClick={save}>保存</button></header>
    <div className="settings-scroll">
      <section><h2>计时</h2><NumberField label="专注时长" value={draft.focusMinutes} min={1} max={180} onChange={v => set('focusMinutes', v)}/><NumberField label="短休息" value={draft.shortBreakMinutes} min={1} max={60} onChange={v => set('shortBreakMinutes', v)}/><NumberField label="长休息" value={draft.longBreakMinutes} min={1} max={120} onChange={v => set('longBreakMinutes', v)}/><label className="setting-row"><span>长休息间隔</span><input type="number" value={draft.longBreakInterval} min="1" max="12" onChange={e => set('longBreakInterval', Number(e.target.value))}/></label><Switch label="自动开始下一阶段" checked={draft.autoStartNextPhase} onChange={v => set('autoStartNextPhase', v)}/></section>
      <section><h2>提醒</h2><Switch label="提醒窗口" checked={draft.reminderWindowEnabled} onChange={v => set('reminderWindowEnabled', v)}/><Switch label="Windows 通知" checked={draft.nativeNotificationEnabled} onChange={v => set('nativeNotificationEnabled', v)}/><Switch label="提示音" checked={draft.soundEnabled} onChange={v => set('soundEnabled', v)}/><label className="setting-row"><span>提示音类型</span><span className="sound-picker"><select value={draft.soundId} onChange={e => set('soundId', e.target.value)}><option value="soft-bell">轻柔铃声</option><option value="wood-tap">木鱼轻敲</option><option value="simple-chime">简单钟声</option></select><button type="button" onClick={() => soundCommands.preview(draft.soundId).catch(e => setError(String(e)))}>试听</button></span></label><label className="setting-row"><span>提示音量</span><input type="number" min="0" max="100" value={draft.soundVolume} onChange={e => set('soundVolume', Number(e.target.value))}/></label><label className="setting-row"><span>播放次数</span><input type="number" min="1" max="5" value={draft.soundRepeatCount} onChange={e => set('soundRepeatCount', Number(e.target.value))}/></label></section>
      <section><h2>应用</h2><Switch label="开机启动" checked={draft.launchAtLogin} onChange={v => set('launchAtLogin', v)}/><Switch label="关闭到托盘" checked={draft.closeToTray} onChange={v => set('closeToTray', v)}/><Switch label="启动时显示窗口" checked={draft.showWindowOnLaunch} onChange={v => set('showWindowOnLaunch', v)}/><button className="danger-button" onClick={() => appCommands.quit()}>退出应用</button></section>
      {error && <p className="error-message">{error}</p>}
    </div>
  </main>
}
