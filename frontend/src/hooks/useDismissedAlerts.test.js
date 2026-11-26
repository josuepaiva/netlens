import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useDismissedAlerts } from './useDismissedAlerts.js'

const alert = { id: 'x', level: 'warning' }

describe('useDismissedAlerts', () => {
  it('remembers dismissed alerts across page loads', () => {
    const first = renderHook(() => useDismissedAlerts(localStorage))
    act(() => first.result.current.dismiss(alert))
    expect(first.result.current.dismissed).toEqual({ x: 'warning' })

    const second = renderHook(() => useDismissedAlerts(localStorage))
    expect(second.result.current.dismissed).toEqual({ x: 'warning' })
  })

  it('still works when storage is broken or blocked', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const { result } = renderHook(() => useDismissedAlerts(broken))
    expect(result.current.dismissed).toEqual({})

    act(() => result.current.dismiss(alert))
    expect(result.current.dismissed).toEqual({ x: 'warning' })
  })

  it('ignores corrupt saved data', () => {
    localStorage.setItem('netlens:dismissed-alerts', '{not json')
    const { result } = renderHook(() => useDismissedAlerts(localStorage))
    expect(result.current.dismissed).toEqual({})
  })
})
