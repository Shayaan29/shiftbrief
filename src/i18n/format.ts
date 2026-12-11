import { useTranslation } from 'react-i18next'

const LOCALES = { de: 'de-DE', en: 'en-GB' } as const

export function localeFor(lang: string): string {
  return lang.startsWith('de') ? LOCALES.de : LOCALES.en
}

/** Date and number formatting that follows the selected language (de-DE or en-GB). */
export function useFormat() {
  const { i18n } = useTranslation()
  const locale = localeFor(i18n.language)
  return {
    locale,
    time: (iso: string) =>
      new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso)),
    dayTime: (iso: string) =>
      new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso)),
    date: (iso: string) =>
      new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(
        new Date(iso),
      ),
    number: (n: number, digits = 0) =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(n),
  }
}
