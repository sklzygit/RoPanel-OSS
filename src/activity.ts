export type ActivityKind = "launch" | "join" | "backup";

export interface ActivityEntry {
  id: string;
  at: number;
  kind: ActivityKind;
  userId?: number;
  label: string;
  detail?: string;
}

const KEY = "ropanel_activity";
const EVENT = "ropanel:activity-updated";

export function loadActivity(): ActivityEntry[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(value) ? value.filter((entry) => entry && typeof entry.label === "string") : [];
  } catch { return []; }
}

export function recordActivity(entry: Omit<ActivityEntry, "id" | "at">) {
  const next = [{ ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now() }, ...loadActivity()].slice(0, 200);
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function subscribeActivity(listener: () => void) {
  const onStorage = (event: StorageEvent) => event.key === KEY && listener();
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVENT, listener); window.removeEventListener("storage", onStorage); };
}
