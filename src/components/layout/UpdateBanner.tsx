import { useStore } from "../../store";
import { useTr } from "../../i18n/text";
import appIcon from "../../../icon.png";

export function UpdateBanner() {
  const t = useTr();
  const store = useStore();

  if (!store.updateInfo) return null;

  return (
    <div className="flex items-center justify-between px-4 py-1.5 bg-sky-600/15 border-b border-sky-500/20 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <img src={appIcon} alt="" className="h-4 w-4 rounded-[4px] object-cover shrink-0" />
        <span className="text-xs text-sky-300 truncate">
          {t("Required update available: v{{version}}", { version: store.updateInfo.version })}
        </span>
      </div>
      <button
        onClick={() => store.setUpdateDialogOpen(true)}
        className="text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
      >
        {t("Update Required")}
      </button>
    </div>
  );
}
