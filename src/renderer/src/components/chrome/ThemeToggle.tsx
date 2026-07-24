import { Monitor, Moon, Sun } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import {
  setThemeMode,
  themeModeLabel,
  useThemeMode,
  type ThemeMode,
} from "../../state/themeModeStore.js";

export function ThemeToggle(): ReactElement {
  const themeMode = useThemeMode();
  const label = themeModeLabel(themeMode);
  const accessibleLabel = `Theme: ${label}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={accessibleLabel}
            data-workspace-toolbar-control="theme"
            size="icon-lg"
            type="button"
            variant="outline"
          />
        }
      >
        <ThemeIcon mode={themeMode} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            onValueChange={(value) => setThemeMode(value as ThemeMode)}
            value={themeMode}
          >
            <DropdownMenuRadioItem
              closeOnClick
              data-workspace-toolbar-control="theme"
              value="system"
            >
              <Monitor />
              System
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem
              closeOnClick
              data-workspace-toolbar-control="theme"
              value="light"
            >
              <Sun />
              Light
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem closeOnClick data-workspace-toolbar-control="theme" value="dark">
              <Moon />
              Dark
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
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
