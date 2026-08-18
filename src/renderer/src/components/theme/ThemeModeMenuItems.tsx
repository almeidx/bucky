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
  const descriptionIdPrefix = useId();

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
        const descriptionId = `${descriptionIdPrefix}-${choice.mode}`;
        return (
          <DropdownMenuRadioItem
            key={choice.mode}
            aria-describedby={descriptionId}
            aria-label={label}
            closeOnClick
            data-workspace-toolbar-control="theme"
            value={choice.mode}
          >
            <ThemeModeIcon mode={choice.mode} />
            <span>{label}</span>
            <span className="sr-only" id={descriptionId}>
              {choice.description}
            </span>
          </DropdownMenuRadioItem>
        );
      })}
    </DropdownMenuRadioGroup>
  );
}
