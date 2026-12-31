import { useState, useEffect, useRef, type ReactNode } from "react";
import { useSettings } from "../../hooks/useSettings";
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

  const sections: { name: string; ids: SettingsScreenTabId[] }[] = [
    { name: "Preferences", ids: ["general", "optimization", "versions", "isolation"] },
    { name: "Tools", ids: ["watcher", "generator", "developer", "webserver"] },
    { name: "System", ids: ["diagnostics", "miscellaneous"] },
  ];
  return (
    <section data-tour="settings-screen" className="preferences surface-page">
      <header className="page-heading">
        <h1>{t("Settings")}</h1>
        {s.saving && <span role="status">{t("Saving...")}</span>}
      </header>
      <div className="preferences-layout">
        <nav aria-label={t("Settings")}>
          {sections.map(section => (
            <div key={section.name}>
              <h3>{t(section.name)}</h3>
              {section.ids.map(id => {
                const tab = visibleTabs.find(item => item.id === id);
                return tab && (
                  <button key={id} aria-current={activeTab === id ? "page" : undefined}
                    onClick={() => setActiveTab(id)}>
                    {tab.icon}{t(tab.label)}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="preference-scroll" ref={scrollRef}>
          <div className="preference-sheet">
            <h2>{t(visibleTabs.find(tab => tab.id === activeTab)?.label || "General")}</h2>
            <TabContent activeTab={activeTab} s={s} loaded={s.loaded}
              onRequestEncryptionSetup={onRequestEncryptionSetup} />
          </div>
        </div>
      </div>
    </section>
  );
}
