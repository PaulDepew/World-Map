/**
 * Small conveniences kept in this browser only: how a reader likes the page, and where they stopped.
 * Storage can be missing, full or blocked, and none of that may break the page.
 */
const PREFIX = 'aeterno.';

export function recall(name, fallback) {
  try { return JSON.parse(localStorage.getItem(PREFIX + name)) ?? fallback; } catch { return fallback; }
}

export function remember(name, value) {
  try { localStorage.setItem(PREFIX + name, JSON.stringify(value)); } catch { /* not kept, and nothing depends on it */ }
}

/** Where each story was left: { "story-id": { at: paragraph number, share: 0 to 1 } } */
export const bookmark = {
  all() {
    const saved = recall('bookmarks', {});
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  },
  of(id) {
    const mark = Object.hasOwn(this.all(), id) ? this.all()[id] : null;
    return Number.isInteger(mark?.at) && mark.share > 0.01 && mark.share < 0.98 ? mark : null;
  },
  isRead(id) { return Object.hasOwn(this.all(), id) && this.all()[id]?.share >= 0.98; },
  set(id, at, share) { remember('bookmarks', { ...this.all(), [id]: { at, share: Math.round(share * 1000) / 1000 } }); },
};
