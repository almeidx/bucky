import type { KeyboardEvent } from "react";

export function isDialogSubmitEvent(event: KeyboardEvent<HTMLInputElement>): boolean {
  return (
    event.key === "Enter" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
  );
}
