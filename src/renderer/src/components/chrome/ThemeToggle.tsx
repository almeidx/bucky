import { Monitor, Moon, Sun } from "lucide-react";
import { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
import {
  cycleThemeMode,
  themeModeLabel,
  useThemeMode,
  type ThemeMode,
} from "../../state/themeModeStore.js";

export function ThemeToggle(): ReactElement {
  const themeMode = useThemeMode();
  const label = themeModeLabel(themeMode);

  return (
    <AppButton
      aria-label={`Theme: ${label}`}
      className="icon-button subtle"
      onClick={cycleThemeMode}
      title={`Theme: ${label}`}
    >
      <ThemeIcon mode={themeMode} />
    </AppButton>
  );
}

function ThemeIcon({ mode }: { mode: ThemeMode }): ReactElement {
  if (mode === "system") {
    return <Monitor />;
  }
  if (mode === "light") {
    return <Sun />;
  }
  return <Moon />;
}
