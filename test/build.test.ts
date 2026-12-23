import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let out: string;
let src: string;
beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), 'watchmark-content-'));
  execSync(`npx vite build -c vite.content.config.ts --outDir "${out}" --emptyOutDir`, { stdio: 'pipe' });
  src = readFileSync(join(out, 'content.js'), 'utf8');
}, 120_000);
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe('the build script (D-32)', () => {
  it('D-32: npm run build type-checks before the Vite builds', () => {
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts.build).toMatch(/^tsc --noEmit && /);
  });
});

describe('the content script bundle (D-02)', () => {
  it('D-02: dist/content.js is a classic script', () => {
    expect(src.length).toBeGreaterThan(1000);
    expect(src).not.toMatch(/^\s*(import|export)\s/m);
    expect(src).not.toContain('import.meta');
  });
  it('SP-1: it holds no remote URL to load from', () => {
    // example.com: the sample address in the dictionaries' text (urlPlaceholder, errUrlInvalid), never loaded
    expect(src).not.toMatch(/https?:\/\/(?!www\.youtube\.com|www\.w3\.org|example\.com\/)/);
  });
});
