import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Tooltip } from "../ui/Tooltip";

const APPEARANCE_KEY = "ropanel:appearance";
type Appearance = "light" | "dark";

function readAppearance(): Appearance {
  const saved = window.localStorage.getItem(APPEARANCE_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyAppearance(appearance: Appearance) {
  document.documentElement.dataset.appearance = appearance;
}

export function AppearanceToggle() {
  const [appearance, setAppearance] = useState<Appearance>(() => readAppearance());

  useEffect(() => {
    applyAppearance(appearance);
    window.localStorage.setItem(APPEARANCE_KEY, appearance);
  }, [appearance]);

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
