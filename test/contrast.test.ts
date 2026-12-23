import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// WCAG 2.x relative luminance and contrast ratio (§8.6: text at least 4.5:1).
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

// The tokens come from theme.css itself, so a changed colour is checked and not a copy of it.
const css = readFileSync('src/shared/theme.css', 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))![1];
const sheets = ['src/shared/theme.css', 'src/popup/popup.css', 'src/options/options.css'];

describe('contrast (§8.4, §8.6): every text pair the UI uses is at least 4.5:1', () => {
  it('the ten §8.4 tokens are read from theme.css, with their exact values', () => {
    const want: Record<string, string> = { white: '#ffffff', ink: '#15180e', muted: '#5c6150', lime: '#c8f04a', 'lime-soft': '#ddf58f', surface: '#f4f5ef', 'language-track': '#e9ece0', line: '#e1e4d8', border: '#c3c7b6', 'field-border': '#85896f' };
    for (const [name, value] of Object.entries(want)) expect(token(name).toLowerCase(), name).toBe(value);
  });

  it.each([
    ['ink', 'white'], ['ink', 'surface'], ['ink', 'language-track'], ['ink', 'lime'], ['ink', 'lime-soft'], // text, selected option, main button, pill
    ['muted', 'white'], ['muted', 'surface'], // help text, inactive tabs, placeholders
  ])('%s on %s', (fg, bg) => {
    const r = ratio(token(fg), token(bg));
    console.log(`contrast ${fg} on ${bg}: ${r.toFixed(2)}`);
    expect(r).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['#C8F04A', '#FF9A3D', '#FF6FB5', '#FFFFFF'])('ink on the badge color %s', (bg) => {
    expect(ratio('#15180E', bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('the dimmed title #5C6150 on white (light YouTube)', () => {
    expect(ratio('#5C6150', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });

  it('the dimmed title #B2B8A2 on YouTube dark #0F0F0F', () => {
    expect(ratio('#B2B8A2', '#0F0F0F')).toBeGreaterThanOrEqual(4.5);
  });

  it('non-text: the field border and the inactive check #85896F on white are at least 3:1 (WCAG 1.4.11)', () => {
    const r = ratio(token('field-border'), token('white'));
    console.log(`contrast field-border on white: ${r.toFixed(2)}`);
    expect(r).toBeGreaterThanOrEqual(3);
    expect(ratio('#85896F', '#FFFFFF')).toBeGreaterThanOrEqual(3);
  });

  it('placeholders are `muted` on white at full opacity (the 0.1.0 known failure is closed)', () => {
    const rule = css.match(/\.field::placeholder\s*\{([^}]*)\}/)![1];
    expect(rule).toMatch(/color:\s*var\(--muted\)/);
    expect(rule).not.toMatch(/opacity/);
    expect(ratio(token('muted'), token('white'))).toBeGreaterThanOrEqual(4.5);
  });

  it('lime is never a text color or a thin icon on white (§8.4)', () => {
    for (const f of sheets) expect(readFileSync(f, 'utf8'), f).not.toMatch(/(?<![-\w])color\s*:\s*var\(--lime\)/);
  });

  it('the dark tokens of 0.1.0 are gone from the extension pages', () => {
    for (const f of sheets) expect(readFileSync(f, 'utf8'), f).not.toMatch(/--(text|text-muted|switch-off|header-off)\b/);
  });
});
