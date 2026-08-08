import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsView } from './SettingsView'
import type { AppSettings } from '../../tauri/contracts'

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  preview: vi.fn(),
  checkUpdate: vi.fn(),
  quit: vi.fn(),
}))

vi.mock('../../tauri/commands', () => ({
  settingsCommands: { update: mocks.update },
  soundCommands: { preview: mocks.preview },
  appCommands: { checkUpdate: mocks.checkUpdate, quit: mocks.quit },
}))

const settings: AppSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  autoStartNextPhase: false,
  reminderWindowEnabled: true,
  nativeNotificationEnabled: true,
  soundEnabled: true,
  soundId: 'soft-bell',
  soundVolume: 60,
  soundRepeatCount: 1,
  launchAtLogin: false,
  closeToTray: true,
  showWindowOnLaunch: true,
  themeColor: 'red',
}

describe('SettingsView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.update.mockImplementation(async (value: AppSettings) => value)
    mocks.preview.mockResolvedValue(undefined)
  })

  it('previews and saves a selected sound', async () => {
    render(<SettingsView value={settings} onSaved={vi.fn()} onBack={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '声音设置' }))
    fireEvent.click(screen.getByRole('option', { name: '木鱼' }))

    expect(mocks.preview).toHaveBeenCalledWith('wood-tap')
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ soundId: 'wood-tap' })))
  })

  it('applies and saves a selected theme', async () => {
    render(<SettingsView value={settings} onSaved={vi.fn()} onBack={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '常规设置' }))
    fireEvent.click(screen.getByRole('option', { name: 'blue' }))

    expect(document.documentElement.dataset.theme).toBe('blue')
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ themeColor: 'blue' })))
  })

  it('shows the result of an update check', async () => {
    mocks.checkUpdate.mockResolvedValue({
      currentVersion: '0.1.5',
      latestVersion: '0.1.5',
      updateAvailable: false,
      releaseUrl: 'https://github.com/Nicander93/naive-pomodoro/releases/tag/v0.1.5',
    })
    render(<SettingsView value={settings} onSaved={vi.fn()} onBack={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '关于我们' }))
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }))

    expect(await screen.findByText('已是最新版本 0.1.5')).toBeInTheDocument()
  })
})
