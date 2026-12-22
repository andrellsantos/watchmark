// FA-3: one offscreen document, created once. The shared promise covers the getContexts check too, so two quick callers cannot both create it.
let pending: Promise<void> | null = null;

export function ensureOffscreen(): Promise<void> {
  pending ??= (async () => {
    const open = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (open.length) return;
    await chrome.offscreen.createDocument({
      url: 'src/offscreen/offscreen.html',
      reasons: ['BLOBS'], // no reason exists for file access; BLOBS is the closest
      justification: 'Read and write the seen-videos Markdown file the user chose.',
    });
  })().finally(() => { pending = null; });
  return pending;
}
