import { Monitor, Moon, Sun } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import {
  cycleThemeMode,
  themeModeLabel,
  useThemeMode,
  type ThemeMode,
} from "../../state/themeModeStore.js";

export function ThemeToggle(): ReactElement {
  const themeMode = useThemeMode();
  const label = themeModeLabel(themeMode);
  const accessibleLabel = `Theme: ${label}`;

  return (
    <Tooltip>
      <TooltipTrigger
        data-slot="button"
        render={
          <Button
            aria-label={accessibleLabel}
            onClick={cycleThemeMode}
            size="icon-lg"
            type="button"
            variant="outline"
          />
        }
      >
        <ThemeIcon mode={themeMode} />
      </TooltipTrigger>
      <TooltipContent>{accessibleLabel}</TooltipContent>
    </Tooltip>
  );
}

function ThemeIcon({ mode }: { mode: ThemeMode }): ReactElement {
  if (mode === "system") {
    return <Monitor data-icon="inline-start" />;
  }
  if (mode === "light") {
    return <Sun data-icon="inline-start" />;
  }
  return <Moon data-icon="inline-start" />;
}
