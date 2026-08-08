import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyPlatformClass, isIos } from './platform'

describe('platform detection', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    delete document.documentElement.dataset.platform
  })

  it('detects an iOS WebView and marks the document', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')

    expect(isIos()).toBe(true)
    applyPlatformClass()
    expect(document.documentElement.dataset.platform).toBe('ios')
  })

  it('keeps desktop browsers on the desktop code path', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')

    expect(isIos()).toBe(false)
    applyPlatformClass()
    expect(document.documentElement.dataset.platform).toBe('desktop')
  })
})
