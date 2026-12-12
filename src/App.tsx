import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { disable as disableAutostart, enable as enableAutostart, isEnabled as isAutostartEnabled } from "@tauri-apps/plugin-autostart";
import { StoreProvider, useStore } from "./store";
import { PromptProvider } from "./hooks/usePrompt";
import { PasswordScreen } from "./components/layout/PasswordScreen";
import { EncryptionSetupScreen } from "./components/layout/EncryptionSetupScreen";
import { FirstRunWalkthrough } from "./components/layout/FirstRunWalkthrough";
import { AppSidebarNav } from "./components/layout/AppSidebarNav";
import type { AppSection } from "./components/layout/AppSidebarNav";
import { TitleBar } from "./components/layout/TitleBar";
import { ModalWindowControls } from "./components/layout/ModalWindowControls";
import { UpdateBanner } from "./components/layout/UpdateBanner";
import { Toolbar } from "./components/layout/Toolbar";
import { GlobalSearchPanel } from "./components/layout/GlobalSearchPanel";
import { AccountList } from "./components/accounts/AccountList";
import { ContextMenu } from "./components/menus/ContextMenu";
import { DetailSidebar } from "./components/accounts/DetailSidebar";
import { StatusBar } from "./components/layout/StatusBar";
import { UserMilestoneDialog } from "./components/layout/UserMilestoneDialog";
import { IsolationProgressOverlay } from "./components/IsolationProgressOverlay";
import { useTr } from "./i18n/text";
import { ENABLE_NEXUS } from "./featureFlags";
import appIcon from "../icon.png";

const INITIAL_UPDATE_CHECK_DELAY_MS = 5000;
const BACKGROUND_UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000;
const BACKGROUND_UPDATE_PROMPT_ARM_DELAY_MS = 20 * 1000;
const USER_MILESTONE_STORAGE_KEY = "ropanel:1000-users-celebration-seen";

const SettingsScreen = lazy(() =>
  import("./components/settings/SettingsScreen").then((mod) => ({ default: mod.SettingsScreen }))
);
const ServerListScreen = lazy(() =>
  import("./components/server-list/ServerListScreen").then((mod) => ({ default: mod.ServerListScreen }))
);
const ImportDialog = lazy(() =>
  import("./components/dialogs/ImportDialog").then((mod) => ({ default: mod.ImportDialog }))
);
const AccountFieldsDialog = lazy(() =>
  import("./components/dialogs/AccountFieldsDialog").then((mod) => ({ default: mod.AccountFieldsDialog }))
);
const AccountUtilsDialog = lazy(() =>
  import("./components/dialogs/AccountUtilsDialog").then((mod) => ({ default: mod.AccountUtilsDialog }))
);
const MissingAssetsDialog = lazy(() =>
  import("./components/dialogs/MissingAssetsDialog").then((mod) => ({ default: mod.MissingAssetsDialog }))
);
const ThemeEditorDialog = lazy(() =>
  import("./components/dialogs/ThemeEditorDialog").then((mod) => ({ default: mod.ThemeEditorDialog }))
);
const UpdateDialog = lazy(() =>
  import("./components/dialogs/UpdateDialog").then((mod) => ({ default: mod.UpdateDialog }))
);
const NexusDialog = lazy(() =>
  import("./components/dialogs/NexusDialog").then((mod) => ({ default: mod.NexusDialog }))
);
const BottingDialog = lazy(() =>
  import("./components/dialogs/BottingDialog").then((mod) => ({ default: mod.BottingDialog }))
);
const GeneratorDialog = lazy(() =>
  import("./components/dialogs/GeneratorDialog").then((mod) => ({ default: mod.GeneratorDialog }))
);
const VersionsDialog = lazy(() =>
  import("./components/dialogs/VersionsDialog").then((mod) => ({ default: mod.VersionsDialog }))
);
const ScriptsDialog = lazy(() =>
  import("./components/dialogs/ScriptsDialog").then((mod) => ({ default: mod.ScriptsDialog }))
);

function PanelFallback() {
  return (
    <div className="theme-panel theme-border flex flex-1 items-center justify-center rounded-[24px]">
      <div className="text-sm theme-muted">Loading...</div>
    </div>
  );
}

function StartupScreen() {
  return (
    <div className="startup-screen">
      <img src={appIcon} alt="" className="startup-screen__logo" />
    </div>
  );
}

function AppContent() {
  const t = useTr();
  const store = useStore();
  const [currentSection, setCurrentSection] = useState<AppSection>("accounts");
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const milestoneShownRef = useRef(false);
  const showAccountSidebar = store.sidebarOpen && store.selectedAccounts.length > 0;
  const hasCheckedForUpdatesRef = useRef(false);
  const updateCheckInFlightRef = useRef(false);
  const updatePromptArmedAtRef = useRef<number>(Date.now() + BACKGROUND_UPDATE_PROMPT_ARM_DELAY_MS);
  const lastSeenUpdateVersionRef = useRef<string | null>(null);
  const errorLower = (store.error || "").toLowerCase();
  const showCloseRobloxAction =
    errorLower.includes("failed to enable multi roblox") ||
    (errorLower.includes("multi roblox") && errorLower.includes("close all roblox process"));
  const anyModalOpen =
    store.importDialogOpen ||
    store.accountFieldsOpen ||
    store.accountUtilsOpen ||
    !!store.missingAssets ||
    store.themeEditorOpen ||
    store.bottingDialogOpen ||
    store.generatorDialogOpen ||
    (ENABLE_NEXUS && store.nexusOpen) ||
    store.scriptsOpen ||
    store.updateDialogOpen ||
    store.firstRunWalkthroughOpen ||
    !!store.modal ||
    milestoneOpen;

  useEffect(() => {
    if (
      !store.initialized ||
      store.needsPassword ||
      store.encryptionSetupOpen ||
      store.firstRunWalkthroughOpen ||
      milestoneShownRef.current ||
      window.localStorage.getItem(USER_MILESTONE_STORAGE_KEY) === "true"
    ) return;
    milestoneShownRef.current = true;
    setMilestoneOpen(true);
  }, [store.encryptionSetupOpen, store.firstRunWalkthroughOpen, store.initialized, store.needsPassword]);

  useEffect(() => {
    if (!store.initialized || store.needsPassword || store.firstRunWalkthroughOpen) return;
    if (hasCheckedForUpdatesRef.current) return;
    hasCheckedForUpdatesRef.current = true;
    const timer = window.setTimeout(() => {
      if (document.hidden || updateCheckInFlightRef.current) return;
      updateCheckInFlightRef.current = true;
      void store.checkForUpdates(false, undefined, { openDialog: false }).finally(() => {
        updateCheckInFlightRef.current = false;
      });
    }, INITIAL_UPDATE_CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [store.checkForUpdates, store.firstRunWalkthroughOpen, store.initialized, store.needsPassword]);

  useEffect(() => {
    if (!store.initialized || store.needsPassword || store.firstRunWalkthroughOpen) return;
    const interval = window.setInterval(() => {
      if (document.hidden || updateCheckInFlightRef.current) return;
      updateCheckInFlightRef.current = true;
      void store.checkForUpdates(false, undefined, { openDialog: false }).finally(() => {
        updateCheckInFlightRef.current = false;
      });
    }, BACKGROUND_UPDATE_CHECK_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [store.checkForUpdates, store.firstRunWalkthroughOpen, store.initialized, store.needsPassword]);

  useEffect(() => {
    const version = store.updateInfo?.version ?? null;
    if (!version) return;

    if (lastSeenUpdateVersionRef.current === version) {
      return;
    }

    const shouldAutoOpen =
      Date.now() >= updatePromptArmedAtRef.current &&
      lastSeenUpdateVersionRef.current !== version;

    lastSeenUpdateVersionRef.current = version;

    if (shouldAutoOpen) {
      store.setUpdateDialogOpen(true);
    }
  }, [store.setUpdateDialogOpen, store.updateInfo?.version]);

  useEffect(() => {
    function handleNativeContextMenu(event: MouseEvent) {
      event.preventDefault();
    }

    document.addEventListener("contextmenu", handleNativeContextMenu);
    return () => document.removeEventListener("contextmenu", handleNativeContextMenu);
  }, []);

  useEffect(() => {
    if (store.serverListOpen) {
      setCurrentSection("servers");
      store.setServerListOpen(false);
    }
  }, [store.serverListOpen, store.setServerListOpen]);

  useEffect(() => {
    if (store.settingsOpen) {
      setCurrentSection("settings");
      store.setSettingsOpen(false);
    }
  }, [store.settingsOpen, store.setSettingsOpen]);

  useEffect(() => {
    if (!store.initialized) return;

    if (!import.meta.env.PROD) {
      void disableAutostart().catch(() => {});
      return;
    }

    const desired = store.settings?.General?.StartOnPCStartup;
    if (!desired) return;

    void isAutostartEnabled()
      .then((enabled) => {
        if (desired === "true" && !enabled) {
          return enableAutostart();
        }
        if (desired !== "true" && enabled) {
          return disableAutostart();
        }
        return undefined;
      })
      .catch(() => {});
  }, [store.initialized, store.settings?.General?.StartOnPCStartup]);

  if (!store.initialized) {
    return <StartupScreen />;
  }

  if (store.needsPassword) {
    return <PasswordScreen />;
  }

  if (store.encryptionSetupOpen) {
    return <EncryptionSetupScreen />;
  }

    return (
      <div className="theme-app flex h-screen flex-col">
      <ModalWindowControls visible={anyModalOpen} />
      <TitleBar controlsHidden={anyModalOpen} />
      <UpdateBanner />

      {store.error && (
        <div className="mx-4 mt-3 rounded-2xl border border-red-500/25 bg-red-500/8 px-4 py-3 text-sm text-red-300 flex items-center justify-between animate-fade-in shadow-[0_18px_42px_rgba(127,29,29,0.16)]">
          <span className="truncate">{store.error}</span>
          <div className="ml-2 flex items-center gap-2 shrink-0">
            {showCloseRobloxAction && (
              <button
                onClick={() => store.killAllRobloxProcesses()}
                className="px-2 py-1 rounded-md bg-red-500/20 border border-red-500/30 text-red-300 hover:bg-red-500/30 transition-colors animate-pulse"
              >
                {t("Close Roblox")}
              </button>
            )}
            <button
              onClick={() => store.setError(null)}
              className="text-red-500/60 hover:text-red-400 transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      <div className="app-flow-shell flex flex-1 min-h-0">
        <AppSidebarNav currentSection={currentSection} onNavigate={setCurrentSection} />

        <div className="workspace-shell min-w-0 flex-1">
          {currentSection === "accounts" ? (
            <>
              <div className="relative">
                <Toolbar />
                <GlobalSearchPanel onNavigateSection={setCurrentSection} />
              </div>
              <div className="account-stage flex flex-1 min-h-0 gap-4">
                <AccountList />
                {showAccountSidebar && <DetailSidebar />}
              </div>
            </>
          ) : currentSection === "servers" ? (
            <Suspense fallback={<PanelFallback />}>
              <ServerListScreen />
            </Suspense>
          ) : (
            <Suspense fallback={<PanelFallback />}>
              <SettingsScreen
                onRequestEncryptionSetup={() => {
                  setCurrentSection("accounts");
                  store.openEncryptionSetupFromSettings();
                }}
                requestedTab={store.requestedSettingsTab}
                onRequestedTabHandled={() => store.setRequestedSettingsTab(null)}
              />
            </Suspense>
          )}
        </div>
      </div>

      <StatusBar />

      <ContextMenu />

      {store.toasts.length > 0 && (
        <div className="fixed bottom-10 right-4 z-[60] flex flex-col gap-1.5">
          {store.toasts.map((toast) => (
            <div
              key={toast.id}
              className="theme-panel theme-border min-w-[260px] max-w-[360px] rounded-lg px-4 py-3 text-xs shadow-xl backdrop-blur-lg animate-toast"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="text-zinc-100">{toast.message}</div>
                <button
                  type="button"
                  onClick={() => store.dismissToast(toast.id)}
                  className="shrink-0 text-zinc-500 hover:text-zinc-300 transition-colors"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
              {toast.actions.length > 0 && (
                <div className="mt-2 flex items-center gap-2">
                  {toast.actions.map((action, index) => (
                    <button
                      key={`${toast.id}-${index}`}
                      type="button"
                      onClick={() => {
                        void action.onClick();
                        store.dismissToast(toast.id);
                      }}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        action.intent === "primary"
                          ? "bg-sky-500/18 text-sky-300 hover:bg-sky-500/26"
                          : action.intent === "danger"
                            ? "bg-red-500/16 text-red-300 hover:bg-red-500/24"
                            : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                      }`}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Suspense fallback={null}>
        {store.importDialogOpen && (
          <ImportDialog
            open={store.importDialogOpen}
            onClose={() => store.setImportDialogOpen(false)}
            defaultTab={store.importDialogTab}
          />
        )}

        {store.accountFieldsOpen && (
          <AccountFieldsDialog
            open={store.accountFieldsOpen}
            onClose={() => store.setAccountFieldsOpen(false)}
          />
        )}

        {store.accountUtilsOpen && (
          <AccountUtilsDialog
            open={store.accountUtilsOpen}
            onClose={() => store.setAccountUtilsOpen(false)}
          />
        )}

        {store.missingAssets && <MissingAssetsDialog />}

        {store.themeEditorOpen && (
          <ThemeEditorDialog
            open={store.themeEditorOpen}
            onClose={() => store.setThemeEditorOpen(false)}
          />
        )}

        {store.bottingDialogOpen && (
          <BottingDialog
            open={store.bottingDialogOpen}
            onClose={() => store.setBottingDialogOpen(false)}
          />
        )}

        {store.generatorDialogOpen && (
          <GeneratorDialog
            open={store.generatorDialogOpen}
            onClose={() => store.setGeneratorDialogOpen(false)}
          />
        )}

        {store.versionsDialogOpen && (
          <VersionsDialog
            open={store.versionsDialogOpen}
            onClose={() => store.setVersionsDialogOpen(false)}
          />
        )}
      </Suspense>

      <IsolationProgressOverlay />

      <Suspense fallback={null}>
        {ENABLE_NEXUS && store.nexusOpen && (
          <NexusDialog
            open={store.nexusOpen}
            onClose={() => store.setNexusOpen(false)}
          />
        )}

        {store.scriptsOpen && (
          <ScriptsDialog
            open={store.scriptsOpen}
            onClose={() => store.setScriptsOpen(false)}
          />
        )}

        {store.updateDialogOpen && <UpdateDialog />}
      </Suspense>

      {store.firstRunWalkthroughOpen && <FirstRunWalkthrough />}

      {milestoneOpen && <UserMilestoneDialog onContinue={() => {
        window.localStorage.setItem(USER_MILESTONE_STORAGE_KEY, "true");
        setMilestoneOpen(false);
      }} />}

      {store.modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={store.closeModal}
        >
          <div
            className="theme-panel theme-border rounded-xl p-5 max-w-2xl w-full mx-4 max-h-[80vh] flex flex-col shadow-2xl animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--panel-fg)]">{store.modal.title}</h3>
              <button
                onClick={store.closeModal}
                className="theme-muted hover:opacity-100 transition-opacity"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <pre className="theme-input text-xs font-mono rounded-lg p-4 overflow-auto flex-1">
              {store.modal.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <StoreProvider>
      <PromptProvider>
        <AppContent />
      </PromptProvider>
    </StoreProvider>
  );
}

export default App;
