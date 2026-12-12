import { useMemo } from "react";
import { Search, User, Server, Settings, Sparkles, Palette, Download } from "lucide-react";
import { useStore } from "../../store";
import type { AppSection } from "./AppSidebarNav";
import { loadSavedServerTargets } from "../../serverTargets";
import { useTr } from "../../i18n/text";

export function GlobalSearchPanel({
  onNavigateSection,
}: {
  onNavigateSection: (section: AppSection) => void;
}) {
  const t = useTr();
  const store = useStore();
  const query = store.searchQuery.trim().toLowerCase();

  const results = useMemo(() => {
    if (!query) {
      return { accounts: [], savedTargets: [], actions: [] as SearchActionResult[] };
    }

    const accounts = store.accounts
      .filter((account) =>
        [account.Alias, account.Username, account.Description, account.Group, account.Fields?.Role]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(query))
      )
      .slice(0, 6);

    const savedTargets = loadSavedServerTargets()
      .filter((target) =>
        [target.name, target.placeId, target.jobId, target.launchData]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(query))
      )
      .slice(0, 6);

    const actionDefinitions: SearchActionResult[] = [
      {
        key: "open-servers",
        label: t("Open Servers"),
        sublabel: t("Jump to server browser"),
        icon: <Server size={14} strokeWidth={1.7} />,
        run: () => onNavigateSection("servers"),
      },
      {
        key: "open-settings",
        label: t("Open Settings"),
        sublabel: t("Application settings"),
        icon: <Settings size={14} strokeWidth={1.7} />,
        run: () => onNavigateSection("settings"),
      },
      {
        key: "open-diagnostics",
        label: t("Open Diagnostics"),
        sublabel: t("Reliability and health checks"),
        icon: <Sparkles size={14} strokeWidth={1.7} />,
        run: () => {
          store.setRequestedSettingsTab("diagnostics");
          onNavigateSection("settings");
        },
      },
      {
        key: "open-theme",
        label: t("Theme Editor"),
        sublabel: t("Adjust visual theme"),
        icon: <Palette size={14} strokeWidth={1.7} />,
        run: () => store.setThemeEditorOpen(true),
      },
      {
        key: "check-updates",
        label: t("Check for Updates"),
        sublabel: t("Run a manual update check"),
        icon: <Download size={14} strokeWidth={1.7} />,
        run: () => {
          void store.checkForUpdates(true, undefined, { openDialog: true });
        },
      },
    ].filter((action) =>
      `${action.label} ${action.sublabel}`.toLowerCase().includes(query)
    );

    return { accounts, savedTargets, actions: actionDefinitions.slice(0, 5) };
  }, [onNavigateSection, query, store]);

  if (!query) {
    return null;
  }

  const hasResults =
    results.accounts.length > 0 ||
    results.savedTargets.length > 0 ||
    results.actions.length > 0;

  return (
    <div className="theme-panel theme-border absolute left-0 right-0 top-[calc(100%+10px)] z-40 rounded-2xl border border-zinc-800/70 bg-zinc-950/90 p-2 shadow-2xl backdrop-blur-xl">
      {!hasResults ? (
        <div className="flex items-center gap-2 rounded-xl px-3 py-3 text-[12px] text-zinc-500">
          <Search size={14} strokeWidth={1.7} />
          <span>{t("No results")}</span>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {results.accounts.length > 0 && (
            <SearchSection title={t("Accounts")}>
              {results.accounts.map((account) => (
                <button
                  key={account.UserID}
                  type="button"
                  onClick={() => {
                    store.selectSingle(account.UserID);
                    onNavigateSection("accounts");
                    store.setSearchQuery("");
                  }}
                  className="flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-zinc-800/70"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-zinc-500">
                    <User size={14} strokeWidth={1.7} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] text-zinc-200">
                      {account.Alias || account.Username}
                    </span>
                    <span className="block truncate text-[10px] text-zinc-500">
                      @{account.Username}
                    </span>
                  </span>
                </button>
              ))}
            </SearchSection>
          )}

          {results.savedTargets.length > 0 && (
            <SearchSection title={t("Saved Servers")}>
              {results.savedTargets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => {
                    store.setPlaceId(target.placeId);
                    store.setJobId(target.jobId);
                    store.setLaunchData(target.launchData);
                    onNavigateSection("accounts");
                    store.setSearchQuery("");
                    store.addToast(t("Applied saved target"));
                  }}
                  className="flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-zinc-800/70"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-zinc-500">
                    <Server size={14} strokeWidth={1.7} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] text-zinc-200">{target.name}</span>
                    <span className="block truncate text-[10px] text-zinc-500 font-mono">
                      p:{target.placeId || "-"} {target.jobId ? `j:${target.jobId}` : ""}
                    </span>
                  </span>
                </button>
              ))}
            </SearchSection>
          )}

          {results.actions.length > 0 && (
            <SearchSection title={t("Actions")}>
              {results.actions.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  onClick={() => {
                    action.run();
                    store.setSearchQuery("");
                  }}
                  className="flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-zinc-800/70"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-zinc-500">{action.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] text-zinc-200">{action.label}</span>
                    <span className="block truncate text-[10px] text-zinc-500">{action.sublabel}</span>
                  </span>
                </button>
              ))}
            </SearchSection>
          )}
        </div>
      )}
    </div>
  );
}

function SearchSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-600">
        {title}
      </div>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}

interface SearchActionResult {
  key: string;
  label: string;
  sublabel: string;
  icon: React.ReactNode;
  run: () => void;
}
