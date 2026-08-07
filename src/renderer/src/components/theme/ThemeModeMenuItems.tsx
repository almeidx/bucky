import { useId, type ReactElement } from "react";
import {
  setThemeMode,
  themeModeFromValue,
  themeModeLabel,
  type ThemeMode,
} from "../../state/themeModeStore.js";
import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from "../ui/dropdown-menu.js";
import { ThemeModeIcon } from "./ThemeModeIcon.js";

const THEME_MODE_CHOICES: ReadonlyArray<{
  description: string;
  mode: ThemeMode;
}> = [
  { mode: "system", description: "Match your operating system" },
  { mode: "light", description: "Always use light appearance" },
  { mode: "dark", description: "Always use dark appearance" },
];

export function ThemeModeMenuItems({ mode }: { mode: ThemeMode }): ReactElement {
  const descriptionId = useId();

  return (
    <DropdownMenuRadioGroup
      value={mode}
      onValueChange={(value) => {
        const nextMode = themeModeFromValue(value);
        if (nextMode) {
          setThemeMode(nextMode);
        }
      }}
    >
      {THEME_MODE_CHOICES.map((choice) => {
        const label = themeModeLabel(choice.mode);
        return (
          <DropdownMenuRadioItem
            key={choice.mode}
            aria-describedby={`${descriptionId}-${choice.mode}`}
            aria-label={label}
            closeOnClick
            data-workspace-toolbar-control="theme"
            value={choice.mode}
          >
            <ThemeModeIcon mode={choice.mode} />
            <span className="flex min-w-0 flex-col">
              <span>{label}</span>
              <span className="text-muted-foreground" id={`${descriptionId}-${choice.mode}`}>
                {choice.description}
              </span>
            </span>
          </DropdownMenuRadioItem>
        );
      })}
    </DropdownMenuRadioGroup>
  );
}
