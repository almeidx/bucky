import type { KeyboardEvent, ReactElement, RefObject } from "react";
import { Input } from "../ui/input.js";
import { commandPaletteKeyboardPlan } from "./commandPaletteKeyboardPlan.js";

interface CommandPaletteInputProps {
  actionCount: number;
  activeActionValue?: string;
  activeIndex: number;
  activeResultId?: string;
  inputRef: RefObject<HTMLInputElement | null>;
  resultsId: string;
  value: string;
  onAction(value: string): Promise<void>;
  onActiveIndexChange(activeIndex: number): void;
  onChange(value: string): void;
  onClose(): void;
}

export function CommandPaletteInput({
  actionCount,
  activeActionValue,
  activeIndex,
  activeResultId,
  inputRef,
  resultsId,
  value,
  onAction,
  onActiveIndexChange,
  onChange,
  onClose,
}: CommandPaletteInputProps): ReactElement {
  return (
    <Input
      aria-activedescendant={activeResultId}
      aria-autocomplete="list"
      aria-controls={resultsId}
      aria-label="Command palette"
      className="h-[42px] px-2.5"
      ref={inputRef}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        const plan = commandPaletteKeyboardPlan({
          actionCount,
          activeActionValue,
          activeIndex,
          key: event.key,
        });
        if (plan.preventDefault) {
          event.preventDefault();
        }
        if (plan.kind === "close") {
          onClose();
          return;
        }
        if (plan.kind === "set-active-index") {
          onActiveIndexChange(plan.activeIndex);
          return;
        }
        if (plan.kind === "run-active") {
          void onAction(plan.value);
        }
      }}
    />
  );
}
