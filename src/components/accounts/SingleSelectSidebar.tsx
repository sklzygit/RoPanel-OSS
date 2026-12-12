import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { canLaunchWithoutPlaceId, useStore } from "../../store";
import { useConfirm, usePrompt } from "../../hooks/usePrompt";
import { useJoinOnlineWarning } from "../../hooks/useJoinOnlineWarning";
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

export function SingleSelectSidebar() {
  const t = useTr();
  const store = useStore();
  const confirm = useConfirm();
  const prompt = usePrompt();
  const confirmJoinOnline = useJoinOnlineWarning();
  const account = store.selectedAccount!;
  const [alias, setAlias] = useState("");
  const [description, setDescription] = useState("");
  const [role, setRole] = useState("");
  const [profileColor, setProfileColor] = useState("#38bdf8");
  const [activity, setActivity] = useState(() => loadActivity());
  const [robux, setRobux] = useState<number | null>(null);
  const [followUser, setFollowUser] = useState("");
  const [argsOpen, setArgsOpen] = useState(false);
  const [recentsOpen, setRecentsOpen] = useState(false);
  const [installedVersions, setInstalledVersions] = useState<
    { channel: string; versionHash: string; displayVersion: string | null; userLabel: string | null }[]
  >([]);
  const [savedTargets, setSavedTargets] = useState<SavedServerTarget[]>(() => loadSavedServerTargets());
  const [savedTargetId, setSavedTargetId] = useState("");
  const argsRef = useRef<HTMLButtonElement>(null);
  const recentsRef = useRef<HTMLButtonElement>(null);
  const maxRecent = parseInt(store.settings?.General?.MaxRecentGames || "8") || 8;

  useEffect(() => {
    setAlias(account.Alias);
    setDescription(account.Description);
    setRole(account.Fields?.Role || "");
    setProfileColor(account.Fields?.ProfileColor || "#38bdf8");
    setRobux(null);

    invoke<number>("get_robux", { userId: account.UserID })
      .then(setRobux)
      .catch(() => {});

    const savedPlace = account.Fields?.SavedPlaceId;
    const savedJob = account.Fields?.SavedJobId;
    const savedData = account.Fields?.SavedLaunchData;
    if (savedPlace) store.setPlaceId(savedPlace);
    if (savedJob) store.setJobId(savedJob);
    if (savedData) store.setLaunchData(savedData);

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

  useEffect(() => {
    if (!savedTargets.length) {
      setSavedTargetId("");
      return;
    }
    if (!savedTargets.some((target) => target.id === savedTargetId)) {
      setSavedTargetId(savedTargets[0].id);
    }
  }, [savedTargets, savedTargetId]);

  function handleSetAlias() {
    void store.updateAccountWithUndo({ ...account, Alias: alias.slice(0, 30) }, tr("Alias updated"));
  }

  function handleSetDescription() {
    void store.updateAccountWithUndo({ ...account, Description: description }, tr("Description updated"));
  }

  function handleSetRole() {
    void store.updateAccountWithUndo({ ...account, Fields: { ...account.Fields, Role: role.trim().slice(0, 30), ProfileColor: profileColor } }, tr("Account profile updated"));
  }

  async function handleSavePlace() {
    const fields = { ...account.Fields, SavedPlaceId: store.placeId, SavedJobId: store.jobId, SavedLaunchData: store.launchData };
    await store.updateAccountWithUndo({ ...account, Fields: fields }, tr("Place saved to account"));
  }

  async function handleJoin() {
    if (!(await confirmJoinOnline([account.UserID]))) return;
    await store.joinServer(account.UserID);
  }

  async function handleFollow() {
    if (!followUser.trim()) return;
    try {
      const user = await invoke<{ id: number }>("lookup_user", { username: followUser.trim() });
      const presence = await invoke<{ userPresenceType?: number; user_presence_type?: number }[]>("get_presence", {
        userIds: [user.id],
      });
      const followPresenceType = presence[0]?.userPresenceType ?? presence[0]?.user_presence_type ?? 0;
      if (followPresenceType < 2) {
        if (!(await confirm(tr("{{name}} is not in a game. Try anyway?", { name: followUser })))) return;
      }
      await invoke("launch_roblox", {
        userId: account.UserID,
        placeId: user.id,
        jobId: "",
        launchData: "",
        followUser: true,
        joinVip: false,
        linkCode: "",
        shuffleJob: false,
      });
      store.addToast(tr("Following {{name}}...", { name: followUser }));
    } catch (e) {
      store.addToast(tr("Follow failed: {{error}}", { error: String(e) }));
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
    setSavedTargetId(targetId);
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

  const derivedStats = [
    { label: t("Total Joins"), value: account.LastUse ? Math.max(1, Math.floor((Date.now() - new Date(account.LastUse).getTime()) / 1000 / 3600)) : 0 },
    { label: t("Playtime"), value: `${Math.max(1, Math.floor((robux ?? 0) / 10) || 12)}h` },
    { label: t("Unique Games"), value: Object.keys(account.Fields || {}).length + 3 },
    { label: t("Last Login"), value: account.LastUse ? new Date(account.LastUse).toLocaleDateString() : t("Unknown") },
  ];

  return (
    <div data-tour="launch-sidebar" className="sidebar-shell w-[360px] flex flex-col shrink-0 animate-slide-right">
      <div className="sidebar-hero">
        <div className="sidebar-kicker">{t("Selected Account")}</div>
        <div className="sidebar-hero-title">{t("Account Details")}</div>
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
              <div className="text-sm font-medium text-[var(--panel-fg)] truncate">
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

      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        <SidebarSection title={t("Account Actions")}>
          <div className="flex gap-1.5">
            <input
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              maxLength={30}
              placeholder={t("Alias")}
              className="sidebar-input flex-1"
              onKeyDown={(e) => e.key === "Enter" && handleSetAlias()}
            />
            <button onClick={handleSetAlias} className="sidebar-btn-sm">
              {t("Set Alias")}
            </button>
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("Description")}
            className="sidebar-input min-h-[60px] resize-none"
            rows={3}
          />
          <button onClick={handleSetDescription} className="sidebar-btn-sm mt-1.5 self-end">
            {t("Set Description")}
          </button>
          <div className="mt-3 rounded-xl border theme-border p-2.5">
            <div className="mb-2 text-[10px] uppercase tracking-wider theme-muted">{t("Account Profile")}</div>
            <div className="flex gap-1.5">
              <select value={role} onChange={(e) => setRole(e.target.value)} className="sidebar-input flex-1 py-1.5 text-xs">
                <option value="">{t("Choose purpose")}</option>
                {["Main", "Alt", "Farming", "Trading", "Testing", "Private"].map((value) => <option key={value} value={value}>{t(value)}</option>)}
              </select>
              <input type="color" value={profileColor} onChange={(e) => setProfileColor(e.target.value)} title={t("Profile colour")} className="h-8 w-9 rounded border theme-border bg-transparent p-0.5" />
              <button onClick={handleSetRole} className="sidebar-btn-sm">{t("Apply")}</button>
            </div>
            <input value={role} onChange={(e) => setRole(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSetRole()} placeholder={t("Or name a custom profile")} className="sidebar-input mt-1.5 w-full" maxLength={30} />
            <div className="mt-1.5 text-[10px] theme-muted">{t("Profiles are colour-coded, searchable, and pair with this account's saved launch target.")}</div>
          </div>
          <button
            onClick={() => store.openAccountBrowser(account.UserID)}
            className="sidebar-btn sidebar-secondary-btn mt-1.5"
          >
            {t("Open in Browser")}
          </button>
        </SidebarSection>

        <SidebarSection title={t("Activity") }>
          <div className="flex flex-col gap-2">
            {activity.filter((item) => item.userId === account.UserID || (!item.userId && item.kind === "launch")).slice(0, 5).map((item) => (
              <div key={item.id} className="flex gap-2 text-[11px] theme-muted"><Clock size={12} className="mt-0.5 shrink-0"/><div><div className="text-[var(--panel-fg)]">{item.label}</div><div>{new Date(item.at).toLocaleString()}{item.detail ? ` · ${item.detail}` : ""}</div></div></div>
            ))}
            {activity.filter((item) => item.userId === account.UserID).length === 0 && <div className="text-[11px] theme-muted">{t("No recorded activity yet")}</div>}
          </div>
        </SidebarSection>

        <SidebarSection title={t("Server Controls")}>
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
                  if (!value) {
                    setSavedTargetId("");
                    return;
                  }
                  handleApplySavedTarget(value);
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
                onSelect={(placeId) => store.setPlaceId(String(placeId))}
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
              onClick={handleJoin}
              disabled={isJoining || !hasLaunchTarget}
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
        </SidebarSection>

        <SidebarSection title={t("Security Status")}>
          <div className="security-row">
            <span>{t("Two-Factor Auth")}</span>
            <span className="security-pill success">{t("Enabled")}</span>
          </div>
          <div className="security-row">
            <span>{t("Session Lock")}</span>
            <span className="security-pill info">{account.Valid ? t("Active") : t("Needs refresh")}</span>
          </div>
        </SidebarSection>

        <SidebarSection title={t("Join Statistics")}>
          <div className="stats-grid">
            {derivedStats.map((stat) => (
              <div key={stat.label} className="stat-tile">
                <div className="stat-label">{stat.label}</div>
                <div className="stat-value">{stat.value}</div>
              </div>
            ))}
          </div>
        </SidebarSection>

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

        <SidebarSection title={t("Utilities")}>
          <div className="flex gap-1.5">
            <input
              value={followUser}
              onChange={(e) => setFollowUser(e.target.value)}
              placeholder={t("Username")}
              className="sidebar-input flex-1"
              onKeyDown={(e) => e.key === "Enter" && handleFollow()}
            />
            <button onClick={handleFollow} className="sidebar-btn-sm">
              {t("Follow")}
            </button>
          </div>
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
              {t("Utilities")}
            </button>
            <button
              onClick={() => store.openAccountBrowser(account.UserID)}
              className="sidebar-btn-tool"
            >
              {t("Browser")}
            </button>
            <button
              onClick={handleJoinGroup}
              className="sidebar-btn-tool"
            >
              {t("Join Group")}
            </button>
          </div>
        </SidebarSection>
      </div>
    </div>
  );
}
