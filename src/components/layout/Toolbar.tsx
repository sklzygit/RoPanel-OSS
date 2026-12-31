import { SessionPresets } from "../accounts/SessionPresets";
import { useState, useRef, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "../../store";
import { usePrompt } from "../../hooks/usePrompt";
import { AppearanceToggle } from "./AppearanceToggle";
import { tr, useTr } from "../../i18n/text";
import { ENABLE_NEXUS } from "../../featureFlags";
import { BackupDialog } from "../dialogs/BackupDialog";

import { Ellipsis, Eye, EyeOff, Check, Funnel, Plus, ChevronDown, Globe, KeyRound, File, FileText, Palette, Layers, TerminalSquare, Sparkles, Package } from "lucide-react";

export function Toolbar() {
  const t = useTr();
  const store = useStore();
  const prompt = usePrompt();
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLDivElement>(null);

  const filter = store.accountFilter;
  const filtered = filter.pinned || filter.group;
  const groups = Array.from(new Set(store.accounts.map(a => a.Group || "Default")));
  function applyFilter(value: typeof filter) {
    if (value.group && store.collapsedGroups.has(value.group)) store.toggleGroup(value.group);
    store.setAccountFilter(value);
    store.deselectAll();
    setFilterOpen(false);
  }

  useEffect(() => {
    if (!addMenuOpen && !toolsOpen && !filterOpen) return;
    function handleClick(e: MouseEvent) {
      if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false);
      if (!toolsRef.current?.contains(e.target as Node)) setToolsOpen(false);
      if (addRef.current && !addRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setToolsOpen(false);
        setFilterOpen(false);
        setAddMenuOpen(false);
      }
    }
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("mousedown", handleClick);
    };
  }, [addMenuOpen, toolsOpen, filterOpen]);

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
    setToolsOpen(false);
    store.setGeneratorDialogOpen(true);
  }

  function handleOpenVersions() {
    setToolsOpen(false);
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
    <div className="account-tools">
      <h1>{t("Accounts")}<small>{store.groups.reduce((sum, g) => sum + g.accounts.length, 0)}</small></h1>
      <div className="relative" ref={toolsRef}>
        <button className="filter-button tools-trigger" data-tour="toolbar-tools" aria-label={t("Tools")} title={t("Tools")} aria-expanded={toolsOpen} onClick={() => setToolsOpen(!toolsOpen)}>
          <Ellipsis size={20}/>
        </button>
        {toolsOpen && <div className="toolbar-menu menu-surface tool-list">
          <button className="toolbar-menu-item" onClick={() => store.setHideUsernames(!store.hideUsernames)}>
            {store.hideUsernames ? <Eye/> : <EyeOff/>}
            {store.hideUsernames ? t("Show usernames") : t("Hide usernames")}
          </button>
          <div className="toolbar-menu-item">{t("Appearance")}<AppearanceToggle /></div>
          <button className="toolbar-menu-item" onClick={() => { setToolsOpen(false); store.setThemeEditorOpen(true); }}>
            <Palette size={16}/>{t("Theme")}
          </button>
          <hr/>
          <button onClick={() => {setToolsOpen(false); setBackupOpen(true);}} className="toolbar-menu-item"><FileText/>{t("Backup & Restore")}</button>
          <button onClick={handleOpenVersions} className="toolbar-menu-item"><Package/>{t("Roblox Versions")}</button>
          <button onClick={handleOpenGenerator} className="toolbar-menu-item"><Sparkles/>{t("Account Generator")}</button>
          {ENABLE_NEXUS && <button className="toolbar-menu-item" onClick={() => { setToolsOpen(false); store.setNexusOpen(true); }}>
            <Layers size={16}/>Nexus
          </button>}
          <button className="toolbar-menu-item" onClick={() => { setToolsOpen(false); store.setScriptsOpen(true); }}>
            <TerminalSquare size={16}/>{t("Scripts")}
          </button>
        </div>}
      </div>
      <SessionPresets />
      <div className="relative" ref={filterRef}>
        <button className="filter-button" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
          <Funnel size={18}/>{filter.group || (filtered ? t("Pinned") : t("Filter"))}<ChevronDown size={16}/>
        </button>
        {filterOpen && <div className="toolbar-menu menu-surface tool-list">
          <button className="toolbar-menu-item" onClick={() => applyFilter({})}>{t("All accounts")}{!filtered && <Check/>}</button>
          <button className="toolbar-menu-item" onClick={() => applyFilter({pinned:true})}>{t("Pinned")}{filter.pinned && <Check/>}</button>
          {!!groups.length && <hr/>}
          {groups.map(group => <button className="toolbar-menu-item" key={group} onClick={() => applyFilter({group})}>
            <span className="truncate">{group}</span>{filter.group===group && <Check/>}
          </button>)}
        </div>}
      </div>
        <div ref={addRef} className="relative">
          <button
            onClick={() => setAddMenuOpen(!addMenuOpen)}
            data-tour="toolbar-add"
            aria-expanded={addMenuOpen} className="add-button"
          >
            <Plus size={16} strokeWidth={2.5} />
            {t("Add account")}

          </button>
          {addMenuOpen && (
            <div className="toolbar-menu menu-surface tool-list add-methods">
              <button
                onClick={handleBrowserLogin}
                data-tour="add-browser-login"
                className="toolbar-menu-item"
              >
                <Globe size={14} strokeWidth={1.5} className="theme-muted" />
                <span>{t("Browser Login")}<small>{t("Sign in through Roblox")}</small></span>
              </button>
              <button
                onClick={handleQuickAdd}
                className="toolbar-menu-item"
              >
                <Plus size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Quick Add")}
              </button>
              <button
                onClick={handleUserPassLogin}
                className="toolbar-menu-item"
              >
                <KeyRound size={14} strokeWidth={1.5} className="theme-muted" />
                {t("Username and password")}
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
            </div>
          )}
        </div>
      {backupOpen && <BackupDialog open onClose={() => setBackupOpen(false)} />}
    </div>
  );
}
