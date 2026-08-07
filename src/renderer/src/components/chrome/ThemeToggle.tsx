import { ChevronDown } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import { themeModeLabel, useThemeMode } from "../../state/themeModeStore.js";
import { ThemeModeIcon } from "../theme/ThemeModeIcon.js";
import { ThemeModeMenuItems } from "../theme/ThemeModeMenuItems.js";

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
            size="lg"
            type="button"
            variant="outline"
          />
        }
      >
        <ThemeModeIcon data-icon="inline-start" mode={themeMode} />
        {label}
        <ChevronDown data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-60" align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <ThemeModeMenuItems mode={themeMode} />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
