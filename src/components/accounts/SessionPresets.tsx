import { useEffect, useRef, useState } from "react";
import { Bookmark, Play, Plus, Trash2 } from "lucide-react";
import { canLaunchWithoutPlaceId, useStore, type LaunchPreset } from "../../store";
import { useTr } from "../../i18n/text";
import { useConfirm } from "../../hooks/usePrompt";
import { useJoinOnlineWarning } from "../../hooks/useJoinOnlineWarning";
import { loadSavedServerTargets } from "../../serverTargets";

type Preset = LaunchPreset & { name: string; ids: number[] };
const key = "ropanel.session-presets.v1";

function validDestination(placeId: string, jobId: string) {
  return (
    (/^\d+$/.test(placeId) && Number.isSafeInteger(Number(placeId)) && Number(placeId) > 0) ||
    (!placeId && canLaunchWithoutPlaceId(jobId))
  );
}

function load(): Preset[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || "[]");
    return rows.filter(
      (p: Preset) =>
        p &&
        typeof p.name === "string" &&
        p.name.trim() &&
        Array.isArray(p.ids) &&
        p.ids.length &&
        p.ids.every((id) => Number.isSafeInteger(id) && id > 0) &&
        new Set(p.ids).size === p.ids.length &&
        typeof p.jobId === "string" &&
        typeof p.placeId === "string" &&
        typeof p.launchData === "string" &&
        validDestination(p.placeId, p.jobId) &&
        Number.isSafeInteger(p.delay) &&
        p.delay >= 0,
    );
  } catch {
    return [];
  }
}

export function SessionPresets() {
  const store = useStore();
  const t = useTr();
  const confirm = useConfirm();
  const confirmOnline = useJoinOnlineWarning();
  const [presets, setPresets] = useState(load);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const ids = store.selectedAccounts.map((a) => a.UserID);
  const placeId = store.placeId.trim();
  const jobId = store.shuffleJobId ? "" : store.jobId.trim();
  const configuredDelay = Number(store.settings?.General?.AccountJoinDelay ?? 8);
  const delay = Number.isSafeInteger(configuredDelay) && configuredDelay >= 0 ? configuredDelay : 8;
  const ready = ids.length > 0 && validDestination(placeId, jobId);
  const targets = open ? loadSavedServerTargets() : [];

  useEffect(() => {
    if (!open) return;
    function dismiss(e: MouseEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    function keydown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("keydown", keydown);
    };
  }, [open]);

  function persist(rows: Preset[]) {
    try {
      localStorage.setItem(key, JSON.stringify(rows));
      setPresets(rows);
      return true;
    } catch {
      store.setError(t("Could not save presets on this device."));
      return false;
    }
  }

  async function save() {
    if (!ready || !name.trim()) return;
    const preset = { name: name.trim(), ids, placeId, jobId, delay, launchData: store.launchData };
    const existing = presets.find((p) => p.name.toLowerCase() === preset.name.toLowerCase());
    if (existing && !(await confirm(t("Replace this preset with the current selection?")))) return;
    if (persist([preset, ...presets.filter((p) => p !== existing)])) {
      setName("");
      store.addToast(t("Preset saved"));
    }
  }

  async function play(p: Preset) {
    if (pending || store.joiningAccounts.size) return;
    setPending(true);
    setOpen(false);
    try {
      if (!(await confirmOnline(p.ids))) return;
      store.setSelectedIds(new Set(p.ids));
      store.setPlaceId(p.placeId);
      store.setJobId(p.jobId);
      store.setLaunchData(p.launchData);
      store.setShuffleJobId(false);
      if (p.ids.length === 1)
        await store.joinServer(p.ids[0], {
          placeId: Number(p.placeId),
          jobId: p.jobId,
          launchData: p.launchData,
        });
      else await store.launchMultiple(p.ids, p);
    } catch (e) {
      store.setError(String(e));
    } finally {
      setPending(false);
    }
  }

  function destination(p: LaunchPreset) {
    return (
      targets.find((s) => s.placeId === p.placeId && s.jobId === p.jobId && s.launchData === p.launchData)
        ?.name || (p.jobId ? t("Specific server") : t("Place {{id}}", { id: p.placeId }))
    );
  }

  return (
    <div className="relative" ref={root}>
      <button className="filter-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bookmark size={17} />
        {t("Presets")}
      </button>
      {open && (
        <div className="menu-surface preset-menu" role="dialog" aria-label={t("Session presets")}>
          <h2>{t("Session presets")}</h2>
          {presets.map((p) => {
            const members = p.ids.map((id) => store.accounts.find((a) => a.UserID === id));
            const missing = members.some((a) => !a);
            return (
              <div className="preset-row" key={p.name}>
                <div>
                  <strong>{p.name}</strong>
                  <small>
                    {destination(p)} &middot;{" "}
                    {p.ids.length > 1 && t("{{seconds}}s delay", { seconds: p.delay })}{" "}
                    {p.ids.length === 1 && t("1 account")}
                  </small>
                  <small>
                    {missing
                      ? t("Account missing. Save again to replace.")
                      : store.hideUsernames
                        ? t("{{count}} selected", { count: p.ids.length })
                        : members.map((a) => a?.Alias || a?.Username).join(", ")}
                  </small>
                </div>
                <button
                  className="blue-action"
                  disabled={missing || pending || !!store.joiningAccounts.size}
                  onClick={() => void play(p)}
                >
                  <Play size={13} fill="currentColor" />
                  {t("Join")}
                </button>
                <button
                  className="remove-preset"
                  aria-label={t("Delete {{name}}", { name: p.name })}
                  onClick={async () => {
                    if (await confirm(t("Delete preset {{name}}?", { name: p.name }), true))
                      persist(presets.filter((item) => item !== p));
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
          {ready ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <small>
                {t("{{count}} selected", { count: ids.length })} &middot;{" "}
                {destination({ placeId, jobId, launchData: store.launchData, delay })}
              </small>
              <div>
                <input
                  className="theme-input"
                  placeholder={t("Preset name")}
                  aria-label={t("Preset name")}
                  maxLength={50}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button className="ink-action" disabled={!name.trim()}>
                  <Plus size={15} />
                  {t("Save")}
                </button>
              </div>
              <small>{t("Saves accounts, destination and delay on this device.")}</small>
            </form>
          ) : (
            <p>{t("Select accounts and enter a place ID or choose a saved server to create a preset.")}</p>
          )}
        </div>
      )}
    </div>
  );
}
