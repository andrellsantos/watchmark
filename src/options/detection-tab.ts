// The Detection tab (§7.3): the two matching switches, where to mark, and "Test a video".
import { buildIndex } from '../core/match';
import { parseList } from '../core/parse';
import { t } from '../core/i18n';
import { setDetection } from '../core/settings';
import { samples, TEST_TEXT, testDetails, testVideo } from '../core/testvideo';
import type { Place } from '../core/types';
import { listText, saveSettings, type State } from '../shared/storage';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Wires the tab and returns its render function. */
export function initDetectionTab(first: State): (s: State) => void {
  let state = first;
  const field = $<HTMLInputElement>('testInput');
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('#samples button')];
  let sampleValues: string[] = [];

  // Text from the list and from the field goes in with textContent only (SP-2).
  function showResult() {
    const { settings, cache, overrides } = state;
    const lines = parseList(listText(settings, cache));
    const index = buildIndex(lines, settings.rule, settings.section, overrides);
    const kind = testVideo(field.value, index, settings);
    const { id, title } = testDetails(kind, field.value, lines, settings.rule, settings.section);
    const lang = settings.language;
    const file = settings.source === 'text' ? t(lang, 'pastedTextName') : cache.name || t(lang, 'fileNone');
    const [titleKey, messageKey] = TEST_TEXT[kind];
    $('resTitle').textContent = t(lang, titleKey);
    $('resId').textContent = id ?? '';
    $('resLine').textContent = title;
    $('resMsg').textContent = t(lang, messageKey, { file });
    $('resId').hidden = id === null;
    $('resLine').hidden = title === '';
    $('testResult').dataset.kind = kind;
    const seen = kind === 'seen-link' || kind === 'seen-title'; // SD-5: lime only for "Already seen"
    $('testResult').classList.toggle('seen', seen);
    $('testResult').classList.toggle('neutral', !seen);
  }

  function render(next: State) {
    state = next;
    const { settings } = next;
    $('linkSwitch').setAttribute('aria-checked', String(settings.matchLink));
    $('titleSwitch').setAttribute('aria-checked', String(settings.matchTitle));
    for (const box of document.querySelectorAll<HTMLInputElement>('input[data-place]')) box.checked = settings.places[box.dataset.place as Place];
    sampleValues = samples(parseList(listText(settings, next.cache)), settings.rule, settings.section);
    showResult();
  }

  const toggle = (which: 'matchLink' | 'matchTitle') => () => void saveSettings(setDetection(state.settings, which, !state.settings[which])); // DET-3
  $('linkSwitch').addEventListener('click', toggle('matchLink'));
  $('titleSwitch').addEventListener('click', toggle('matchTitle'));
  for (const box of document.querySelectorAll<HTMLInputElement>('input[data-place]')) {
    box.addEventListener('change', () => void saveSettings({ places: { ...state.settings.places, [box.dataset.place as Place]: box.checked } }));
  }
  field.addEventListener('input', showResult); // SD-3
  buttons.forEach((b, i) => b.addEventListener('click', () => { field.value = sampleValues[i]; showResult(); })); // SD-4

  render(first);
  return render;
}
