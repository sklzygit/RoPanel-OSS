import { useState, useRef, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "../../store";
import { usePrompt } from "../../hooks/usePrompt";
import { Tooltip } from "../ui/Tooltip";
import { tr, useTr } from "../../i18n/text";
import { ENABLE_NEXUS } from "../../featureFlags";
import { BackupDialog } from "../dialogs/BackupDialog";
import { AppearanceToggle } from "./AppearanceToggle";
import { Search, X, SquareX, SquareCheckBig, PanelRight, Plus, ChevronDown, Globe, KeyRound, File, FileText, Palette, Layers, Settings, TerminalSquare, Sparkles, Package } from "lucide-react";

export function Toolbar() {
  const t = useTr();
  const store = useStore();
  const prompt = usePrompt();
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);
  const activeToggleStyle = "theme-accent theme-accent-bg theme-accent-border";
  const canShowSidebar = store.selectedAccounts.length > 0;

  useEffect(() => {
    if (!addMenuOpen) return;
    function handleClick(e: MouseEvent) {
      if (addRef.current && !addRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [addMenuOpen]);

  function handleBrowserLogin() {
    setAddMenuOpen(false);
    store.openLoginBrowser();
  }

  function handleUserPassLogin() {
    setAddMenuOpen(false);
    store.setImportDialogTab("userpass");
    store.setImportDialogOpen(true);
  }

  function handleImportCookie() {
    setAddMenuOpen(false);
    store.setImportDialogTab("cookie");
    store.setImportDialogOpen(true);
  }

  function handleImportOldAccountData() {
    setAddMenuOpen(false);
    store.setImportDialogTab("legacy");
    store.setImportDialogOpen(true);
  }

  function handleOpenGenerator() {
    setAddMenuOpen(false);
    store.setGeneratorDialogOpen(true);
  }

  function handleOpenVersions() {
    setAddMenuOpen(false);
    store.setVersionsDialogOpen(true);
  }

  async function handleQuickAdd() {
    setAddMenuOpen(false);
    const input = await prompt(tr("Cookie or username"));
    if (!input?.trim()) return;
    const value = input.trim();

    try {
      if (value.includes("_|WARNING:-DO-NOT-SHARE")) {
        await store.addAccountByCookie(value);
        return;
      }

      const user = await invoke<{ id: number; name: string }>("lookup_user", { username: value });
      await invoke("add_account", {
        securityToken: "",
        username: user.name,
        userId: user.id,
      });
      await store.loadAccounts();
      store.addToast(tr("Added {{name}}", { name: user.name }));
    } catch (e) {
      store.addToast(tr("Add failed: {{error}}", { error: String(e) }));
    }
  }

  return (
    <div className="toolbar-shell shrink-0">
      <div className="toolbar-copy">
        <div className="toolbar-eyebrow">{t("Accounts")}</div>
        <div className="toolbar-title">{t("Account Manager")}</div>
      </div>

      <div className="toolbar-actions">
        <div className="toolbar-search">
          <Search size={16} strokeWidth={2} className="absolute left-3 top-1/2 -translate-y-1/2 theme-muted" />
          <input
            type="text"
            value={store.searchQuery}
            onChange={(e) => store.setSearchQuery(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder={t("Search accounts, saved servers, settings...")}
            autoComplete="off"
            spellCheck={false}
            className="theme-input w-full pl-9 pr-9 py-3 rounded-2xl text-sm transition-colors"
          />
          {store.searchQuery && (
            <Tooltip content={t("Clear search")} side="bottom">
              <button
                onClick={() => store.setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 theme-muted hover:opacity-100"
              >
                <X size={14} strokeWidth={2} />
              </button>
            </Tooltip>
          )}
        </div>

        <AppearanceToggle />

        <div ref={addRef} className="relative">
          <button
            onClick={() => setAddMenuOpen(!addMenuOpen)}
            data-tour="toolbar-add"
            className="toolbar-primary-btn"
          >
            <Plus size={16} strokeWidth={2.5} />
            {t("Add Account")}
            <ChevronDown size={11} strokeWidth={2.5} />
          </button>
          {addMenuOpen && (
            <div className="toolbar-menu menu-surface absolute right-0 top-full mt-2 w-56 z-50 animate-scale-in py-2">
              <button
                onClick={handleQuickAdd}
                className="toolbar-menu-item"
              >
                <Plus size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Quick Add")}
              </button>
              <button
                onClick={handleBrowserLogin}
                data-tour="add-browser-login"
                className="toolbar-menu-item"
              >
                <Globe size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Browser Login")}
              </button>
              <button
                onClick={handleUserPassLogin}
                className="toolbar-menu-item"
              >
                <KeyRound size={14} strokeWidth={1.5} className="theme-muted" />
                {t("User:Pass Login")}
              </button>
              <div className="my-1 border-t theme-border" />
              <button
                onClick={handleImportCookie}
                className="toolbar-menu-item"
              >
                <File size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Import Cookie")}
              </button>
              <button
                onClick={handleImportOldAccountData}
                className="toolbar-menu-item"
              >
                <FileText size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Import Old Account Data")}
              </button>
              <button onClick={() => { setAddMenuOpen(false); setBackupOpen(true); }} className="toolbar-menu-item">
                <FileText size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Backup & Restore")}
              </button>
              <div className="my-1 border-t theme-border" />
              <button
                onClick={handleOpenGenerator}
                className="toolbar-menu-item"
              >
                <Sparkles size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Account Generator")}
              </button>
              <button
                onClick={handleOpenVersions}
                className="toolbar-menu-item"
              >
                <Package size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Roblox Versions")}
              </button>
            </div>
          )}
        </div>
      </div>

      <BackupDialog open={backupOpen} onClose={() => setBackupOpen(false)} />

      <div className="toolbar-utility-row">
        <div className="toolbar-section-label">
          {t("Visible")}: {store.groups.reduce((sum, group) => sum + group.accounts.length, 0)}
        </div>
        <div className="toolbar-inline-meta">
          {t("Selected")}: {store.selectedIds.size}
        </div>
        <Tooltip content={store.selectedIds.size > 0 ? t("Deselect all ({{count}})", { count: store.selectedIds.size }) : t("Select all")} side="bottom">
          <button
            onClick={() => store.toggleSelectAll()}
            className={`toolbar-chip ${ 
              store.selectedIds.size > 0
                ? activeToggleStyle
                : "theme-btn-ghost"
            }`}
          >
            {store.selectedIds.size > 0 ? (
              <SquareX size={14} strokeWidth={2} />
            ) : (
              <SquareCheckBig size={14} strokeWidth={2} />
            )}
          </button>
        </Tooltip>

        <button
          onClick={() => store.setHideUsernames(!store.hideUsernames)}
          className={`toolbar-chip ${
            store.hideUsernames
              ? activeToggleStyle
              : "theme-btn-ghost"
          }`}
        >
          {store.hideUsernames ? t("Hidden") : t("Names")}
        </button>

        <Tooltip content={canShowSidebar ? (store.sidebarOpen ? t("Hide panel") : t("Show panel")) : t("Select an account to show the panel")} side="bottom">
          <button
            onClick={() => {
              if (!canShowSidebar) return;
              store.setSidebarOpen(!store.sidebarOpen);
            }}
            className={`toolbar-chip toolbar-icon-chip ${
              canShowSidebar && store.sidebarOpen
                ? activeToggleStyle
                : "theme-btn-ghost"
            } ${!canShowSidebar ? "opacity-50 cursor-not-allowed" : ""}`}
            disabled={!canShowSidebar}
          >
            <PanelRight size={16} strokeWidth={1.5} />
          </button>
        </Tooltip>

        <Tooltip content={t("Theme")} side="bottom">
          <button
            onClick={() => store.setThemeEditorOpen(true)}
            className="toolbar-chip toolbar-icon-chip theme-btn-ghost"
          >
            <Palette size={16} strokeWidth={1.5} />
          </button>
        </Tooltip>

        {ENABLE_NEXUS && (
          <Tooltip content="Nexus" side="bottom">
            <button
              onClick={() => store.setNexusOpen(true)}
              className="toolbar-chip toolbar-icon-chip theme-btn-ghost"
            >
              <Layers size={16} strokeWidth={1.5} />
            </button>
          </Tooltip>
        )}

        <Tooltip content={t("Scripts")} side="bottom">
          <button
            onClick={() => store.setScriptsOpen(true)}
            className="toolbar-chip toolbar-icon-chip theme-btn-ghost"
          >
            <TerminalSquare size={16} strokeWidth={1.5} />
          </button>
        </Tooltip>

        <Tooltip content={t("Settings")} side="bottom">
          <button
            onClick={() => store.setSettingsOpen(true)}
            data-tour="toolbar-settings"
            className="toolbar-chip toolbar-icon-chip theme-btn-ghost"
          >
            <Settings size={16} strokeWidth={1.5} />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
