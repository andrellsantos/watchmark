// Video IDs from YouTube links (MD-4). Pure: no Chrome or DOM APIs.

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
// MD-4: 11 ID characters, not followed by another ID character.
const ID_RE = /^[A-Za-z0-9_-]{11}(?![A-Za-z0-9_-])/;

export function videoIdFromUrl(url: string, base = 'https://www.youtube.com'): string | null {
  let u: URL;
  try { u = new URL(url, base); } catch { return null; }
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !HOSTS.has(u.hostname)) return null;
  const [, first, second] = u.pathname.split('/');
  let id: string | null | undefined;
  if (u.hostname === 'youtu.be') id = first;
  else if (first === 'watch') id = u.searchParams.get('v');
  else if (first === 'shorts' || first === 'live' || first === 'embed') id = second;
  return id?.match(ID_RE)?.[0] ?? null;
}

export function findVideoLinks(line: string): { id: string; url: string; start: number; end: number }[] {
  const out: { id: string; url: string; start: number; end: number }[] = [];
  // A candidate stops at the next http(s):// and loses trailing punctuation.
  for (const m of line.matchAll(/https?:\/\/(?:(?!https?:\/\/)[^\s<>()\]])+/g)) {
    const url = m[0].replace(/[.,;:!?*'"]+$/, '');
    const id = videoIdFromUrl(url);
    if (id) out.push({ id, url, start: m.index, end: m.index + url.length });
  }
  return out;
}
