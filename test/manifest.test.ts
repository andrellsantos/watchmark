import { existsSync, globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
const messages = JSON.parse(readFileSync('public/_locales/en/messages.json', 'utf8'));
const messagesPt = JSON.parse(readFileSync('public/_locales/pt_BR/messages.json', 'utf8'));

describe('manifest (§9.2, NM-1)', () => {
  it('declares exactly the permissions of §9.2', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.minimum_chrome_version).toBe('122');
    expect([...manifest.permissions].sort()).toEqual(['alarms', 'offscreen', 'storage']);
    expect(manifest.host_permissions).toEqual(['https://www.youtube.com/*']);
    expect(manifest.optional_host_permissions).toEqual(['https://*/*']);
    expect(manifest.content_scripts).toEqual([{ matches: ['https://www.youtube.com/*'], js: ['content.js'], run_at: 'document_idle' }]);
    expect(manifest.default_locale).toBe('en');
    expect(manifest.name).toBe('__MSG_extName__');
    expect(messages.extName.message).toBe('Watchmark'); // NM-1
  });

  it('declares the icon at 16/32/48/128 and every file is a real PNG of that width (§8.2)', () => {
    for (const set of [manifest.icons, manifest.action.default_icon]) {
      expect(Object.keys(set).sort()).toEqual(['128', '16', '32', '48']);
      for (const [size, path] of Object.entries<string>(set)) {
        expect(existsSync(`public/${path}`), path).toBe(true);
        const png = readFileSync(`public/${path}`);
        expect([...png.subarray(1, 4)]).toEqual([80, 78, 71]); // "PNG"
        expect(png.readUInt32BE(16)).toBe(Number(size)); // IHDR width
      }
    }
  });

  it('bundles fonts with their licenses and loads nothing remote (§8.2, SP-1)', () => {
    for (const f of ['schibsted-grotesk-latin-wght-normal', 'jetbrains-mono-latin-400-normal', 'jetbrains-mono-latin-500-normal']) {
      expect(readFileSync(`public/fonts/${f}.woff2`).subarray(0, 4).toString(), f).toBe('wOF2');
    }
    expect(existsSync('public/fonts/OFL-SchibstedGrotesk.txt') && existsSync('public/fonts/OFL-JetBrainsMono.txt')).toBe(true);
    // Only loading contexts: inline SVG may carry xmlns="http://www.w3.org/2000/svg".
    const files = [...globSync('src/**/*.html'), ...globSync('src/**/*.css')];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/(?:src|href)=["']https?:/);
      expect(text, file).not.toMatch(/url\(\s*["']?https?:/);
    }
  });

  it('LG-4: _locales en and pt_BR hold only the name and the description', () => {
    for (const m of [messages, messagesPt]) {
      expect(Object.keys(m).sort()).toEqual(['extDescription', 'extName']);
      expect(m.extName.message).toBe('Watchmark'); // NM-1
    }
    expect(messages.extDescription.message).toBe('Mark seen videos');
    expect(messagesPt.extDescription.message).toBe('Marcar vídeos já vistos');
  });
});
