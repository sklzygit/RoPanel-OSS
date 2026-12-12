import { useState, useEffect, useRef } from "react";
import type { UseSettingsReturn } from "../../hooks/useSettings";
import type { TabId } from "./SettingsDialog";
import { TAB_ORDER } from "./SettingsDialog";
import { GeneralTab } from "./GeneralTab";
import { DeveloperTab } from "./DeveloperTab";
import { OptimizationTab } from "./OptimizationTab";
import { WebServerTab } from "./WebServerTab";
import { WatcherTab } from "./WatcherTab";
import { GeneratorTab } from "./GeneratorTab";
import { IsolationTab } from "./IsolationTab";
import { VersionsTab } from "./VersionsTab";
import { MiscellaneousTab } from "./MiscellaneousTab";
import { DiagnosticsTab } from "./DiagnosticsTab";
import { useTr } from "../../i18n/text";

export function TabContent({
  activeTab,
  s,
  loaded,
  onRequestEncryptionSetup,
}: {
  activeTab: TabId;
  s: UseSettingsReturn;
  loaded: boolean;
  onRequestEncryptionSetup?: () => void;
}) {
  const t = useTr();
  const prevTab = useRef(activeTab);
  const [animKey, setAnimKey] = useState(0);
  const [direction, setDirection] = useState<"left" | "right">("right");

  useEffect(() => {
    if (activeTab === prevTab.current) return;
    const prevIdx = TAB_ORDER.indexOf(prevTab.current);
    const nextIdx = TAB_ORDER.indexOf(activeTab);
    setDirection(nextIdx > prevIdx ? "right" : "left");
    setAnimKey((k) => k + 1);
    prevTab.current = activeTab;
  }, [activeTab]);

  if (!loaded) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-sm text-zinc-600">{t("Loading settings...")}</div>
      </div>
    );
  }

  const enterClass = direction === "right"
    ? "settings-slide-in-right"
    : "settings-slide-in-left";

  function renderActiveTab() {
    switch (activeTab) {
      case "general":
        return <GeneralTab s={s} />;
      case "developer":
        return <DeveloperTab s={s} />;
      case "webserver":
        return <WebServerTab s={s} />;
      case "watcher":
        return <WatcherTab s={s} />;
      case "generator":
        return <GeneratorTab s={s} />;
      case "isolation":
        return <IsolationTab s={s} />;
      case "versions":
        return <VersionsTab s={s} />;
      case "diagnostics":
        return <DiagnosticsTab />;
      case "optimization":
        return <OptimizationTab s={s} />;
      case "miscellaneous":
        return <MiscellaneousTab s={s} onRequestEncryptionSetup={onRequestEncryptionSetup} />;
      default:
        return null;
    }
  }

  return (
    <div
      key={`${activeTab}-${animKey}`}
      className={TAB_ORDER.includes(activeTab) ? enterClass : ""}
    >
      {renderActiveTab()}
    </div>
  );
}
