/** Public locales share stable content slugs; Unprefixed routes use the store language. */
export const showcaseLocales = [
  "en",
  "pt-BR",
  "es-ES",
  "fr-FR",
  "ko",
  "hi",
  "ja",
  "zh-CN",
  "zh-TW",
] as const;
export type Locale = (typeof showcaseLocales)[number];
export function isSupportedLocale(value: unknown): value is Locale {
  return showcaseLocales.some((locale) => locale === value);
}
export function explicitLocaleFromPath(path: string): Locale | undefined {
  const segment = path.split("/")[1];
  return isSupportedLocale(segment) ? segment : undefined;
}
export function marketPrefix(pathname: string): string {
  return pathname.match(/^\/(jp|kr|in|cn)(?=\/|$)/)?.[0] ?? "";
}
export function stripMarketPrefix(pathname: string): string {
  return pathname.slice(marketPrefix(pathname).length) || "/";
}
export function localePrefix(locale: string) {
  return "/" + locale;
}
export function stripLocalePrefix(path: string) {
  const locale = explicitLocaleFromPath(path);
  return locale ? path.slice(locale.length + 1) || "/" : path;
}
export function localizedPath(path: string, locale: string) {
  return localePrefix(locale) + stripLocalePrefix(path);
}
