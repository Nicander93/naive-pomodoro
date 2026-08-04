/** 根据窗口类型选择应用入口。 */
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { MainApp } from './MainApp'
import { ReminderApp } from './ReminderApp'
export function AppEntry() { return getCurrentWebviewWindow().label === 'reminder' ? <ReminderApp/> : <MainApp/> }
