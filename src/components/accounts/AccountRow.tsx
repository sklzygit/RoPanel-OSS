import { Check, LogIn, Pencil, Star, User, UserRoundPlus } from "lucide-react";
import { useStore } from "../../store";
import type { Account } from "../../types";
import { getFreshnessColor, isPinnedAccount, timeAgo } from "../../types";
import { Tooltip } from "../ui/Tooltip";
import { useTr } from "../../i18n/text";

function maskName(name: string, previewLetters: number): string {
  if (previewLetters > 0 && previewLetters < name.length) {
    return name.slice(0, previewLetters) + "********";
  }
  return "************";
}

export function AccountRow({ account }: { account: Account }) {
  const t = useTr();
  const store = useStore();
  const compact = store.accountListLayout === "compact";
  const selected = store.selectedIds.has(account.UserID);
  const multiMode = store.selectedIds.size > 1;
  const avatarUrl = store.avatarUrls.get(account.UserID);
  const freshness =
    store.settings?.General?.DisableAgingAlert === "true"
      ? null
      : getFreshnessColor(account.LastUse);
  const rawName = account.Alias || account.Username;
  const displayName = store.hideUsernames ? maskName(rawName, store.hiddenNameLetters) : rawName;
  const showUsername = !!account.Alias && !store.hideUsernames;
  const description = account.Description?.trim() || "";
  const profile = account.Fields?.Role?.trim() || "";
  const profileColor = account.Fields?.ProfileColor || "#38bdf8";
  const hideAvatar = store.hideUsernames && !store.showAvatarsWhenHidden;
  const showPresence = store.settings?.General?.ShowPresence === "true";
  const presenceType = store.presenceByUserId.get(account.UserID) ?? 0;
  const launchedLocally = store.launchedByProgram.has(account.UserID);
  const isJoining = store.joiningAccounts.has(account.UserID);
  const pinned = isPinnedAccount(account);

  const presenceMeta =
    presenceType === 3
      ? { label: t("In Studio"), dotClass: "bg-violet-500", dotStyle: undefined as React.CSSProperties | undefined }
      : presenceType >= 2
      ? { label: t("In Game"), dotClass: "bg-emerald-500", dotStyle: undefined as React.CSSProperties | undefined }
      : presenceType === 1
        ? { label: t("Online"), dotClass: "bg-sky-500", dotStyle: undefined as React.CSSProperties | undefined }
        : { label: t("Offline"), dotClass: "", dotStyle: { backgroundColor: "var(--panel-muted)" } };

  const statusDots: Array<{ color: string; title: string }> = [];
  if (!account.Valid) {
    statusDots.push({ color: "#ef4444", title: t("Invalid session") });
  }
  if (freshness) {
    statusDots.push({ color: freshness, title: t("Aged account (20+ days inactive)") });
  }
  if (launchedLocally) {
    statusDots.push({ color: "#f59e0b", title: t("Launched by Roblox Account Manager") });
  }
  if (showPresence && presenceType >= 1) {
    const presenceColor =
      presenceType === 3 ? "#4629d8" : presenceType >= 2 ? "#02b757" : "#00a2ff";
    statusDots.push({ color: presenceColor, title: presenceMeta.label });
  }

  function handleClick(e: React.MouseEvent) {
    e.stopPropagation();
    store.handleSelect(account.UserID, e);
  }

  function handleContext(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!store.selectedIds.has(account.UserID)) {
      store.selectSingle(account.UserID);
    }
    store.openContextMenu(e.clientX, e.clientY);
  }

  async function handleJoinClick(e: React.MouseEvent) {
    e.stopPropagation();
    store.selectSingle(account.UserID);
    await store.joinServer(account.UserID);
  }

  function handleBrowserClick(e: React.MouseEvent) {
    e.stopPropagation();
    store.selectSingle(account.UserID);
    void store.openAccountBrowser(account.UserID);
  }

  function handleEditClick(e: React.MouseEvent) {
    e.stopPropagation();
    store.selectSingle(account.UserID);
    store.setAccountUtilsOpen(true);
  }

  function handlePinClick(e: React.MouseEvent) {
    e.stopPropagation();
    const nextFields = { ...(account.Fields || {}) };
    if (pinned) {
      delete nextFields.Pinned;
    } else {
      nextFields.Pinned = "true";
    }
    void store.updateAccountWithUndo(
      { ...account, Fields: nextFields },
      pinned ? "Unpinned account" : "Pinned account"
    );
  }

  function handleGripMouseDown(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    const sourceUserId = account.UserID;
    const sourceGroup = account.Group || "Default";
    const startX = e.clientX;
    const startY = e.clientY;
    const sourceRow = (e.currentTarget as HTMLElement).closest<HTMLElement>("[data-account-row='true']");
    let active = false;
    let currentTarget: HTMLElement | null = null;
    let currentPosition: "before" | "after" = "before";
    let previewEl: HTMLDivElement | null = null;

    const clearTarget = () => {
      if (currentTarget) {
        currentTarget.removeAttribute("data-reorder-target");
        currentTarget.removeAttribute("data-reorder-position");
        currentTarget = null;
      }
    };

    const updatePreviewPosition = (clientX: number, clientY: number) => {
      if (!previewEl) return;
      previewEl.style.left = `${clientX + 16}px`;
      previewEl.style.top = `${clientY + 16}px`;
    };

    const updateTarget = (clientX: number, clientY: number) => {
      const target = document
        .elementFromPoint(clientX, clientY)
        ?.closest<HTMLElement>("[data-account-row='true']");

      if (!target || target.dataset.userId === String(sourceUserId)) {
        clearTarget();
        return;
      }

      const rect = target.getBoundingClientRect();
      const nextPosition: "before" | "after" =
        clientY < rect.top + rect.height / 2 ? "before" : "after";

      if (currentTarget !== target) {
        clearTarget();
        currentTarget = target;
        currentTarget.setAttribute("data-reorder-target", "true");
      }

      if (currentPosition !== nextPosition || currentTarget === target) {
        currentPosition = nextPosition;
        currentTarget.setAttribute("data-reorder-position", currentPosition);
      }
    };

    const ensurePreview = () => {
      if (previewEl) return;
      previewEl = document.createElement("div");
      previewEl.className = "account-drag-preview";
      previewEl.textContent = displayName;
      document.body.appendChild(previewEl);
    };

    const cleanup = () => {
      clearTarget();
      document.body.classList.remove("account-reorder-active");
      sourceRow?.removeAttribute("data-reorder-source");
      previewEl?.remove();
      previewEl = null;
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("blur", onCancel);
    };

    const onMouseMove = (event: MouseEvent) => {
      if ((event.buttons & 1) === 0) {
        cleanup();
        return;
      }

      if (!active) {
        const distance = Math.hypot(event.clientX - startX, event.clientY - startY);
        if (distance < 4) return;
        active = true;
        document.body.classList.add("account-reorder-active");
        sourceRow?.setAttribute("data-reorder-source", "true");
        ensurePreview();
      }

      updatePreviewPosition(event.clientX, event.clientY);
      updateTarget(event.clientX, event.clientY);
    };

    const onMouseUp = async (event: MouseEvent) => {
      if (active) {
        updateTarget(event.clientX, event.clientY);
        const targetUserId = Number(currentTarget?.dataset.userId);
        cleanup();

        if (Number.isFinite(targetUserId) && targetUserId !== sourceUserId) {
          const targetAccount = store.accounts.find((item) => item.UserID === targetUserId);
          const targetGroup = targetAccount?.Group || "Default";
          if (targetGroup === sourceGroup) {
            await store.reorderAccounts(sourceUserId, targetUserId, currentPosition);
          } else {
            await store.moveToGroup([sourceUserId], targetGroup);
          }
          return;
        }
      }

      cleanup();
    };

    const onCancel = () => cleanup();

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    window.addEventListener("blur", onCancel);
  }

  return (
    <div
      data-account-row="true"
      data-user-id={account.UserID}
      className={`account-row-card group/row select-none transition-all duration-200 ${
        compact ? "account-row-compact cursor-grab active:cursor-grabbing" : "cursor-default"
      } ${
        selected ? "account-row-selected" : ""
      }`}
      onClick={handleClick}
      onContextMenu={handleContext}
    >
      <div className={`shrink-0 overflow-hidden transition-all duration-150 ease-out ${
        multiMode ? "w-4 opacity-100" : "w-0 opacity-0"
      }`}>
        <div
          className={`w-4 h-4 rounded border flex items-center justify-center transition-all duration-100 ${
            selected ? "" : "theme-border group-hover/row:brightness-110"
          }`}
          style={
            selected
              ? { backgroundColor: "var(--accent-color)", borderColor: "var(--accent-color)" }
              : undefined
          }
        >
          {selected && (
            <Check size={10} stroke="var(--forms-bg)" strokeWidth={3} />
          )}
        </div>
      </div>

      <div className={`flex shrink-0 items-center ${compact ? "gap-2" : "gap-0"}`}>
        <div
          className={`account-row-grip ${compact ? "opacity-100" : "opacity-70"}`}
          aria-hidden="true"
          title={t("Drag to reorder")}
          onMouseDown={handleGripMouseDown}
        >
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="relative flex-shrink-0">
          {statusDots.length > 0 && (
            <div className="absolute -left-1 -top-1 z-10 flex items-center gap-1">
              {statusDots.map((dot, index) => (
                <Tooltip key={index} content={dot.title} side="bottom">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ boxShadow: "0 0 0 1px var(--app-bg)", backgroundColor: dot.color }}
                  />
                </Tooltip>
              ))}
            </div>
          )}
          {hideAvatar ? (
            <div className={`theme-avatar rounded-full bg-[var(--panel-soft)] flex items-center justify-center theme-muted ${compact ? "h-10 w-10" : "h-13 w-13"}`}>
              <User size={14} strokeWidth={1.5} />
            </div>
          ) : avatarUrl ? (
            <img
              src={avatarUrl}
              alt=""
              className={`theme-avatar rounded-full bg-[var(--panel-soft)] transition-transform duration-150 group-hover/row:scale-105 ${compact ? "h-10 w-10" : "h-13 w-13"}`}
              loading="lazy"
            />
          ) : (
            <div className={`theme-avatar rounded-full bg-[var(--panel-soft)] flex items-center justify-center theme-muted text-xs font-medium ${compact ? "h-10 w-10" : "h-13 w-13"}`}>
              {(account.Username || "?").charAt(0).toUpperCase()}
            </div>
          )}
        </div>
      </div>

      <div data-row-marquee-surface="true" className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          {pinned && (
            <Tooltip content={t("Pinned")} side="bottom">
              <span className="shrink-0 theme-accent">
                <Star size={13} fill="currentColor" strokeWidth={1.8} />
              </span>
            </Tooltip>
          )}
          {showPresence && presenceType >= 1 && (
            <Tooltip content={presenceMeta.label} side="bottom">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${presenceMeta.dotClass} ${presenceType >= 1 ? "animate-pulse" : ""}`}
                style={presenceMeta.dotStyle}
              />
            </Tooltip>
          )}
          <div className={`truncate leading-tight transition-colors duration-100 font-semibold ${compact ? "text-[15px]" : "text-lg"} ${selected ? "theme-accent" : "text-[var(--panel-fg)]"}`}>
            {displayName}
          </div>
          {profile && (
            <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide" style={{ color: profileColor, backgroundColor: `${profileColor}20`, border: `1px solid ${profileColor}55` }}>
              {profile}
            </span>
          )}
        </div>
        {showUsername && (
          <div className={`${compact ? "text-[12px]" : "text-sm"} theme-muted truncate leading-tight mt-0.5`}>
            @{account.Username}
          </div>
        )}
        <div className={`${compact ? "text-[12px] mt-0.5" : "text-sm mt-1"} theme-muted truncate leading-tight`}>
          {description || t("No description")}
        </div>
      </div>

      <div className={`account-row-actions ${compact ? "gap-6" : ""}`}>
        <button type="button" className={`account-row-action-btn ${compact ? "account-row-action-btn-compact" : ""}`} onClick={handlePinClick} title={pinned ? t("Unpin account") : t("Pin account")}>
          <Star size={16} strokeWidth={1.8} fill={pinned ? "currentColor" : "none"} />
        </button>
        <button type="button" className={`account-row-action-btn ${compact ? "account-row-action-btn-compact" : ""}`} onClick={handleJoinClick} title={t("Join Server")}>
          <LogIn size={17} strokeWidth={1.8} />
        </button>
        <button type="button" className={`account-row-action-btn ${compact ? "account-row-action-btn-compact" : ""}`} onClick={handleBrowserClick} title={t("Open in Browser")}>
          <UserRoundPlus size={17} strokeWidth={1.8} />
        </button>
        <button type="button" className={`account-row-action-btn ${compact ? "account-row-action-btn-compact" : ""}`} onClick={handleEditClick} title={t("Account Utilities")}>
          <Pencil size={16} strokeWidth={1.8} />
        </button>
      </div>

      <div className={`flex flex-shrink-0 items-end justify-center ${compact ? "w-14" : "w-20"}`}>
        {isJoining ? (
          <span className={`inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] theme-accent ${compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs"}`}>
            <span className="w-2 h-2 border border-[var(--accent-color)] border-t-transparent rounded-full animate-spin" />
            <span>{t("Join")}</span>
          </span>
        ) : (
          <span className={`rounded-full border border-[var(--border-color)] bg-[var(--panel-soft)] theme-muted tabular-nums ${compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs"}`}>{timeAgo(account.LastUse)}</span>
        )}
      </div>
    </div>
  );
}
