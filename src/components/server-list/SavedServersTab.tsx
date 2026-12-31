import { useEffect, useMemo, useState } from "react";
import { useJoinOnlineWarning } from "../../hooks/useJoinOnlineWarning";
import { canLaunchWithoutPlaceId, useStore } from "../../store";
import { useTr } from "../../i18n/text";
import {
  duplicateSavedServerTarget,
  loadSavedServerTargets,
  removeSavedServerTarget,
  subscribeSavedServerTargets,
  upsertSavedServerTarget,
  type SavedServerTarget,
} from "../../serverTargets";
import { Pencil, Plus, Trash2, Link2, MapPinned, Copy, Star, Search } from "lucide-react";

export interface SavedServersTabProps {
  addToast: (msg: string) => void;
}

interface EditorState {
  mode: "create" | "edit";
  targetId?: string;
  name: string;
  placeId: string;
  jobId: string;
  launchData: string;
  category: string;
  favorite: boolean;
}

export function SavedServersTab({ addToast }: SavedServersTabProps) {
  const t = useTr();
  const store = useStore();
  const confirmOnline = useJoinOnlineWarning();
  const [targets, setTargets] = useState<SavedServerTarget[]>(() => loadSavedServerTargets());
  const [selectedId, setSelectedId] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const sync = () => {
      setTargets(loadSavedServerTargets());
    };
    const unsubscribe = subscribeSavedServerTargets(sync);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!targets.length) {
      setSelectedId("");
      return;
    }
    if (!targets.some((target) => target.id === selectedId)) {
      setSelectedId(targets[0].id);
    }
  }, [targets, selectedId]);

  const selected = useMemo(
    () => targets.find((target) => target.id === selectedId) || null,
    [targets, selectedId]
  );

  function applyTarget(target: SavedServerTarget) {
    store.setPlaceId(target.placeId);
    store.setJobId(target.jobId);
    store.setLaunchData(target.launchData);
    setSelectedId(target.id);
    addToast(t("Applied saved target"));
  }

  async function joinTarget(target: SavedServerTarget) {
    const userId = store.selectedAccount?.UserID;
    if (!userId) return addToast(t("Select an account first"));
    const placeId = Number(target.placeId);
    if (!(placeId > 0) && !canLaunchWithoutPlaceId(target.jobId)) {
      return addToast(t("Enter a valid Place ID"));
    }
    if (!(await confirmOnline([userId]))) return;
    setSelectedId(target.id);
    await store.joinServer(userId, { placeId: placeId || 0, jobId: target.jobId, launchData: target.launchData });
  }

  function startCreate() {
    setEditor({
      mode: "create",
      name: "",
      placeId: store.placeId,
      jobId: store.jobId,
      launchData: store.launchData,
      category: "",
      favorite: false,
    });
  }

  function startEdit() {
    if (!selected) {
      return;
    }
    setEditor({
      mode: "edit",
      targetId: selected.id,
      name: selected.name,
      placeId: selected.placeId,
      jobId: selected.jobId,
      launchData: selected.launchData,
      category: selected.category,
      favorite: selected.favorite,
    });
  }

  function handleSaveEditor() {
    if (!editor) {
      return;
    }

    const name = editor.name.trim();
    if (!name) {
      return;
    }

    const next = upsertSavedServerTarget(
      {
        name,
        placeId: editor.placeId,
        jobId: editor.jobId,
        launchData: editor.launchData,
        category: editor.category,
        favorite: editor.favorite,
      },
      editor.mode === "edit" ? editor.targetId : undefined
    );

    setSelectedId(
      editor.mode === "edit"
        ? editor.targetId || next[0]?.id || ""
        : next[0]?.id || ""
    );
    setEditor(null);
    addToast(t(editor.mode === "edit" ? "Updated server target" : "Saved server target"));
  }

  function handleDeleteSelected() {
    if (!selected) {
      return;
    }
    const next = removeSavedServerTarget(selected.id);
    setSelectedId(next[0]?.id || "");
    addToast(t("Deleted server target"));
  }

  function handleDuplicateSelected() {
    if (!selected) return;
    const next = duplicateSavedServerTarget(selected.id);
    setSelectedId(next[0]?.id || "");
    addToast(t("Duplicated server target"));
  }

  function toggleFavorite(target: SavedServerTarget) {
    upsertSavedServerTarget(
      {
        name: target.name,
        placeId: target.placeId,
        jobId: target.jobId,
        launchData: target.launchData,
        category: target.category,
        favorite: !target.favorite,
      },
      target.id
    );
    addToast(t(target.favorite ? "Removed favorite" : "Marked favorite"));
  }

  const visibleTargets = useMemo(() => {
    const query = search.trim().toLowerCase();
    const sorted = [...targets].sort((a, b) => {
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
    if (!query) return sorted;
    return sorted.filter((target) =>
      [target.name, target.category, target.placeId, target.jobId, target.launchData]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(query))
    );
  }, [search, targets]);

  if (targets.length === 0) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-end px-1 pb-3">
          <button
            type="button"
            onClick={startCreate}
            className="theme-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12px]"
          >
            <Plus size={13} strokeWidth={1.8} />
            <span>{t("Save current")}</span>
          </button>
        </div>

        {editor && (
          <div className="mx-1 mb-3 rounded-lg border border-zinc-800/50 bg-zinc-900/40 p-3">
            <div className="grid gap-2 md:grid-cols-2">
              <input
                value={editor.name}
                onChange={(e) => setEditor({ ...editor, name: e.target.value })}
                placeholder={t("Name")}
                className="sidebar-input text-xs"
              />
              <input
                value={editor.category}
                onChange={(e) => setEditor({ ...editor, category: e.target.value })}
                placeholder={t("Folder / Category")}
                className="sidebar-input text-xs"
              />
              <input
                value={editor.placeId}
                onChange={(e) => setEditor({ ...editor, placeId: e.target.value })}
                placeholder={t("Place ID")}
                className="sidebar-input text-xs font-mono"
              />
              <input
                value={editor.jobId}
                onChange={(e) => setEditor({ ...editor, jobId: e.target.value })}
                placeholder={t("Server Link / Job ID")}
                className="sidebar-input text-xs font-mono md:col-span-2"
              />
              <input
                value={editor.launchData}
                onChange={(e) => setEditor({ ...editor, launchData: e.target.value })}
                placeholder={t("Launch Data")}
                className="sidebar-input text-xs md:col-span-2"
              />
            </div>
            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="theme-btn-ghost rounded-lg px-3 py-2 text-[12px]"
              >
                {t("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleSaveEditor}
                className="theme-btn-ghost rounded-lg px-3 py-2 text-[12px]"
              >
                {t("Save")}
              </button>
            </div>
          </div>
        )}

        {!editor && (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-zinc-800/70 bg-zinc-950/30">
            <div className="max-w-sm text-center">
              <div className="text-sm font-semibold text-zinc-200">{t("No saved servers yet")}</div>
              <div className="mt-1 text-[11px] text-zinc-500">
                {t("Create one here or save one from Server Controls.")}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-1 pb-3">
        <div className="text-[11px] text-zinc-500">
          {targets.length} {targets.length === 1 ? t("saved target") : t("saved targets")}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={startCreate}
            className="theme-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12px]"
          >
            <Plus size={13} strokeWidth={1.8} />
            <span>{t("New")}</span>
          </button>
          <button
            type="button"
            onClick={startEdit}
            disabled={!selected}
            className="theme-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12px] disabled:opacity-50"
          >
            <Pencil size={13} strokeWidth={1.8} />
            <span>{t("Update")}</span>
          </button>
          <button
            type="button"
            onClick={handleDuplicateSelected}
            disabled={!selected}
            className="theme-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12px] disabled:opacity-50"
          >
            <Copy size={13} strokeWidth={1.8} />
            <span>{t("Duplicate")}</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteSelected}
            disabled={!selected}
            className="theme-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12px] disabled:opacity-50"
          >
            <Trash2 size={13} strokeWidth={1.8} />
            <span>{t("Delete")}</span>
          </button>
        </div>
      </div>

      {editor && (
        <div className="mx-1 mb-3 rounded-lg border border-zinc-800/50 bg-zinc-900/40 p-3">
          <div className="grid gap-2 md:grid-cols-2">
            <input
              value={editor.name}
              onChange={(e) => setEditor({ ...editor, name: e.target.value })}
              placeholder={t("Name")}
              className="sidebar-input text-xs"
            />
            <input
              value={editor.category}
              onChange={(e) => setEditor({ ...editor, category: e.target.value })}
              placeholder={t("Folder / Category")}
              className="sidebar-input text-xs"
            />
            <input
              value={editor.placeId}
              onChange={(e) => setEditor({ ...editor, placeId: e.target.value })}
              placeholder={t("Place ID")}
              className="sidebar-input text-xs font-mono"
            />
            <input
              value={editor.jobId}
              onChange={(e) => setEditor({ ...editor, jobId: e.target.value })}
              placeholder={t("Server Link / Job ID")}
              className="sidebar-input text-xs font-mono md:col-span-2"
            />
            <input
              value={editor.launchData}
              onChange={(e) => setEditor({ ...editor, launchData: e.target.value })}
              placeholder={t("Launch Data")}
              className="sidebar-input text-xs md:col-span-2"
            />
          </div>
          <label className="mt-2 inline-flex items-center gap-2 text-[11px] text-zinc-400">
            <input
              type="checkbox"
              checked={editor.favorite}
              onChange={(e) => setEditor({ ...editor, favorite: e.target.checked })}
            />
            <span>{t("Favorite target")}</span>
          </label>
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditor(null)}
              className="theme-btn-ghost rounded-lg px-3 py-2 text-[12px]"
            >
              {t("Cancel")}
            </button>
            <button
              type="button"
              onClick={handleSaveEditor}
              className="theme-btn-ghost rounded-lg px-3 py-2 text-[12px]"
            >
              {t("Save")}
            </button>
          </div>
        </div>
      )}

      <div className="mx-1 mb-3 flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={13} strokeWidth={1.8} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search saved servers...")}
            className="w-full rounded-lg border border-zinc-800/50 bg-zinc-900/40 py-2 pl-9 pr-3 text-[12px] text-zinc-300 outline-none transition-colors focus:border-zinc-700"
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="flex flex-col gap-2 px-1">
          {visibleTargets.map((target) => {
            const active = target.id === selectedId;
            const hasJob = target.jobId.trim().length > 0;
            const hasData = target.launchData.trim().length > 0;
            return (
              <div
                key={target.id}
                data-selected={active}
                className={`group flex items-center gap-3 rounded-lg border px-3 py-2 transition-all ${
                  active
                    ? "border-sky-500/35 bg-sky-500/[0.08]"
                    : "border-zinc-800/40 bg-zinc-900/40 hover:bg-zinc-800/50 hover:border-zinc-700/60"
                }`}
              >
                <button
                  type="button"
                  onClick={() => applyTarget(target)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${
                    active ? "bg-sky-500/14 text-sky-300" : "bg-zinc-800 text-zinc-500"
                  }`}>
                    {hasJob ? <Link2 size={15} strokeWidth={1.7} /> : <MapPinned size={15} strokeWidth={1.7} />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <div className="truncate text-[12px] font-medium text-zinc-200">
                        {target.name}
                      </div>
                      {target.favorite && (
                        <span className="text-amber-300">
                          <Star size={11} fill="currentColor" strokeWidth={1.8} />
                        </span>
                      )}
                      {target.category && (
                        <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.14em] text-zinc-400">
                          {target.category}
                        </span>
                      )}

                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-zinc-500">
                      <span className="font-mono">{t("Place ID")} {target.placeId || "-"}</span>
                      {hasJob && <span className="font-mono truncate max-w-[26rem]">{t("Custom server")}</span>}
                      {hasData && <span className="font-mono truncate max-w-[18rem]">{t("Launch data")}</span>}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(target)}
                    className={`shrink-0 rounded-md p-1 transition-colors ${target.favorite ? "text-amber-300 hover:bg-amber-500/10" : "text-zinc-600 hover:bg-zinc-800 hover:text-zinc-300"}`}
                  >
                    <Star size={12} fill={target.favorite ? "currentColor" : "none"} strokeWidth={1.8} />
                  </button>
                  <button className="plain-action" disabled={store.joiningAccounts.size > 0}
                    onClick={() => void joinTarget(target)}>{t("Join")}</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
