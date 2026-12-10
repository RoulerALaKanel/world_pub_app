// Turns the `link` stored on a notification into a route the app may open.
// Only in-app paths are accepted: a notification can never open an external address.
const ALLOWED_PREFIXES = ['/orders', '/wallet', '/notifications', '/(tabs)/messages', '/messages', '/transactions', '/invoices'];

export function pushLinkToRoute(link: unknown): string | null {
  if (typeof link !== 'string') return null;
  const path = link.trim();
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('://') || path.includes('..')) return null;
  const ok = ALLOWED_PREFIXES.some((p) => path === p || path.startsWith(p + '/'));
  return ok ? path : null;
}
