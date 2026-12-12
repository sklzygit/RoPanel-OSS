export interface SavedServerTarget {
  id: string;
  name: string;
  placeId: string;
  jobId: string;
  launchData: string;
  category: string;
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "ropanel_saved_server_targets";
const TARGETS_UPDATED_EVENT = "ropanel:saved-server-targets-updated";

function emitSavedServerTargetsUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(TARGETS_UPDATED_EVENT));
  }
}

export function loadSavedServerTargets(): SavedServerTarget[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        id: String(item.id || ""),
        name: String(item.name || "Untitled target"),
        placeId: String(item.placeId || ""),
        jobId: String(item.jobId || ""),
        launchData: String(item.launchData || ""),
        category: String(item.category || ""),
        favorite: item.favorite === true,
        createdAt: Number(item.createdAt || Date.now()),
        updatedAt: Number(item.updatedAt || Date.now()),
      }))
      .filter((item) => item.id.length > 0);
  } catch {
    return [];
  }
}

export function saveSavedServerTargets(targets: SavedServerTarget[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(targets));
  emitSavedServerTargetsUpdated();
}

export function upsertSavedServerTarget(
  input: Pick<SavedServerTarget, "name" | "placeId" | "jobId" | "launchData" | "category" | "favorite">,
  existingId?: string
): SavedServerTarget[] {
  const existing = loadSavedServerTargets();
  const now = Date.now();
  const target: SavedServerTarget = {
    id: existingId || `target_${now}`,
    name: input.name.trim() || "Untitled target",
    placeId: input.placeId.trim(),
    jobId: input.jobId.trim(),
    launchData: input.launchData.trim(),
    category: input.category.trim(),
    favorite: input.favorite === true,
    createdAt: existing.find((item) => item.id === existingId)?.createdAt || now,
    updatedAt: now,
  };

  const next = [...existing.filter((item) => item.id !== target.id), target].sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
  saveSavedServerTargets(next);
  return next;
}

export function removeSavedServerTarget(id: string): SavedServerTarget[] {
  const next = loadSavedServerTargets().filter((item) => item.id !== id);
  saveSavedServerTargets(next);
  return next;
}

export function duplicateSavedServerTarget(id: string): SavedServerTarget[] {
  const existing = loadSavedServerTargets();
  const target = existing.find((item) => item.id === id);
  if (!target) {
    return existing;
  }

  return upsertSavedServerTarget({
    name: `${target.name} Copy`,
    placeId: target.placeId,
    jobId: target.jobId,
    launchData: target.launchData,
    category: target.category,
    favorite: target.favorite,
  });
}

export function subscribeSavedServerTargets(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleCustom = () => listener();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      listener();
    }
  };

  window.addEventListener(TARGETS_UPDATED_EVENT, handleCustom);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(TARGETS_UPDATED_EVENT, handleCustom);
    window.removeEventListener("storage", handleStorage);
  };
}
