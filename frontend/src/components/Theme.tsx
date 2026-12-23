import { Moon, Sun } from "lucide-react";
export function Theme() {
  return (
    <button
      className="modeButton"
      type="button"
      aria-label="Toggle light and dark theme"
      title="Toggle light and dark theme"
      onClick={() => {
        const root = document.documentElement;
        const theme = root.dataset.theme === "dark" ? "light" : "dark";
        root.dataset.theme = theme;
        try {
          localStorage.setItem("loopkind:theme", theme);
        } catch {}
      }}
    >
      <Moon size={19} />
      <Sun size={19} />
    </button>
  );
}
