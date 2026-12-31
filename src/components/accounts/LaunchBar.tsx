import { useEffect, useState } from "react";
import { ChevronDown, Clock, Gamepad2, Play, User, Users, X } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { canLaunchWithoutPlaceId, extractPlaceIdFromLaunchInput, useStore } from "../../store";
import { loadSavedServerTargets, subscribeSavedServerTargets } from "../../serverTargets";
import { useJoinOnlineWarning } from "../../hooks/useJoinOnlineWarning";
import { useTr } from "../../i18n/text";
import { DetailSidebar } from "./DetailSidebar";

export function LaunchBar() {
  const store = useStore();
  const t = useTr();
  const confirmOnline = useJoinOnlineWarning();
  const accounts = store.selectedAccounts;
  const count = accounts.length;
  const single = store.selectedAccount;
  const [friend, setFriend] = useState(false);
  const [targets, setTargets] = useState(loadSavedServerTargets);
  const [saving, setSaving] = useState(false);
  const delay = Number(store.settings?.General?.AccountJoinDelay ?? 8);
  const current = targets.find(target => target.placeId === store.placeId &&
    target.jobId === store.jobId && target.launchData === store.launchData);
  const busy = saving || store.joiningAccounts.size > 0;
  const valid = /^\d+$/.test(store.placeId.trim()) && Number(store.placeId) > 0 || canLaunchWithoutPlaceId(store.jobId);

  useEffect(() => {
    const savedPlace = single?.Fields?.SavedPlaceId;
    const savedJob = single?.Fields?.SavedJobId;
    const savedData = single?.Fields?.SavedLaunchData;
    if (savedPlace || savedJob || savedData) {
      store.setPlaceId(savedPlace || "");
      store.setJobId(savedJob || "");
      store.setLaunchData(savedData || "");
      store.setShuffleJobId(false);
    }
  }, [single?.UserID]);

  useEffect(() => { if (!store.sidebarOpen) setFriend(false); }, [store.sidebarOpen]);
  useEffect(() => subscribeSavedServerTargets(() => setTargets(loadSavedServerTargets())), []);
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector('[aria-modal="true"], .porcelain-prompt')) store.setSidebarOpen(false);
    }
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [store.setSidebarOpen]);

  function showPanel(joinFriend: boolean) {
    setFriend(joinFriend);
    store.setSidebarOpen(true);
  }

  async function saveDelay(value: string) {
    setSaving(true);
    try {
      await invoke("update_setting", { section: "General", key: "AccountJoinDelay", value });
      await store.reloadSettings();
    } catch (error) {
      store.setError(String(error));
    } finally {
      setSaving(false);
    }
  }

  async function launch() {
    if (!valid) {
      showPanel(false);
      return;
    }
    const ids = accounts.map(a => a.UserID);
    if (!(await confirmOnline(ids))) return;
    if (single) await store.joinServer(single.UserID);
    else {
      try {
        await store.launchMultiple(ids);
      } catch (error) {
        store.setError(String(error));
      }
    }
  }

  return (
    <div className="launch-bar" data-tour="launch-sidebar">
      <div className="selection-block">
        <button className="selection-open" title={t("Account details and launch options")} onClick={() => showPanel(false)}>
          <span className="face-stack">
            {accounts.slice(0, 2).map(a => {
              const url = store.avatarUrls.get(a.UserID);
              return url && (!store.hideUsernames || store.showAvatarsWhenHidden)
                ? <img src={url} key={a.UserID} alt=""/> : <User key={a.UserID}/>;
            })}
          </span>
          {t("{{count}} selected", { count })}
        </button>
        <button title={t("Clear selection")} onClick={() => { store.setSidebarOpen(false); store.deselectAll(); }}><X size={19}/></button>
      </div>
      {single && <div className="play-shortcuts">
        <button onClick={() => showPanel(false)}><Gamepad2 size={19}/>{t("Quick Play")}</button>
        <button onClick={() => showPanel(true)}><Users size={18}/>{t("Join friend")}</button>
      </div>}
      <label className="target-picker">
        {!single && t("Saved server")}
        <select aria-label={t("Saved server")} value={current?.id || ""} onChange={e => {
          const target = targets.find(item => item.id === e.target.value);
          if (!target) { store.setServerListOpen(true); return; }
          store.setPlaceId(target.placeId);
          store.setJobId(target.jobId);
          store.setLaunchData(target.launchData);
          store.setShuffleJobId(false);
        }}>
          <option value="" disabled>{single ? t("Saved server") : t("Choose server")}</option>
          {targets.map(target => <option key={target.id} value={target.id}>{target.name}</option>)}
          <option value="browse">{t("Browse servers")}</option>
        </select>
      </label>
      <label className="place-entry">
        {!single && t("Place ID")}
        <input value={store.placeId} aria-label={t("Place ID")} placeholder={canLaunchWithoutPlaceId(store.jobId) ? t("Private server") : t("Place ID or link")}
          onKeyDown={e => { if (e.key === "Enter" && !busy && valid) void launch(); }}
          onChange={e => {
            const value = e.target.value.trim();
            const id = extractPlaceIdFromLaunchInput(value);
            const link = canLaunchWithoutPlaceId(value);
            store.setPlaceId(id ? String(id) : link ? "" : value);
            store.setJobId(link ? value : "");
            store.setLaunchData("");
            store.setShuffleJobId(false);
          }}/>
      </label>
      {!single && <label className="delay-picker">
        <Clock size={19}/>
        <select value={delay} disabled={saving} aria-label={t("Account launch delay")} onChange={e => void saveDelay(e.target.value)}>
          {Array.from(new Set([0, 1, 2, 5, 8, 10, 15, 20, 30, 60, delay])).sort((a,b) => a-b).map(n =>
            <option key={n} value={n}>{t("{{seconds}}s delay", { seconds: n })}</option>)}
        </select>
        <ChevronDown size={16}/>
      </label>}
      <button className="join-button" disabled={busy} onClick={launch}>
        <Play fill="currentColor" size={19}/>
        {busy && !saving ? t("Joining...") : single ? t("Join game") : t("Join all ({{count}})", { count })}
      </button>
      {store.sidebarOpen && <>
      <div className="options-shade" onMouseDown={() => store.setSidebarOpen(false)}/>
      <div className="launch-options" role="dialog" aria-label={t("Launch options")}>
        <button className="close-options" aria-label={t("Close")} onClick={() => store.setSidebarOpen(false)}><X size={20}/></button>
        <DetailSidebar friend={friend} />
      </div>
      </>}
    </div>
  );
}
