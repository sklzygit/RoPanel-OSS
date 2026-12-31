import { ChevronRight } from "lucide-react";
import { useStore } from "../../store";
import type { ParsedGroup } from "../../types";
import { AccountRow } from "./AccountRow";
import { useTr } from "../../i18n/text";

export function GroupSection({
  group,
  collapsed,
  onToggle,
  onDrop,
}: {
  group: ParsedGroup;
  collapsed: boolean;
  onToggle: () => void;
  onDrop: (groupKey: string) => void;
}) {
  const t = useTr();
  const store = useStore();
  const showHeader = group.key !== "__all__" && store.showGroups && (store.theme?.show_headers ?? true);


  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    onDrop(group.key);
  }

  function toggleSelection(e: React.MouseEvent) {
    e.stopPropagation();
    const ids = new Set(store.selectedIds);
    const remove = group.accounts.every(a => ids.has(a.UserID));
    for (const a of group.accounts) {
      if (remove) ids.delete(a.UserID);
      else ids.add(a.UserID);
    }
    store.setSelectedIds(ids);
  }

  return (
    <div className="player-group">
      {showHeader && (
        <div
          data-group-header="true"
          data-group-key={group.key}
          className={`account-group-header ${
            store.dragState ? "hover:bg-[var(--accent-soft)]" : "hover:bg-[var(--row-hover)]"
          }`}
          onClick={onToggle}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <ChevronRight size={21} className={collapsed ? "" : "rotate-90"} />
          <span className="theme-label font-medium">{group.displayName === "Default" ? t("Default") : group.displayName}</span>
          <button className="account-group-count" title={t("Toggle group selection")}
            onClick={toggleSelection}>{group.accounts.length}</button>
        </div>
      )}

      <div
        hidden={showHeader && collapsed}
        onDragOver={!showHeader ? handleDragOver : undefined}
        onDrop={!showHeader ? handleDrop : undefined}
      >
        <div className="player-rows">
          {group.accounts.map((account) => (
            <AccountRow key={account.UserID} account={account} />
          ))}
        </div>
      </div>
    </div>
  );
}
