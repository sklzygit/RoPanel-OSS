
import type { TabId } from "./types";
import { useTr } from "../../i18n/text";
import { Server, Gamepad2, Star, Clock, Save } from "lucide-react";

export interface TabBarProps {
  activeTab: TabId;
  onTabChange: (id: TabId) => void;
}

export function TabBar({
  activeTab,
  onTabChange,
}: TabBarProps) {
  const t = useTr();
  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    {
      id: "servers",
      label: "Public servers",
      icon: <Server size={14} strokeWidth={1.5} />,
    },
    {
      id: "saved",
      label: "Saved Servers",
      icon: <Save size={14} strokeWidth={1.5} />,
    },
    {
      id: "games",
      label: "Games",
      icon: <Gamepad2 size={14} strokeWidth={1.5} />,
    },
    {
      id: "favorites",
      label: "Favorites",
      icon: <Star size={14} strokeWidth={1.5} />,
    },
    {
      id: "recent",
      label: "Recent",
      icon: <Clock size={14} strokeWidth={1.5} />,
    },
  ];

  return (
    <nav className="server-tabs" aria-label={t("Servers")}>
      {tabs.map(tab => (
        <button key={tab.id} aria-current={activeTab === tab.id ? "page" : undefined}
          onClick={() => onTabChange(tab.id)}>
          {tab.icon}{t(tab.label)}
        </button>
      ))}
    </nav>
  );
}
