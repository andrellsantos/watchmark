// The Appearance tab (§7.2): the preview cards are the effect control, drawn with the page's own badge and dim formula (SA-7).
import { badgeLabel } from '../core/i18n';
import { dimOpacity } from '../core/settings';
import type { Corner, Mode } from '../core/types';
import { renderBadge } from '../content/badge';
import { saveSettings, type State } from '../shared/storage';
import { appearanceView } from './view';

const DEBOUNCE_MS = 300;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const radios = (name: string) => [...document.querySelectorAll<HTMLInputElement>(`#tab-appearance input[name="${name}"]`)];

/** Wires the tab and returns its render function. */
export function initAppearanceTab(first: State): (s: State) => void {
  let state = first;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const range = $<HTMLInputElement>('strength');
  const field = $<HTMLInputElement>('badgeText');
  for (const r of radios('color')) (r.nextElementSibling as HTMLElement).style.background = r.value; // the swatch shows the value it saves

  // The cards follow the controls, not the saved state: the slider and the text box show before they save (SA-6).
  const cards = (): [HTMLElement, HTMLElement] => [$('dimBadge'), $('onlyBadge')];
  function draw() {
    const live = { ...state.settings, dimStrength: Number(range.value), badgeText: field.value };
    $('strengthValue').textContent = `${range.value}%`;
    range.setAttribute('aria-valuetext', `${range.value}%`); // a screen reader says "62%", not "62"
    $('dimArt').style.opacity = String(dimOpacity(live.dimStrength)); // the same formula as the page (SA-2)
    for (const host of cards()) renderBadge(host, live, true);
  }

  function render(next: State) {
    state = next;
    const { settings } = next;
    const { showStrength, showBadge, showHideNote } = appearanceView(settings);
    for (const [name, value] of [['mode', settings.mode], ['color', settings.badgeColor], ['corner', settings.badgeCorner]]) for (const r of radios(name)) r.checked = r.value === value;
    for (const r of radios('mode')) r.closest('label')!.classList.toggle('selected', r.checked);
    // A control being used keeps what the user has; the rest follows storage (D-04).
    if (document.activeElement !== range) range.value = String(settings.dimStrength);
    if (document.activeElement !== field) field.value = badgeLabel(settings).text; // D-34: null shows the language's default
    $('strengthField').hidden = !showStrength;
    $('badgeFields').hidden = !showBadge;
    $('hideNote').hidden = !showHideNote;
    draw();
  }

  const save = (patch: Parameters<typeof saveSettings>[0]) => void saveSettings(patch);
  radios('mode').forEach((r) => r.addEventListener('change', () => save({ mode: r.value as Mode })));
  radios('color').forEach((r) => r.addEventListener('change', () => save({ badgeColor: r.value })));
  radios('corner').forEach((r) => r.addEventListener('change', () => save({ badgeCorner: r.value as Corner })));
  range.addEventListener('input', draw);
  range.addEventListener('change', () => save({ dimStrength: Number(range.value) }));
  const flush = () => { clearTimeout(timer); timer = undefined; save({ badgeText: field.value }); };
  field.addEventListener('input', () => { draw(); clearTimeout(timer); timer = setTimeout(flush, DEBOUNCE_MS); }); // as SF-3
  field.addEventListener('blur', () => { if (timer !== undefined) flush(); });

  render(first);
  return render;
}
