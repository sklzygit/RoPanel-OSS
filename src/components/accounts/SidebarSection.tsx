import { useTr } from "../../i18n/text";

export function SidebarSection({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useTr();
  return (
    <div className="sidebar-section-card">
      <div className="sidebar-section-title">{t(title)}</div>
      {children}
    </div>
  );
}
