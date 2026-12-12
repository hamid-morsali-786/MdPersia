import { isMarkdownPath } from './documentFormats';
import type { QueueItem } from '../types';

/** Windows paths are case insensitive; a basename is never a document identity. */
export function documentKey(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/$/, '');
  return /^[a-z]:\//i.test(normalized) || normalized.startsWith('//')
    ? normalized.toLowerCase() : normalized;
}

export function filterQueueItems(items: QueueItem[], query: string): QueueItem[] {
  const normalize = (text: string) => text.normalize('NFC').toLowerCase()
    .replace(/\\/g, '/').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
  const needle = normalize(query.trim());
  if (!needle) return items;
  return items.filter(item =>
    normalize(item.name).includes(needle) ||
    normalize(item.path).includes(needle) ||
    normalize(item.relativePath ?? '').includes(needle)
  );
}

export function mergeQueueItems(current: QueueItem[], incoming: QueueItem[]) {
  const items = [...current];
  const positions = new Map(items.map((item, index) => [documentKey(item.path), index]));
  let focusedId: string | null = null;
  let added = 0;
  for (const item of incoming) {
    const key = documentKey(item.path);
    const index = positions.get(key);
    if (index === undefined) {
      const next = { ...item, id: `document:${key}` };
      positions.set(key, items.length);
      items.push(next);
      focusedId = next.id;
      added++;
    } else {
      const previous = items[index];
      items[index] = { ...previous, ...item, id: previous.id,
        status: previous.status, error: previous.error };
      focusedId = previous.id;
    }
  }
  return { items, focusedId, added };
}

export function removeQueueItems(items: QueueItem[], removed: Set<string>, activeId: string | null) {
  const index = items.findIndex(item => item.id === activeId);
  const remaining = items.filter(item => !removed.has(item.id));
  const active = remaining.find(item => item.id === activeId)
    ?? remaining[Math.min(Math.max(0, index), remaining.length - 1)];
  return { items: remaining, activeId: active?.id ?? null };
}

export function linkedLocalPath(source: string, href: string): string | null {
  const target = href.trim();
  if (!target || /^[#?]/.test(target) || target.startsWith('//')) return null;
  const fileUrl = (path: string) => {
    const normalized = path.replace(/\\/g, '/');
    const escaped = normalized.split('/').map((part, index) =>
      index === 0 && /^[a-z]:$/i.test(part) ? part : encodeURIComponent(part)).join('/');
    return normalized.startsWith('//') ? `file:${escaped}` : `file:///${escaped.replace(/^\//, '')}`;
  };
  try {
    const url = new URL(/^[a-z]:[\\/]/i.test(target) ? `file:///${target.replace(/\\/g, '/')}` : target, fileUrl(source));
    if (url.protocol !== 'file:') return null;
    const path = decodeURIComponent(url.pathname);
    if (path.includes('\0')) return null;
    return url.hostname ? `//${url.hostname}${path}` : path.replace(/^\/([a-z]:)/i, '$1');
  } catch { return null; }
}

export function linkedMarkdownPath(source: string, href: string): string | null {
  const path = linkedLocalPath(source, href);
  return path && isMarkdownPath(path) ? path : null;
}
