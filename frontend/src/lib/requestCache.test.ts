import { it, expect, vi, afterEach } from 'vitest';
import { createRequestCache } from './requestCache';

afterEach(() => {
    vi.useRealTimers();
});
it('evicts the least recently read result and expires hot entries', async () => {
    vi.useFakeTimers();
    const read = createRequestCache<number>(2, 100);
    const load = vi.fn(() => Promise.resolve(1));
    const get = (key: string) => read(key, new AbortController().signal, load);
    for (const key of ['a', 'b', 'a', 'c', 'a', 'b']) await get(key);
    expect(load).toHaveBeenCalledTimes(4);
    vi.advanceTimersByTime(100);
    await get('a');
    expect(load).toHaveBeenCalledTimes(5);
});

it('shares concurrent requests without cancelling another reader', async () => {
    const read = createRequestCache<number>(2, 100);
    const load = vi.fn((signal: AbortSignal) =>
        Promise.resolve(signal.aborted ? 0 : 1),
    );
    const first = new AbortController();
    const a = read('a', first.signal, load);
    const b = read('a', new AbortController().signal, load);
    first.abort();
    await expect(a).rejects.toMatchObject({ name: 'AbortError' });
    await expect(b).resolves.toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0][0].aborted).toBe(false);
});

it('discards late responses after the last reader cancels', async () => {
    const read = createRequestCache<number>(2, 100);
    const first = new AbortController();
    const a = read('a', first.signal, () => Promise.resolve(1));
    first.abort();
    const b = read('a', new AbortController().signal, () => Promise.resolve(2));
    await expect(a).rejects.toMatchObject({ name: 'AbortError' });
    await expect(b).resolves.toBe(2);
    await expect(
        read('a', new AbortController().signal, () => Promise.resolve(3)),
    ).resolves.toBe(2);
});
