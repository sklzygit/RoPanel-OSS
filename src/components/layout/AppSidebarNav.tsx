import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { APP_NAME } from "../../brand";
import { useTr } from "../../i18n/text";
import { useStore } from "../../store";
import { GlobalSearchPanel } from "./GlobalSearchPanel";

export type AppSection = "accounts" | "friends" | "servers" | "settings";

export function AppNavigation({ currentSection, onNavigate }: {
  currentSection: AppSection;
  onNavigate: (section: AppSection) => void;
}) {
  const t = useTr();
  const store = useStore();
  const input = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (document.querySelector('[role="dialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !input.current?.disabled) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
      if (e.key === "Escape") store.setSearchQuery("");
    }
    function dismiss(e: MouseEvent) {
      if (!search.current?.contains(e.target as Node)) store.setSearchQuery("");
    }
    document.addEventListener("keydown", shortcut);
    document.addEventListener("mousedown", dismiss);
    return () => {
      document.removeEventListener("keydown", shortcut);
      document.removeEventListener("mousedown", dismiss);
    };
  }, [store.setSearchQuery]);

  return (
    <>
      <div className="brand-name" data-tauri-drag-region role="img" aria-label={APP_NAME}>
        <span className="brand-mark">{APP_NAME[0]}</span>{APP_NAME.slice(1)}
      </div>
      <nav className="top-tabs">
        {(["accounts", "friends", "servers", "settings"] as const).map(section => (
          <button key={section} aria-current={currentSection === section ? "page" : undefined}
            data-tour={section === "settings" ? "toolbar-settings" : undefined}
            onClick={() => onNavigate(section)}>
            {section === "accounts" ? t("Accounts") : section === "friends" ? t("Friends") : section === "servers" ? t("Servers") : t("Settings")}
          </button>
        ))}
      </nav>
      <div ref={search} className="command-search" onKeyDown={e => {
        const rows = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(".search-result"));
        if (!rows.length) return;
        const index = rows.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          const next = index < 0 ? (e.key === "ArrowDown" ? 0 : rows.length - 1)
            : (index + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
          rows[next].focus();
        } else if (e.key === "Enter" && e.target === input.current) {
          e.preventDefault();
          e.stopPropagation();
          rows[0].click();
        }
      }}>
        <Search size={19}/>
        <input ref={input} placeholder={t("Search")} aria-label={t("Search")} value={store.searchQuery}
          onChange={e => store.setSearchQuery(e.target.value)} spellCheck={false} />
        {store.searchQuery ? <button onClick={() => store.setSearchQuery("")}><X size={16}/></button> : <kbd>Ctrl K</kbd>}
        <GlobalSearchPanel onNavigateSection={onNavigate}/>
      </div>
    </>
  );
}
