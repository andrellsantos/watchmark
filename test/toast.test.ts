// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hideToast, showToast } from '../src/content/toast';

const hosts = () => [...document.querySelectorAll('watchmark-toast')] as HTMLElement[];
const box = () => hosts()[0].shadowRoot!.querySelector('[role="status"]') as HTMLElement;
const fire = (el: Element, type: string) => el.dispatchEvent(new Event(type, { bubbles: false }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  hideToast();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the toast (TS-1, TS-2)', () => {
  it('TS-1: one host on the body, role=status, the text, and an Undo button that calls back', () => {
    const onUndo = vi.fn();
    showToast({ text: 'Added to seen-videos.md', undoLabel: 'Undo', onUndo });
    expect(hosts().length).toBe(1);
    expect(hosts()[0].parentElement).toBe(document.body);
    expect(box().textContent).toContain('Added to seen-videos.md');
    const undo = box().querySelector('button')!;
    expect(undo.textContent).toBe('Undo');
    undo.click();
    expect(onUndo).toHaveBeenCalledTimes(1);
    undo.click(); // a second click on a disabled button does nothing
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('TS-1: no Undo button without a callback (an error toast)', () => {
    showToast({ text: "Couldn't write to a.md." });
    expect(box().querySelector('button')).toBeNull();
  });

  it('SP-2: the text is text, never markup', () => {
    showToast({ text: '<img src=x onerror=alert(1)>' });
    expect(box().querySelector('img')).toBeNull();
    expect(box().textContent).toContain('<img');
  });

  it('TS-2: closes at 6000 ms and not before', () => {
    showToast({ text: 'a' });
    vi.advanceTimersByTime(5999);
    expect(hosts().length).toBe(1);
    vi.advanceTimersByTime(1);
    expect(hosts().length).toBe(0);
  });

  it('TS-2: hover pauses the timer, leaving resumes with the time that was left', () => {
    showToast({ text: 'a' });
    vi.advanceTimersByTime(4000);
    fire(box(), 'mouseenter');
    vi.advanceTimersByTime(60000);
    expect(hosts().length).toBe(1);
    fire(box(), 'mouseleave');
    vi.advanceTimersByTime(1999);
    expect(hosts().length).toBe(1);
    vi.advanceTimersByTime(1);
    expect(hosts().length).toBe(0);
  });

  it('TS-2: focus pauses too, and the timer waits for both hover and focus to end', () => {
    showToast({ text: 'a', undoLabel: 'Undo', onUndo: () => {} });
    fire(box(), 'focusin');
    fire(box(), 'mouseenter');
    fire(box(), 'mouseleave');
    vi.advanceTimersByTime(60000);
    expect(hosts().length).toBe(1); // still focused
    fire(box(), 'focusout');
    vi.advanceTimersByTime(6000);
    expect(hosts().length).toBe(0);
  });

  it('TS-2: a new toast replaces the old one and has its own full 6000 ms', () => {
    showToast({ text: 'first' });
    vi.advanceTimersByTime(4000);
    showToast({ text: 'second' });
    expect(hosts().length).toBe(1);
    expect(box().textContent).toContain('second');
    vi.advanceTimersByTime(3000); // 7000 ms after the first, 3000 after the second
    expect(hosts().length).toBe(1);
    vi.advanceTimersByTime(3000);
    expect(hosts().length).toBe(0);
  });

  it('hideToast removes the toast and stops its timer', () => {
    showToast({ text: 'a' });
    hideToast();
    expect(hosts().length).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
