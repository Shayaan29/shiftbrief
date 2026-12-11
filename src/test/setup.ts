import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'
import { initI18n } from '@/i18n'

initI18n('en')

// Lazy routes compile on first use in tests, so allow more than the 1 s default.
configure({ asyncUtilTimeout: 5000 })

// jsdom has no layout, so give elements a size for charts and virtualisation.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView ??= function scrollIntoView() {}

afterEach(() => {
  cleanup()
})
