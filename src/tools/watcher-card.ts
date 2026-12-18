/** Fields for the watched-page card: what a line said before, what it says now, and when it was last checked. */
export interface WatcherFields {
  was?: string;
  now?: string;
  changed: boolean;
  lastCheckedAt: string;
}

const MAX = 120;

const lines = (text: string | null | undefined) =>
  (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

const cut = (s: string) => (s.length > MAX ? `${s.slice(0, MAX)}…` : s);

export function buildWatcherFields(input: {
  previous: string | null | undefined;
  current: string | null | undefined;
  changed: boolean;
  checkedAt: string;
}): WatcherFields {
  const out: WatcherFields = { changed: input.changed, lastCheckedAt: input.checkedAt };
  if (!input.changed) return out;

  const before = lines(input.previous);
  const after = lines(input.current);
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  const added = after.filter((l) => !beforeSet.has(l));
  const removed = before.filter((l) => !afterSet.has(l));

  // The first changed line, paired with the line it replaced when there is one.
  const now = added[0];
  const was = removed[0];
  if (was !== undefined) out.was = cut(was);
  if (now !== undefined) out.now = cut(now);
  return out;
}
