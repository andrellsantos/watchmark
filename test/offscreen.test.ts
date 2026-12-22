import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (msg: unknown, sender: unknown, reply: (r: unknown) => void) => boolean | void;
let listeners: Listener[];
let contexts: unknown[];
let createDocument: ReturnType<typeof vi.fn>;
let getContexts: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.resetModules();
  listeners = [];
  contexts = [];
  getContexts = vi.fn(async () => { await Promise.resolve(); return contexts; });
  createDocument = vi.fn(async () => { await Promise.resolve(); contexts = [{}]; });
  vi.stubGlobal('chrome', {
    runtime: { getContexts, onMessage: { addListener: (l: Listener) => listeners.push(l) } },
    offscreen: { createDocument },
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock('../src/shared/handle'); });

describe('ensureOffscreen (FA-3)', () => {
  it('two calls at once create the document once, with the BLOBS reason', async () => {
    const { ensureOffscreen } = await import('../src/background/offscreen');
    await Promise.all([ensureOffscreen(), ensureOffscreen()]);
    expect(createDocument).toHaveBeenCalledTimes(1);
    expect(createDocument).toHaveBeenCalledWith({
      url: 'src/offscreen/offscreen.html', reasons: ['BLOBS'],
      justification: 'Read and write the seen-videos Markdown file the user chose.',
    });
  });
  it('an existing document is reused', async () => {
    contexts = [{}];
    const { ensureOffscreen } = await import('../src/background/offscreen');
    await ensureOffscreen();
    expect(createDocument).not.toHaveBeenCalled();
    expect(getContexts).toHaveBeenCalledWith({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  });
  it('a failure is not kept: the next call tries again', async () => {
    createDocument.mockRejectedValueOnce(new Error('nope'));
    const { ensureOffscreen } = await import('../src/background/offscreen');
    await expect(ensureOffscreen()).rejects.toThrow('nope');
    await ensureOffscreen();
    expect(createDocument).toHaveBeenCalledTimes(2);
  });
});

describe('offscreen message listener', () => {
  async function load(handle: unknown) {
    vi.doMock('../src/shared/handle', () => ({ loadHandle: async () => handle }));
    await import('../src/offscreen/offscreen');
    return listeners[0];
  }
  const ask = (l: Listener, msg: unknown) => new Promise((res) => { l(msg, {}, res); });

  it('ignores messages that are not addressed to the offscreen document', async () => {
    const l = await load(null);
    expect(l({ type: 'hello' }, {}, () => { throw new Error('replied'); })).toBeFalsy();
    expect(l({ target: 'sw', type: 'read' }, {}, () => { throw new Error('replied'); })).toBeFalsy();
  });
  it('answers { state: none } when no handle is stored', async () => {
    const l = await load(null);
    expect(l({ target: 'offscreen', type: 'read' }, {}, () => {})).toBe(true);
    expect(await ask(l, { target: 'offscreen', type: 'read' })).toEqual({ state: 'none' });
    expect(await ask(l, { target: 'offscreen', type: 'edit', action: {} })).toEqual({ state: 'none' });
  });
  it('read: reads the stored handle without ever asking for permission (FA-4)', async () => {
    const request = vi.fn();
    const handle = {
      name: 'seen.md', requestPermission: request,
      queryPermission: async () => 'granted', getFile: async () => new File(['- [x] a'], 'seen.md'),
    };
    const l = await load(handle);
    expect(await ask(l, { target: 'offscreen', type: 'read' })).toEqual({ text: '- [x] a', name: 'seen.md' });
    expect(request).not.toHaveBeenCalled();
  });
  it('a handle that throws gives a state, not an unanswered message', async () => {
    const handle = { name: 'x', queryPermission: async () => { throw Object.assign(new Error('x'), { name: 'SecurityError' }); } };
    const l = await load(handle);
    expect(await ask(l, { target: 'offscreen', type: 'read' })).toEqual({ state: 'expired', name: 'x' });
  });
});
