// The web source address (SF-2). Pure: no Chrome or DOM APIs.

/** An https address, with a github.com `blob` page turned into its raw file. Null for anything else, so nothing but https is ever fetched (SP-1). */
export function toRawUrl(input: string): string | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const m = u.hostname === 'github.com' ? u.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/) : null;
  return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` : u.href;
}
