// Saved values. Some browsers block storage (private windows, strict settings); the game still plays, it just doesn't remember.
export function load(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
export function store(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* not remembered */ } }
