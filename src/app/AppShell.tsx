import { Link, Outlet } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { config } from '@/config'
import { LANGUAGES, setLanguage, type Language } from '@/i18n'

export function AppShell() {
  const { t, i18n } = useTranslation()
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-white px-4 py-2 font-medium text-blue-800 shadow focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('app.skipToContent')}
      </a>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-md text-lg font-semibold tracking-tight"
          >
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-6" />
            {t('app.name')}
          </Link>
          <span className="hidden text-sm text-slate-600 sm:inline">{t('app.tagline')}</span>
          <div className="ml-auto flex items-center gap-2">
            <fieldset className="flex rounded-md border border-slate-300 p-0.5">
              <legend className="sr-only">{t('app.language')}</legend>
              {LANGUAGES.map((lang: Language) => (
                <button
                  key={lang}
                  type="button"
                  lang={lang}
                  aria-pressed={i18n.language === lang}
                  onClick={() => setLanguage(lang)}
                  className="min-h-9 min-w-11 rounded px-2 text-sm font-medium uppercase text-slate-700 aria-pressed:bg-slate-800 aria-pressed:text-white"
                >
                  {lang}
                </button>
              ))}
            </fieldset>
          </div>
        </div>
      </header>

      <main
        id="main"
        tabIndex={-1}
        className="mx-auto min-h-dvh w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6"
      >
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap gap-x-4 gap-y-1 px-4 py-3 text-xs text-slate-600 sm:px-6">
          <p role="note">
            <strong className="text-amber-800">{t('app.disclaimerTitle')}</strong>{' '}
            {t('app.disclaimerBody')}
          </p>
          <p className="sm:ml-auto">
            {config.mockServer
              ? t('app.dataSourceMock')
              : t('app.dataSourceExternal', { url: config.fhirBaseUrl })}
          </p>
        </div>
      </footer>
    </div>
  )
}
