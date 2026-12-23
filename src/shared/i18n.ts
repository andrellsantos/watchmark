import { t, type Key, type Language } from '../core/i18n';

/** LG-4: fills `[data-i18n]` (text), `[data-i18n-label]` (aria-label) and `[data-i18n-placeholder]` from the dictionary of `lang`. */
export function localize(root: ParentNode, lang: Language): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((e) => { e.textContent = t(lang, e.dataset.i18n as Key); });
  root.querySelectorAll<HTMLElement>('[data-i18n-label]').forEach((e) => e.setAttribute('aria-label', t(lang, e.dataset.i18nLabel as Key)));
  root.querySelectorAll<HTMLElement>('[data-i18n-placeholder]').forEach((e) => e.setAttribute('placeholder', t(lang, e.dataset.i18nPlaceholder as Key)));
}

/** LG-3: the page's language: `<html lang>` and every `data-i18n*` element. Call it again when the setting changes. */
export function applyLanguage(doc: Document, lang: Language): void {
  doc.documentElement.lang = lang;
  localize(doc, lang);
}
