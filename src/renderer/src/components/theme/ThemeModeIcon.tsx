import { Monitor, Moon, Sun, type LucideProps } from "lucide-react";
import type { ReactElement } from "react";
import type { ThemeMode } from "../../state/themeModeStore.js";

export function ThemeModeIcon({ mode, ...props }: LucideProps & { mode: ThemeMode }): ReactElement {
  if (mode === "system") {
    return <Monitor {...props} />;
  }
  if (mode === "light") {
    return <Sun {...props} />;
  }
  return <Moon {...props} />;
}
