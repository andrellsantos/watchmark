// SP-6: every UI string comes from _locales/en/messages.json.
export const t = (key: string, ...subs: (string | number)[]): string => chrome.i18n.getMessage(key, subs.map(String));

/** Fills `[data-i18n]` (text), `[data-i18n-label]` (aria-label) and `[data-i18n-placeholder]`. */
export function localize(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n!); });
  root.querySelectorAll<HTMLElement>('[data-i18n-label]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.i18nLabel!)));
  root.querySelectorAll<HTMLElement>('[data-i18n-placeholder]').forEach((e) => e.setAttribute('placeholder', t(e.dataset.i18nPlaceholder!)));
}
