import { useTr } from "../../i18n/text";

interface Tab<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

export function SlidingTabBar<T extends string>({
  tabs,
  activeTab,
  onTabChange,
}: {
  tabs: Tab<T>[];
  activeTab: T;
  onTabChange: (id: T) => void;
}) {
  const t = useTr();
  return (
    <div className="panel-tabs">
      {tabs.map(tab => (
        <button type="button" key={tab.id} aria-pressed={activeTab === tab.id}
          onClick={() => onTabChange(tab.id)}>
          {tab.icon}{t(tab.label)}
        </button>
      ))}
    </div>
  );
}
