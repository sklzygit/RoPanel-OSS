import { Ellipsis, Star, User } from "lucide-react";
import { useStore } from "../../store";
import type { Account } from "../../types";
import { getFreshnessColor, isPinnedAccount } from "../../types";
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

  const avatarUrl = store.avatarUrls.get(account.UserID);
  const freshness =
    store.settings?.General?.DisableAgingAlert === "true"
      ? null
      : getFreshnessColor(account.LastUse);
  const displayName = store.hideUsernames ? maskName(account.Username, store.hiddenNameLetters) : account.Username;
  const hideAvatar = store.hideUsernames && !store.showAvatarsWhenHidden;
  const showPresence = store.settings?.General?.ShowPresence === "true";
  const presenceType = store.presenceByUserId.get(account.UserID) ?? 0;
  const launchedLocally = store.launchedByProgram.has(account.UserID);
  const isJoining = store.joiningAccounts.has(account.UserID);
  const pinned = isPinnedAccount(account);

  const status = !account.Valid ? t("Invalid") : isJoining ? t("Joining...") :
    launchedLocally ? t("Launched") : !showPresence ? t("Ready") :
    [t("Offline"), t("Online"), t("In game"), t("In Studio")][presenceType] || t("Offline");
  const last = new Date(account.LastUse);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const day = last.toDateString() === now.toDateString() ? t("Today") :
    last.toDateString() === yesterday.toDateString() ? t("Yesterday") :
    last.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const time = last.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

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
      className={`player-row ${selected ? "picked" : ""} ${compact ? "" : "roomy"}`}
      onClick={handleClick}
      onContextMenu={handleContext}
      onDoubleClick={() => store.setSidebarOpen(true)}
    >
      <input type="checkbox" checked={selected} aria-label={t("Select {{name}}", { name: displayName })}
        onClick={e => e.stopPropagation()}
        onChange={() => {
          const ids = new Set(store.selectedIds);
          if (selected) ids.delete(account.UserID);
          else ids.add(account.UserID);
          store.setSelectedIds(ids);
        }} />
      <div className="player-name" data-row-marquee-surface="true">
        <div className="player-face" title={t("Drag to reorder")} onMouseDown={handleGripMouseDown}>
          {hideAvatar ? <User size={22}/> : avatarUrl ? <img draggable={false} src={avatarUrl} alt=""/> :
            <span>{account.Username?.[0]?.toUpperCase()}</span>}
        </div>
        <strong className="truncate" title={store.hideUsernames ? "" : account.Description}>{displayName}</strong>
        {freshness && <Tooltip content={t("Aged account (20+ days inactive)")}><i className="age-dot" style={{ background: freshness }}/></Tooltip>}
      </div>
      <span className="truncate">{!store.hideUsernames && account.Alias || "\u2014"}</span>
      <span className="player-status">
        <i style={{ background: !account.Valid ? "#ed4141" : isJoining || launchedLocally ? "#276df5" :
          showPresence && !presenceType ? "#99999c" : "#05ad37" }} />{status}
      </span>
      <span className="truncate">{Number.isFinite(last.getTime()) ? `${day}, ${time}` : t("Never")}</span>
      <button onClick={handlePinClick} title={pinned ? t("Unpin account") : t("Pin account")}>
        <Star size={22} strokeWidth={1.7} fill={pinned ? "currentColor" : "none"}/>
      </button>
      <button onClick={handleContext} title={t("More actions")}><Ellipsis size={23}/></button>
    </div>
  );
}
