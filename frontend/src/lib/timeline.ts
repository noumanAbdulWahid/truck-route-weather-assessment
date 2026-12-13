// Only the truck and forecast controls need every frame.
export function createTimeline(initialHour = 0) {
    let hour = initialHour;
    const listeners = new Set<() => void>();
    return {
        read: () => hour,
        seek: (next: number) => {
            if (next === hour) return;
            hour = next;
            listeners.forEach((notify) => notify());
        },
        subscribe: (notify: () => void) => {
            listeners.add(notify);
            return () => {
                listeners.delete(notify);
            };
        },
    };
}
export type Timeline = ReturnType<typeof createTimeline>;
