import { useStore } from "../../store";
import { useTr } from "../../i18n/text";

export function UpdateBanner() {
  const t = useTr();
  const store = useStore();

  if (!store.updateInfo) return null;

  return (
    <div className="update-strip">
      <div className="flex items-center gap-2 min-w-0">
        <span aria-hidden="true" className="brand-mark h-4 w-4 shrink-0" />
        <span className="truncate">
          {t("Required update available: v{{version}}", { version: store.updateInfo.version })}
        </span>
      </div>
      <button
        onClick={() => store.setUpdateDialogOpen(true)}
        className="plain-action"
      >
        {t("Update Required")}
      </button>
    </div>
  );
}
