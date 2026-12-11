import { composeStories, setProjectAnnotations } from '@storybook/react-vite'
import * as previewAnnotations from '../.storybook/preview'

/** Runs every story's `play` function as a Vitest test, so Storybook interactions are checked in CI. */
const annotations = setProjectAnnotations([previewAnnotations])
beforeAll(annotations.beforeAll)

const modules = import.meta.glob<Record<string, unknown>>('./**/*.stories.tsx', { eager: true })

describe.each(Object.entries(modules))('%s', (_path, module) => {
  const stories = Object.entries(
    composeStories(module as Parameters<typeof composeStories>[0]),
  ) as Array<[string, { run: () => Promise<void> }]>
  it.each(stories)('%s', async (_name, Story) => {
    await expect(Story.run()).resolves.toBeUndefined()
  })
})
