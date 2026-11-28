// supabase-js returns the existing channel when a topic name is reused. When a
// screen mounts twice (React strict mode, navigating back) the second .on()
// lands on an already-subscribed channel and throws. A unique suffix per
// mount avoids it; the cleanup still removes the channel it created.
export const channelName = (base: string) => `${base}:${Math.random().toString(36).slice(2, 10)}`;
