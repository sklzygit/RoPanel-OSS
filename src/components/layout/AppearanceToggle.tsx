import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useTr } from "../../i18n/text";
import { Tooltip } from "../ui/Tooltip";

const APPEARANCE_KEY = "ropanel:porcelain-appearance";
type Appearance = "light" | "dark";

function readAppearance(): Appearance {
  const saved = window.localStorage.getItem(APPEARANCE_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return "light";
}

function applyAppearance(appearance: Appearance) {
  document.documentElement.dataset.appearance = appearance;
}

applyAppearance(readAppearance());

export function AppearanceToggle({ choices = false }: { choices?: boolean }) {
  const t = useTr();
  const [appearance, setAppearance] = useState<Appearance>(() => readAppearance());

  useEffect(() => {
    applyAppearance(appearance);
    window.localStorage.setItem(APPEARANCE_KEY, appearance);
  }, [appearance]);

  if (choices) return (
    <div className="appearance-choices">
      <button aria-pressed={appearance === "light"} onClick={() => setAppearance("light")}><Sun size={17}/>{t("Light")}</button>
      <button aria-pressed={appearance === "dark"} onClick={() => setAppearance("dark")}><Moon size={17}/>{t("Dark")}</button>
    </div>
  );

  const next = appearance === "dark" ? "light" : "dark";
  return (
    <Tooltip content={`Use ${next} mode`} side="bottom">
      <button
        type="button"
        className="appearance-toggle"
        onClick={() => setAppearance(next)}
        aria-label={`Use ${next} mode`}
      >
        {appearance === "dark" ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    </Tooltip>
  );
}
