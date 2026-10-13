import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useAlertNotifications } from './useAlertNotifications.js'

function fakeNotification(permission, answer = permission) {
  const shown = []
  class FakeNotification {
    static permission = permission

    static async requestPermission() {
      return answer
    }

    constructor(title, options) {
      shown.push({ title, ...options })
    }
  }
  return { FakeNotification, shown }
}

const warn = { id: 'a', level: 'atencao', title: 'T', message: 'M' }
const info = { id: 'b', level: 'info', title: 'I', message: 'I' }

describe('useAlertNotifications', () => {
  it('notifies new warnings once, and again when they get worse', () => {
    const { FakeNotification, shown } = fakeNotification('granted')
    const { rerender } = renderHook(({ alerts }) => useAlertNotifications(alerts, FakeNotification), {
      initialProps: { alerts: [warn, info] },
    })
    expect(shown).toEqual([{ title: 'T', body: 'M', tag: 'a' }])

    rerender({ alerts: [warn, info] })
    expect(shown).toHaveLength(1)

    rerender({ alerts: [{ ...warn, level: 'perigo' }] })
    expect(shown).toHaveLength(2)
  })

  it('asks for permission before notifying', async () => {
    const { FakeNotification, shown } = fakeNotification('default', 'granted')
    const { result } = renderHook(() => useAlertNotifications([warn], FakeNotification))
    expect(result.current.permission).toBe('default')
    expect(shown).toHaveLength(0)

    await act(() => result.current.enable())

    expect(result.current.permission).toBe('granted')
    expect(shown).toHaveLength(1)
  })

  it('does nothing when permission is denied', async () => {
    const { FakeNotification, shown } = fakeNotification('default', 'denied')
    const { result } = renderHook(() => useAlertNotifications([warn], FakeNotification))
    await act(() => result.current.enable())
    expect(result.current.permission).toBe('denied')
    expect(shown).toHaveLength(0)
  })

  it('reports unsupported browsers', () => {
    const { result } = renderHook(() => useAlertNotifications([warn], undefined))
    expect(result.current.permission).toBe('unsupported')
  })

  it('survives a browser that refuses to build the notification', () => {
    class Throwing {
      static permission = 'granted'

      constructor() {
        throw new TypeError('use um service worker')
      }
    }
    expect(() => renderHook(() => useAlertNotifications([warn], Throwing))).not.toThrow()
  })
})
