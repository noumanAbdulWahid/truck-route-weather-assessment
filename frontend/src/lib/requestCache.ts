type Pending<T> = {
    controller: AbortController;
    result: Promise<T>;
    readers: number;
};

// Each subscriber can cancel independently. Only the last reader stops the network request.
export function createRequestCache<T>(capacity: number, ttlMs: number) {
    const entries = new Map<string, { value: T; expires: number }>();
    const pending = new Map<string, Pending<T>>();
    return async function read(
        key: string,
        signal: AbortSignal,
        load: (signal: AbortSignal) => Promise<T>,
    ): Promise<T> {
        signal.throwIfAborted();
        const hit = entries.get(key);
        if (hit) {
            entries.delete(key);
            if (hit.expires > Date.now()) {
                entries.set(key, hit);
                return hit.value;
            }
        }
        let current = pending.get(key);
        if (!current) {
            const controller = new AbortController();
            const result = load(controller.signal)
                .then((value) => {
                    controller.signal.throwIfAborted();
                    const oldest = entries.keys().next();
                    if (entries.size >= capacity && !oldest.done)
                        entries.delete(oldest.value);
                    entries.set(key, { value, expires: Date.now() + ttlMs });
                    return value;
                })
                .finally(() => {
                    if (pending.get(key)?.controller === controller)
                        pending.delete(key);
                });
            current = { controller, result, readers: 0 };
            pending.set(key, current);
        }
        const job = current;
        job.readers++;
        return new Promise<T>((resolve, reject) => {
            function cancel() {
                if (--job.readers === 0 && pending.get(key) === job) {
                    pending.delete(key);
                    job.controller.abort();
                }
                reject(new DOMException('Request cancelled', 'AbortError'));
            }
            signal.addEventListener('abort', cancel, { once: true });
            void job.result
                .then(resolve, reject)
                .finally(() => signal.removeEventListener('abort', cancel));
        });
    };
}
