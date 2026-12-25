import { isUrlAllowed } from "../core/policy.js";
import { listName, type ListStore } from "../core/lists.js";

export class GoogleTasksError extends Error {
  constructor(readonly status: number) {
    super(`Google Tasks answered ${status}`);
  }
}

const BASE = "https://tasks.googleapis.com/tasks/v1";

/** The person's lists, kept in Google Tasks: they show in Gmail, Calendar and the Tasks app. */
export function googleLists(token: string): ListStore {
  const call = async <T>(path: string, method = "GET", body?: object): Promise<T> => {
    const url = `${BASE}${path}`;
    if (!isUrlAllowed(url).allowed) throw new GoogleTasksError(0);
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8_000),
      redirect: "manual",
    });
    if (!res.ok) throw new GoogleTasksError(res.status);
    return (await res.json()) as T;
  };
  let known: Array<{ id: string; title: string }> | null = null;
  const lists = async () => (known ??= (await call<{ items?: Array<{ id: string; title: string }> }>("/users/@me/lists?maxResults=100")).items ?? []);
  /** "to-do" is the list Google makes for everyone, unless they have one by that name. */
  const idOf = async (list: string) => (await lists()).find((l) => listName(l.title.replace(/\s*list$/i, "")) === list)?.id ?? (list === "to-do" ? "@default" : null);

  return {
    where: "Google Tasks",
    all: async () => (await lists()).map((l) => ({ list: l.title })),
    items: async (list) => {
      const id = await idOf(list);
      if (!id) return [];
      const out = await call<{ items?: Array<{ id: string; title?: string }> }>(`/lists/${encodeURIComponent(id)}/tasks?showCompleted=false&maxResults=100`);
      return (out.items ?? []).filter((t) => t.title?.trim()).map((t) => ({ id: t.id, text: t.title!.trim() }));
    },
    add: async (list, items) => {
      let id = await idOf(list);
      if (!id) {
        const made = await call<{ id: string; title: string }>("/users/@me/lists", "POST", { title: list[0].toUpperCase() + list.slice(1) });
        known?.push(made);
        id = made.id;
      }
      // Google puts each new task on top, so the last one goes first.
      for (const title of [...items].reverse()) await call(`/lists/${encodeURIComponent(id)}/tasks`, "POST", { title });
    },
    // Ticked off, not deleted: it stays under Completed in Google Tasks.
    remove: async (list, ids) => {
      const id = await idOf(list);
      for (const task of id ? ids : []) await call(`/lists/${encodeURIComponent(id!)}/tasks/${encodeURIComponent(task)}`, "PATCH", { status: "completed" });
    },
  };
}
