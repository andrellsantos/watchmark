import { describe, expect, it } from 'vitest';
import { fileState } from '../src/shared/file-errors';
import { editFile, readFile } from '../src/offscreen/file';

// Fake file handle. Like a real disk, an outside edit just replaces `content`.
function fakeHandle(o: { perm?: string; content?: string; getFileError?: string; createWritableError?: string } = {}) {
  const calls = { query: [] as string[], request: 0, getFile: 0, writes: [] as string[] };
  const h = {
    name: 'seen.md',
    content: o.content ?? '',
    calls,
    queryPermission: async ({ mode }: { mode: string }) => { calls.query.push(mode); return o.perm ?? 'granted'; },
    requestPermission: async () => { calls.request++; return 'granted'; },
    getFile: async () => {
      calls.getFile++;
      if (o.getFileError) throw Object.assign(new Error('x'), { name: o.getFileError });
      return new File([h.content], 'seen.md');
    },
    createWritable: async () => {
      if (o.createWritableError) throw Object.assign(new Error('x'), { name: o.createWritableError });
      let pending = '';
      return { write: async (t: string) => { pending = t; calls.writes.push(t); }, close: async () => { h.content = pending; } };
    },
  };
  return h;
}
const asHandle = (h: ReturnType<typeof fakeHandle>) => h as unknown as FileSystemFileHandle;

const mark = { kind: 'mark', video: { id: 'aaaaaaaaaaa', title: 'T' }, ctx: { rule: 'checked', section: '' } } as const;

describe('fileState (FA-7)', () => {
  it.each([
    ['NotFoundError', 'missing'], ['NotReadableError', 'locked'], ['NoModificationAllowedError', 'locked'],
    ['InvalidStateError', 'locked'], ['NotAllowedError', 'expired'], ['SecurityError', 'expired'], ['TypeError', 'error'],
  ])('fileState(%s) = %s', (name, state) => {
    expect(fileState({ name })).toBe(state);
  });
  it('anything that is not an error object is "error"', () => {
    expect(fileState(null)).toBe('error');
    expect(fileState('boom')).toBe('error');
  });
});

describe('readFile', () => {
  it('reads the text and the name after queryPermission', async () => {
    const h = fakeHandle({ content: '- [x] a' });
    expect(await readFile(asHandle(h), 'read')).toEqual({ text: '- [x] a', name: 'seen.md' });
    expect(h.calls.query).toEqual(['read']);
  });
  it('keeps a leading BOM in the text (WR-7)', async () => {
    const h = fakeHandle({ content: '\uFEFF- [x] a' });
    expect(await readFile(asHandle(h), 'read')).toEqual({ text: '\uFEFF- [x] a', name: 'seen.md' });
  });
  it('FA-4: permission "prompt" gives { state: expired } and requestPermission is never called', async () => {
    const h = fakeHandle({ perm: 'prompt' });
    expect(await readFile(asHandle(h), 'read')).toEqual({ state: 'expired' });
    expect(h.calls.request).toBe(0);
    expect(h.calls.getFile).toBe(0);
  });
  it('FA-7: getFile throwing NotFoundError gives { state: missing }', async () => {
    expect(await readFile(asHandle(fakeHandle({ getFileError: 'NotFoundError' })), 'read')).toEqual({ state: 'missing' });
  });
  it('FA-7: a locked file gives { state: locked }', async () => {
    expect(await readFile(asHandle(fakeHandle({ getFileError: 'NotReadableError' })), 'read')).toEqual({ state: 'locked' });
  });
});

describe('editFile', () => {
  it('writes the edited text and returns it with the patches', async () => {
    const h = fakeHandle({ content: '- [ ] [T](https://youtu.be/aaaaaaaaaaa)\r\n' });
    const r = await editFile(asHandle(h), mark);
    expect(r).toMatchObject({ name: 'seen.md', text: '- [x] [T](https://youtu.be/aaaaaaaaaaa)\r\n' });
    expect(h.content).toBe('- [x] [T](https://youtu.be/aaaaaaaaaaa)\r\n');
    expect(h.calls.query).toEqual(['readwrite']);
  });
  it('WR-5/AC-13: reads the text again right before writing and keeps an outside change', async () => {
    const h = fakeHandle({ content: '- a\n' });
    await readFile(asHandle(h), 'read'); // an earlier read: the list the page knows
    h.content = '- a\n- b (added by another app)\n';
    const r = await editFile(asHandle(h), mark);
    expect('text' in r && r.text).toBe('- a\n- b (added by another app)\n- [x] [T](https://www.youtube.com/watch?v=aaaaaaaaaaa)\n');
    expect(h.content).toContain('- b (added by another app)\n');
  });
  it('permission "prompt" gives { state: expired }, writes nothing and never prompts (FA-4)', async () => {
    const h = fakeHandle({ perm: 'prompt', content: 'x' });
    expect(await editFile(asHandle(h), mark)).toEqual({ state: 'expired' });
    expect(h.calls.request).toBe(0);
    expect(h.calls.writes).toEqual([]);
  });
  it('returns the editText error and writes nothing', async () => {
    const h = fakeHandle({ content: '- a\n' });
    const r = await editFile(asHandle(h), { kind: 'unmark', video: { id: 'aaaaaaaaaaa', title: 'T' }, ctx: { rule: 'checked', section: '' } });
    expect(r).toEqual({ text: '- a\n', name: 'seen.md', patches: [] }); // nothing to unmark: no change, no write
    expect(h.calls.writes).toEqual([]);
    const c = await editFile(asHandle(h), { kind: 'patches', patches: [{ op: 'delete', at: 5, line: 'zz', eol: '\n' }] });
    expect(c).toEqual({ error: 'conflict' });
    expect(h.calls.writes).toEqual([]);
  });
  it('FA-7: createWritable on a locked file gives { state: locked }', async () => {
    const h = fakeHandle({ content: '- a\n', createWritableError: 'NoModificationAllowedError' });
    expect(await editFile(asHandle(h), mark)).toEqual({ state: 'locked' });
  });
  it('FA-7: a file deleted before the write gives { state: missing }', async () => {
    expect(await editFile(asHandle(fakeHandle({ getFileError: 'NotFoundError' })), mark)).toEqual({ state: 'missing' });
  });
});
