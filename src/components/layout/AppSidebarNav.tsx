import {
  Cog,
  Layers3,
  Server,
} from "lucide-react";
import { APP_NAME } from "../../brand";
import { useTr } from "../../i18n/text";
import appIcon from "../../../icon.png";

export type AppSection = "accounts" | "servers" | "settings";

export function AppSidebarNav({
  currentSection,
  onNavigate,
}: {
  currentSection: AppSection;
  onNavigate: (section: AppSection) => void;
}) {
  const t = useTr();

  const items = [
    {
      label: t("Accounts"),
      icon: Layers3,
      active: currentSection === "accounts",
      onClick: () => onNavigate("accounts"),
    },
    {
      label: t("Servers"),
      icon: Server,
      active: currentSection === "servers",
      onClick: () => onNavigate("servers"),
    },
    {
      label: t("Settings"),
      icon: Cog,
      active: currentSection === "settings",
      onClick: () => onNavigate("settings"),
    },
  ];

  return (
    <aside className="nav-rail shrink-0">
      <div className="nav-brand">
        <div className="flex items-center gap-3">
          <img src={appIcon} alt="" className="h-7 w-7 rounded-[8px] object-cover shrink-0" />
          <div className="nav-brand-title">{APP_NAME}</div>
        </div>
      </div>

      <nav className="mt-8 flex flex-col gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              onClick={item.onClick}
              className={`nav-link ${item.active ? "nav-link-active" : ""}`}
              type="button"
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
