import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// WCAG 2.x relative luminance and contrast ratio (§8.3: text at least 4.5:1).
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

// The tokens come from theme.css itself, so a changed colour is checked and not a copy of it.
const css = readFileSync('src/shared/theme.css', 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))![1];

describe('contrast (§8.3): every text pair the UI uses is at least 4.5:1', () => {
  it('the tokens are read from theme.css', () => {
    expect(token('lime')).toBe('#c8f04a');
    expect(token('ink')).toBe('#15180e');
  });

  it.each([
    ['text', 'ink'], ['text-muted', 'ink'], ['text', 'surface'], ['text-muted', 'surface'], // main and help text on the dark UI
    ['ink', 'lime'], ['ink', 'lime-soft'], // header, primary buttons, selected items, pressed mark button
    ['lime', 'ink'], ['lime', 'surface'], // nav link on ink, popup brand on surface, the toast's Undo
    ['ink', 'header-off'], ['ink', 'text'], // the popup header when off, the light result card
  ])('%s on %s', (fg, bg) => {
    expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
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

  it('non-text: the inactive check #85896F on white and the input border on the page are at least 3:1 (WCAG 1.4.11)', () => {
    expect(ratio('#85896F', '#FFFFFF')).toBeGreaterThanOrEqual(3);
    expect(ratio(token('border'), token('ink'))).toBeGreaterThanOrEqual(3);
  });

  // Known failure, reported to the owner (§16): the placeholder is `--text-muted` at opacity .7 over `surface`.
  it('KNOWN: the field placeholder (text-muted at .7 on surface) is about 4.1:1, under 4.5', () => {
    const mix = (a: string, b: string, o: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * o + parseInt(b.slice(i, i + 2), 16) * (1 - o)).toString(16).padStart(2, '0')).join('');
    expect(readFileSync('src/options/options.css', 'utf8')).toMatch(/\.field::placeholder\s*\{[^}]*opacity:\s*\.7/);
    const r = ratio(mix(token('text-muted'), token('surface'), 0.7), token('surface'));
    expect(r).toBeGreaterThan(4);
    expect(r).toBeLessThan(4.5);
  });
});
