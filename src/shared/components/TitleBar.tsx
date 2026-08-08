import { getCurrentWindow } from '@tauri-apps/api/window'
import { TomatoMark } from './Marks'
import { isIos } from '../platform'

export function TitleBar() {
  if (isIos()) return null
  const onMinimize = () => { void getCurrentWindow().minimize() }
  const onMaximize = () => { void getCurrentWindow().toggleMaximize() }
  const onClose = () => { void getCurrentWindow().close() }
  return (
    <header className="title-bar" data-tauri-drag-region>
      <div className="title-bar-brand" data-tauri-drag-region>
        <TomatoMark className="title-bar-logo" />
        <span data-tauri-drag-region>番茄钟</span>
      </div>
      <div className="title-bar-controls">
        <button type="button" aria-label="最小化" onClick={onMinimize}>─</button>
        <button type="button" aria-label="最大化" onClick={onMaximize}>□</button>
        <button type="button" className="title-bar-close" aria-label="关闭" onClick={onClose}>×</button>
      </div>
    </header>
  )
}
