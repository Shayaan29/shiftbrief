import type { Preview } from '@storybook/react-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import '../src/index.css'
import { HighlightProvider } from '../src/features/patient/highlight'
import { i18n, initI18n } from '../src/i18n'

initI18n('en')

const preview: Preview = {
  globalTypes: {
    locale: {
      description: 'Language',
      toolbar: {
        icon: 'globe',
        items: [
          { value: 'en', title: 'English' },
          { value: 'de', title: 'Deutsch' },
        ],
      },
    },
  },
  initialGlobals: { locale: 'en' },
  decorators: [
    (Story, context) => {
      const lang = (context.globals.locale as string | undefined) ?? 'en'
      if (i18n.language !== lang) void i18n.changeLanguage(lang)
      return (
        <I18nextProvider i18n={i18n}>
          <QueryClientProvider
            client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
          >
            <HighlightProvider>
              <div className="p-4">
                <Story />
              </div>
            </HighlightProvider>
          </QueryClientProvider>
        </I18nextProvider>
      )
    },
  ],
  parameters: {
    a11y: { test: 'error' },
    controls: { expanded: true },
  },
}

export default preview
