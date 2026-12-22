import { describe, expect, it } from 'vitest';
import { serial } from '../src/background/queue';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('serial (WR-6, D-08)', () => {
  it('runs one job at a time, in call order, and a failure does not block the next', async () => {
    const q = serial();
    const log: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const job = (name: string, ms: number, fail = false) => () => (async () => {
      running++; maxRunning = Math.max(maxRunning, running);
      log.push(`start ${name}`);
      await new Promise((r) => setTimeout(r, ms));
      log.push(`end ${name}`);
      running--;
      if (fail) throw new Error(name);
      return name;
    })();
    const a = q(job('a', 15));
    const b = q(job('b', 1, true));
    const c = q(job('c', 1));
    await expect(a).resolves.toBe('a');
    await expect(b).rejects.toThrow('b');
    await expect(c).resolves.toBe('c');
    expect(maxRunning).toBe(1);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  });

  it('two queues made apart do not wait for each other', async () => {
    const q1 = serial();
    const q2 = serial();
    let release!: () => void;
    const slow = q1(() => new Promise<void>((r) => { release = r; }));
    let done = false;
    await q2(async () => { done = true; });
    await tick();
    expect(done).toBe(true);
    release();
    await slow;
  });
});
