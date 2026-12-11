import type { StorybookConfig } from '@storybook/react-vite'

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y'],
  framework: '@storybook/react-vite',
  // Published under /shiftbrief/storybook/ on GitHub Pages.
  viteFinal: (c) => ({ ...c, base: process.env.STORYBOOK_BASE ?? c.base }),
}

export default config
