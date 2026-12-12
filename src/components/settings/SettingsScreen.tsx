import { useState, useEffect, useRef, type ReactNode } from "react";
import { useSettings } from "../../hooks/useSettings";
import { TabBar } from "./TabBar";
import { TabContent } from "./TabContent";
import { useTr } from "../../i18n/text";
import { ENABLE_WEBSERVER } from "../../featureFlags";
import { Settings as SettingsIcon, Code, Gauge, Server, Eye, Sparkles, ShieldCheck, Package, MoreHorizontal, Activity } from "lucide-react";
import type { SettingsTabTarget } from "../../store";

export type SettingsScreenTabId =
  | "general"
  | "developer"
  | "webserver"
  | "watcher"
  | "generator"
  | "isolation"
  | "versions"
  | "diagnostics"
  | "optimization"
  | "miscellaneous";

export interface SettingsScreenTabDef {
  id: SettingsScreenTabId;
  label: string;
  icon: ReactNode;
  hidden?: boolean;
}

export function SettingsScreen({
  onRequestEncryptionSetup,
  requestedTab,
  onRequestedTabHandled,
}: {
  onRequestEncryptionSetup?: () => void;
  requestedTab?: SettingsTabTarget | null;
  onRequestedTabHandled?: () => void;
}) {
  const t = useTr();
  const [activeTab, setActiveTab] = useState<SettingsScreenTabId>("general");
  const s = useSettings();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    s.load();
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [activeTab]);

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
      onRequestedTabHandled?.();
    }
  }, [requestedTab, onRequestedTabHandled]);

  const devMode = s.getBool("Developer", "DevMode");
  const wsEnabled = s.getBool("Developer", "EnableWebServer");

  const tabs: SettingsScreenTabDef[] = [
    { id: "general", label: "General", icon: <SettingsIcon size={15} strokeWidth={1.5} /> },
    { id: "developer", label: "Developer", icon: <Code size={15} strokeWidth={1.5} /> },
    {
      id: "webserver",
      label: "WebServer",
      icon: <Server size={15} strokeWidth={1.5} />,
      hidden: !ENABLE_WEBSERVER || (!devMode && !wsEnabled),
    },
    { id: "watcher", label: "Watcher", icon: <Eye size={15} strokeWidth={1.5} /> },
    { id: "generator", label: "Generator", icon: <Sparkles size={15} strokeWidth={1.5} /> },
    { id: "isolation", label: "Isolation", icon: <ShieldCheck size={15} strokeWidth={1.5} /> },
    { id: "versions", label: "Versions", icon: <Package size={15} strokeWidth={1.5} /> },
    { id: "diagnostics", label: "Diagnostics", icon: <Activity size={15} strokeWidth={1.5} /> },
    { id: "optimization", label: "Optimization", icon: <Gauge size={15} strokeWidth={1.5} /> },
    { id: "miscellaneous", label: "Misc", icon: <MoreHorizontal size={15} strokeWidth={1.5} /> },
  ];

  const visibleTabs = tabs.filter((tab) => !tab.hidden);

  useEffect(() => {
    if (visibleTabs.length === 0) return;
    if (!visibleTabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [activeTab, visibleTabs]);

  return (
    <div data-tour="settings-screen" className="accounts-list-shell flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-5 pt-5 pb-3 shrink-0 flex items-center justify-between">
        <div>
          <div className="toolbar-eyebrow">{t("Settings")}</div>
          <div className="toolbar-title">{t("Application Settings")}</div>
        </div>
        {s.saving && (
          <span className="text-[10px] text-zinc-600 animate-pulse">{t("saving...")}</span>
        )}
      </div>

      <TabBar tabs={visibleTabs as any} activeTab={activeTab as any} onTabChange={setActiveTab as any} />
      <div className="h-px bg-zinc-800/60 mx-5 mt-2.5 shrink-0" />

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 min-h-0">
        <TabContent
          activeTab={activeTab as any}
          s={s}
          loaded={s.loaded}
          onRequestEncryptionSetup={onRequestEncryptionSetup}
        />
      </div>
    </div>
  );
}
