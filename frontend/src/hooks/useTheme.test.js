import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useTheme } from './useTheme.js'

describe('useTheme', () => {
  it('starts dark and remembers the choice', () => {
    const root = document.createElement('html')
    const { result } = renderHook(() => useTheme(localStorage, root))
    expect(result.current.theme).toBe('dark')
    expect(root).toHaveAttribute('data-theme', 'dark')

    act(() => result.current.toggle())
    expect(root).toHaveAttribute('data-theme', 'light')

    const again = renderHook(() => useTheme(localStorage, document.createElement('html')))
    expect(again.result.current.theme).toBe('light')
  })

  it('works without storage', () => {
    const broken = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('bloqueado')
      },
    }
    const { result } = renderHook(() => useTheme(broken, document.createElement('html')))
    expect(result.current.theme).toBe('dark')
    act(() => result.current.toggle())
    expect(result.current.theme).toBe('light')
  })
})
