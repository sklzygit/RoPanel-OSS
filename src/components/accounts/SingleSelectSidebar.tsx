import { followFriend } from "../../followFriend";
import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { canLaunchWithoutPlaceId, useStore } from "../../store";
import { useConfirm, usePrompt } from "../../hooks/usePrompt";
import { useJoinOnlineWarning } from "../../hooks/useJoinOnlineWarning";
import { QuickPlay } from "./QuickPlay";
import { SidebarSection } from "./SidebarSection";
import { ArgumentsForm } from "../dialogs/ArgumentsForm";
import { Tooltip } from "../ui/Tooltip";
import { Select } from "../ui/Select";
import { RecentGamesPopover } from "../server-list/RecentGamesPopover";
import {
  loadSavedServerTargets,
  subscribeSavedServerTargets,
  type SavedServerTarget,
} from "../../serverTargets";
import { tr, useTr } from "../../i18n/text";
import { loadActivity, subscribeActivity } from "../../activity";
import { User, Shuffle, Save, Settings, History, Package, Clock } from "lucide-react";

function chipMaskName(name: string, previewLetters: number): string {
  if (previewLetters > 0 && previewLetters < name.length) {
    return name.slice(0, previewLetters) + "********";
  }
  return "************";
}

export function SingleSelectSidebar({ friend = false }: { friend?: boolean }) {
  const t = useTr();
  const store = useStore();
  const confirm = useConfirm();
  const prompt = usePrompt();
  const confirmJoinOnline = useJoinOnlineWarning();
  const account = store.selectedAccount!;
  const [alias, setAlias] = useState(account.Alias);
  const [description, setDescription] = useState(account.Description);
  const [role, setRole] = useState("");
  const [profileColor, setProfileColor] = useState("#38bdf8");
  const [activity, setActivity] = useState(() => loadActivity());
  const [robux, setRobux] = useState<number | null>(null);
  const [following, setFollowing] = useState(false);
  const [tab, setTab] = useState("Play");
  const [argsOpen, setArgsOpen] = useState(false);
  const [recentsOpen, setRecentsOpen] = useState(false);
  const [installedVersions, setInstalledVersions] = useState<
    { channel: string; versionHash: string; displayVersion: string | null; userLabel: string | null }[]
  >([]);
  const [savedTargets, setSavedTargets] = useState<SavedServerTarget[]>(() => loadSavedServerTargets());
  const argsRef = useRef<HTMLButtonElement>(null);
  const recentsRef = useRef<HTMLButtonElement>(null);
  const maxRecent = parseInt(store.settings?.General?.MaxRecentGames || "8") || 8;

  useEffect(() => {
    setAlias(account.Alias);
    setDescription(account.Description);
    setRole(account.Fields?.Role || "");
    setProfileColor(account.Fields?.ProfileColor || "#38bdf8");
  }, [account.UserID, account.Alias, account.Description, account.Fields?.Role, account.Fields?.ProfileColor]);

  useEffect(() => {
    setRobux(null);

    invoke<number>("get_robux", { userId: account.UserID })
      .then(setRobux)
      .catch(() => {});

    invoke<typeof installedVersions>("versions_list_installed")
      .then((list) => setInstalledVersions(list))
      .catch(() => {});
  }, [account.UserID]);

  useEffect(() => subscribeActivity(() => setActivity(loadActivity())), []);

  useEffect(() => {
    const unlisten = listen<{ stage: string }>("version-install-progress", (e) => {
      if (e.payload.stage === "ready") {
        invoke<typeof installedVersions>("versions_list_installed")
          .then((list) => setInstalledVersions(list))
          .catch(() => {});
      }
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    const sync = () => setSavedTargets(loadSavedServerTargets());
    const unsubscribe = subscribeSavedServerTargets(sync);
    return unsubscribe;
  }, []);

  const savedTargetId = savedTargets.find(target =>
    target.placeId === store.placeId && target.jobId === store.jobId && target.launchData === store.launchData
  )?.id ?? "";

  const profileChanged = role.trim() !== (account.Fields?.Role || "") ||
    profileColor !== (account.Fields?.ProfileColor || "#38bdf8");
  const changed = profileChanged || alias !== account.Alias || description !== account.Description;
  const [savingProfile, setSavingProfile] = useState(false);

  async function saveProfile() {
    if (!changed || savingProfile) return;
    setSavingProfile(true);
    try {
      await store.updateAccountWithUndo({
        ...account, Alias: alias.slice(0, 30), Description: description,
        Fields: profileChanged ? { ...account.Fields, Role: role.trim().slice(0, 30), ProfileColor: profileColor } : account.Fields,
      }, tr("Account profile updated"));
    } catch (error) {
      store.setError(String(error));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSavePlace() {
    const fields = { ...account.Fields, SavedPlaceId: store.placeId, SavedJobId: store.jobId, SavedLaunchData: store.launchData };
    await store.updateAccountWithUndo({ ...account, Fields: fields }, tr("Place saved to account"));
  }

  async function handleJoin(gameId?: number) {
    if (!(await confirmJoinOnline([account.UserID]))) return;
    await store.joinServer(account.UserID, gameId ? { placeId: gameId } : undefined);
  }

  async function handleFollow(followUser: string) {
    if (following || !followUser || !(await confirmJoinOnline([account.UserID]))) return;
    setFollowing(true);
    try {
      const user = await invoke<{ id: number }>("lookup_user", { username: followUser.trim() });
      const presence = await invoke<{ userPresenceType?: number; user_presence_type?: number }[]>("get_presence", {
        userIds: [user.id],
      }).catch(() => null);
      const followPresenceType = presence?.[0]?.userPresenceType ?? presence?.[0]?.user_presence_type;
      if (followPresenceType !== 2) {
        if (!(await confirm(tr("Could not confirm that {{name}} is in a game. Try joining anyway?", { name: followUser })))) return;
      }
      await followFriend(account.UserID, user.id);
      store.addToast(tr("Following {{name}}...", { name: followUser }));
    } catch (e) {
      store.addToast(tr("Follow failed: {{error}}", { error: String(e) }));
    } finally {
      setFollowing(false);
    }
  }

  async function handleJoinGroup() {
    const input = await prompt(tr("Group ID:"));
    if (!input) return;
    const groupId = parseInt(input.trim(), 10);
    if (!Number.isFinite(groupId) || groupId <= 0) {
      store.addToast(tr("Invalid group ID"));
      return;
    }
    try {
      await invoke("join_group", { userId: account.UserID, groupId });
      store.addToast(tr("Joined group {{groupId}}", { groupId }));
    } catch (e) {
      store.addToast(tr("Join group failed: {{error}}", { error: String(e) }));
    }
  }

  function handleApplySavedTarget(targetId: string) {

    const target = savedTargets.find((item) => item.id === targetId);
    if (!target) {
      return;
    }
    store.setPlaceId(target.placeId);
    store.setJobId(target.jobId);
    store.setLaunchData(target.launchData);
    store.addToast(tr("Applied saved target"));
  }

  const avatarUrl = store.avatarUrls.get(account.UserID);
  const rawName = account.Alias || account.Username;
  const displayName = store.hideUsernames ? chipMaskName(rawName, store.hiddenNameLetters) : rawName;
  const hideAvatar = store.hideUsernames && !store.showAvatarsWhenHidden;
  const presenceType = store.presenceByUserId.get(account.UserID) ?? 0;
  const isJoining = store.joiningAccounts.has(account.UserID);
  const hasLaunchTarget =
    (Number.isFinite(Number.parseInt(store.placeId.trim(), 10)) &&
      Number.parseInt(store.placeId.trim(), 10) > 0) ||
    canLaunchWithoutPlaceId(store.jobId);
  const bottingActive = store.bottingStatus?.active === true;
  const alreadyInBotting = !!store.bottingStatus?.userIds?.includes(account.UserID);
  const presenceMeta =
    presenceType === 3
      ? { label: t("In Studio"), dot: "bg-violet-500", dotStyle: undefined as React.CSSProperties | undefined, text: "text-violet-400" }
      : presenceType >= 2
      ? { label: t("In Game"), dot: "bg-emerald-500", dotStyle: undefined as React.CSSProperties | undefined, text: "text-emerald-400" }
      : presenceType === 1
        ? { label: t("Online"), dot: "bg-sky-500", dotStyle: undefined as React.CSSProperties | undefined, text: "text-sky-400" }
        : { label: t("Offline"), dot: "", dotStyle: { backgroundColor: "var(--panel-muted)" }, text: "theme-muted" };

  return (
    <div  className="sidebar-shell w-[360px] flex flex-col shrink-0 animate-slide-right">
      <div className="sidebar-hero profile-header">

        <div className="flex items-center gap-3">
          {hideAvatar ? (
            <div className="theme-avatar w-12 h-12 rounded-full bg-[var(--panel-soft)] flex items-center justify-center theme-muted">
              <User size={20} strokeWidth={1.5} />
            </div>
          ) : avatarUrl ? (
            <img src={avatarUrl} alt="" className="theme-avatar w-12 h-12 rounded-full bg-[var(--panel-soft)]" />
          ) : (
            <div className="theme-avatar w-12 h-12 rounded-full bg-[var(--panel-soft)] flex items-center justify-center theme-muted text-lg font-medium">
              {(account.Username || "?").charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="profile-name truncate">
                {displayName}
              </div>
              {store.settings?.General?.ShowPresence === "true" && (
                <div className={`inline-flex items-center gap-1 text-[10px] ${presenceMeta.text}`}>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${presenceMeta.dot} ${presenceType >= 1 ? "animate-pulse" : ""}`}
                    style={presenceMeta.dotStyle}
                  />
                  <span>{presenceMeta.label}</span>
                </div>
              )}
            </div>
            {account.Alias && !store.hideUsernames && (
              <div className="text-xs theme-muted truncate">@{account.Username}</div>
            )}
            <div className="text-[11px] theme-muted font-mono">
              {store.hideUsernames ? t("ID: ********") : t("ID: {{id}}", { id: account.UserID })}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 mt-4 text-xs">
          {robux !== null && (
            <div className="flex items-center gap-1 theme-muted">
              <span className="text-amber-500">R$</span>
              <span className="font-mono">
                {store.hideUsernames && store.hideRobuxWhenHidden ? "****" : robux.toLocaleString()}
              </span>
            </div>
          )}
          <div className={`${account.Valid ? "text-emerald-500" : "text-red-400"}`}>
            {account.Valid ? t("Valid") : t("Invalid")}
          </div>
        </div>
      </div>

      <div className="profile-tabs">
        {["Play", "Details", "Activity"].map(label => (
          <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>{t(label)}</button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4" key={tab}>
        {tab === "Details" &&
        <div className="profile-editor">
          <form onSubmit={e=>{e.preventDefault();void saveProfile();}}>
            <label>{t("Alias")}
              <input value={alias} onChange={e=>setAlias(e.target.value)} maxLength={30}
                placeholder={t("Optional nickname")} className="sidebar-input" />
            </label>
            <label>{t("Description")}
              <textarea value={description} onChange={e=>setDescription(e.target.value)}
                rows={3} className="sidebar-input resize-none" placeholder={t("Add a note")} />
            </label>
            <div className="profile-fields">
              <label>{t("Profile")}
                <input list="profile-roles" value={role} maxLength={30} className="sidebar-input"
                  onChange={e=>setRole(e.target.value)} placeholder={t("Choose or type a profile")} />
              </label>
              <datalist id="profile-roles">
                {["Main", "Alt", "Farming", "Trading", "Testing", "Private"].map(value =>
                  <option key={value} value={value}>{t(value)}</option>)}
              </datalist>
              <label>{t("Color")}
                <input type="color" value={profileColor} onChange={e=>setProfileColor(e.target.value)} />
              </label>
            </div>
            <button className="blue-action" disabled={!changed || savingProfile}>{t("Save changes")}</button>
          </form>
        </div>}
        {tab === "Activity" && <div className="profile-activity">
          <div className="flex flex-col gap-2">
            {activity.filter((item) => item.userId === account.UserID).slice(0, 5).map((item) => (
              <div key={item.id} className="flex gap-2 text-[11px] theme-muted"><Clock size={12} className="mt-0.5 shrink-0"/><div><div className="text-[var(--panel-fg)]">{item.label}</div><div>{new Date(item.at).toLocaleString()}{item.detail ? ` · ${item.detail}` : ""}</div></div></div>
            ))}
            {activity.filter((item) => item.userId === account.UserID).length === 0 && <div className="text-[11px] theme-muted">{t("No recorded activity yet")}</div>}
          </div>
        </div>}
        {tab === "Play" && <>
        <QuickPlay initialFriend={friend} busy={following || isJoining} join={handleJoin} follow={handleFollow} />
        <details className="server-options" open={!!store.jobId && !friend}>
          <summary>{t("Server controls")}</summary>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <label className="theme-label text-[10px] w-10 shrink-0">{t("Saved")}</label>
              <Select
                value={savedTargetId}
                options={[
                  { value: "", label: savedTargets.length ? t("Choose target") : t("No saved servers") },
                  ...savedTargets.map((target) => ({
                    value: target.id,
                    label: `${target.favorite ? "★ " : ""}${target.category ? `[${target.category}] ` : ""}${target.name}`,
                  })),
                ]}
                onChange={(value) => {
                  if (value) handleApplySavedTarget(value);
                }}
                className="flex-1"
                disabled={savedTargets.length === 0}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label className="theme-label text-[10px] w-10 shrink-0">{t("Place")}</label>
              <input
                value={store.placeId}
                onChange={(e) => store.setPlaceId(e.target.value)}
                placeholder={t("Place ID")}
                className="sidebar-input flex-1 font-mono text-xs"
              />
              <Tooltip content={t("Recent games")}>
                <button
                  ref={recentsRef}
                  onClick={() => setRecentsOpen((v) => !v)}
                  className="theme-muted p-1 rounded hover:text-[var(--panel-fg)]"
                >
                  <History size={14} strokeWidth={1.5} />
                </button>
              </Tooltip>
              <RecentGamesPopover
                open={recentsOpen}
                onClose={() => setRecentsOpen(false)}
                anchorRef={recentsRef}
                userId={account.UserID}
                maxRecent={maxRecent}
                onSelect={(placeId) => {
                  store.setJobId("");
                  store.setLaunchData("");
                  store.setPlaceId(String(placeId));
                }}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label className="theme-label text-[10px] w-10 shrink-0">{t("Job")}</label>
              <input
                value={store.jobId}
                onChange={(e) => store.setJobId(e.target.value)}
                placeholder={t("Job ID")}
                className={`sidebar-input flex-1 font-mono text-xs ${
                  store.shuffleJobId && canLaunchWithoutPlaceId(store.jobId) ? "opacity-60" : ""
                }`}
              />
              <Tooltip content={t("Shuffle Job ID")}>
                <button
                  onClick={() => store.setShuffleJobId(!store.shuffleJobId)}
                  className={`p-1 rounded text-xs ${
                    store.shuffleJobId
                      ? "text-emerald-400 bg-emerald-500/10"
                      : "theme-muted hover:text-[var(--panel-fg)]"
                  }`}
                >
                  <Shuffle size={14} strokeWidth={1.5} />
                </button>
              </Tooltip>
            </div>
            {store.shuffleJobId && canLaunchWithoutPlaceId(store.jobId) && (
              <div className="pl-[2.7rem] text-[10px] text-amber-300/85">
                Private server link kept, but shuffle will join a random public server for this place.
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <label className="theme-label text-[10px] w-10 shrink-0">{t("Data")}</label>
              <input
                value={store.launchData}
                onChange={(e) => store.setLaunchData(e.target.value)}
                placeholder={t("Launch Data")}
                className="sidebar-input flex-1 text-xs"
              />
              <Tooltip content={t("Save to account")}>
                <button
                  onClick={handleSavePlace}
                  className="theme-muted p-1 rounded hover:text-[var(--panel-fg)]"
                >
                  <Save size={14} strokeWidth={1.5} />
                </button>
              </Tooltip>
            </div>
          </div>
          <div className="flex items-center gap-1.5 mt-2 relative">
            <button
              onClick={() => void handleJoin()}
              disabled={following || isJoining || !hasLaunchTarget}
              className="sidebar-btn sidebar-primary-btn flex-1 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isJoining ? t("Joining...") : t("Join Server")}
            </button>
            <Tooltip content={t("Launch Arguments")}>
              <button
                ref={argsRef}
                onClick={() => setArgsOpen(!argsOpen)}
                className="theme-btn-ghost p-1.5 rounded-lg transition-colors"
              >
                <Settings size={14} strokeWidth={1.5} />
              </button>
            </Tooltip>
            <ArgumentsForm open={argsOpen} onClose={() => setArgsOpen(false)} anchorRef={argsRef} />
          </div>
          {isJoining && (
            <div className="theme-accent mt-1.5 inline-flex items-center gap-2 text-[11px] animate-fade-in">
              <span className="w-2.5 h-2.5 border border-[var(--accent-color)] border-t-transparent rounded-full animate-spin" />
              <span>{t("Preparing Roblox launch for this account...")}</span>
            </div>
          )}
          {bottingActive && (
            <button
              onClick={async () => {
                if (alreadyInBotting) {
                  store.addToast(t("Selected accounts are already in Botting Mode"));
                  return;
                }
                try {
                  await store.addBottingAccounts([account.UserID]);
                } catch (e) {
                  store.addToast(t("Botting account action failed: {{error}}", { error: String(e) }));
                }
              }}
              disabled={alreadyInBotting}
              className="sidebar-btn theme-btn mt-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {alreadyInBotting
                ? t("Already in Botting Mode")
                : t("Add {{count}} account to Botting Mode", { count: 1 })}
            </button>
          )}
        </details>
        {installedVersions.length > 0 && (
          <SidebarSection title={t("Roblox Version")}>
            <Select
              value={store.settings?.Versions?.DefaultVersion ?? ""}
              options={[
                { value: "", label: t("Latest installed") },
                ...installedVersions.map((v) => ({
                  value: `${v.channel}:${v.versionHash}`,
                  label:
                    v.userLabel ??
                    `${v.channel} · ${v.displayVersion ?? v.versionHash.slice(8, 16)}`,
                })),
              ]}
              onChange={(versionId) => store.setDefaultVersion(versionId || null)}
              className="w-full"
            />
            <button
              onClick={() => store.setVersionsDialogOpen(true)}
              className="flex items-center gap-1 mt-1 text-[11px] text-sky-400 hover:text-sky-300"
            >
              <Package size={11} strokeWidth={1.5} />
              {t("Manage versions...")}
            </button>
          </SidebarSection>
        )}

        </>}
        {tab === "Details" && <SidebarSection title={t("Utilities")}>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => store.setServerListOpen(true)}
              className="sidebar-btn-tool"
            >
              {t("Server List")}
            </button>
            <button
              onClick={() => store.setAccountUtilsOpen(true)}
              className="sidebar-btn-tool"
            >
              {t("Account Utilities")}
            </button>
            <button
              onClick={() => store.openAccountBrowser(account.UserID)}
              className="sidebar-btn-tool"
            >
              {t("Open in Browser")}
            </button>
            <button
              onClick={handleJoinGroup}
              className="sidebar-btn-tool"
            >
              {t("Join Group")}
            </button>
          </div>
        </SidebarSection>}
      </div>
    </div>
  );
}
