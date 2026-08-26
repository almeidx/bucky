import { useId, useRef, type ReactElement, type ReactNode } from "react";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "../ui/context-menu.js";

export function ContextMenuTargetFrame({
  ariaLabel,
  children,
  open,
  trigger,
  onOpenChange,
  onOpenChangeComplete,
}: {
  ariaLabel: string;
  children: ReactNode;
  open: boolean;
  trigger: ReactElement;
  onOpenChange(open: boolean): void;
  onOpenChangeComplete?(open: boolean, returnFocusTarget: HTMLElement | null): void;
}): ReactElement {
  const contentId = useId();
  const focusedBeforeOpenRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  return (
    <ContextMenu
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          const triggerElement = triggerRef.current;
          const activeElement = document.activeElement;
          focusedBeforeOpenRef.current = triggerElement?.matches(
            "button, a, input, select, textarea, [tabindex]",
          )
            ? triggerElement
            : activeElement instanceof HTMLElement && activeElement !== document.body
              ? activeElement
              : null;
        }
        onOpenChange(nextOpen);
      }}
      onOpenChangeComplete={(open) =>
        onOpenChangeComplete?.(
          open,
          contextMenuReturnFocusTarget(triggerRef.current, focusedBeforeOpenRef.current),
        )
      }
    >
      <ContextMenuTrigger
        aria-controls={open ? contentId : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        ref={triggerRef}
        render={trigger}
      />
      <ContextMenuContent
        aria-label={ariaLabel}
        id={contentId}
        finalFocus={(interactionType) => {
          if (
            interactionType === "mouse" ||
            interactionType === "touch" ||
            interactionType === "pen"
          ) {
            return false;
          }
          const focusedBeforeOpen = focusedBeforeOpenRef.current;
          if (focusedBeforeOpen?.isConnected) {
            return focusedBeforeOpen;
          }
          const triggerElement = triggerRef.current;
          if (!triggerElement) {
            return false;
          }
          if (triggerElement.matches("button, a, input, select, textarea, [tabindex]")) {
            return triggerElement;
          }
          return triggerElement.closest<HTMLElement>('[role="grid"]') ?? false;
        }}
        onContextMenu={(event) => event.preventDefault()}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {children}
      </ContextMenuContent>
    </ContextMenu>
  );
}

function contextMenuReturnFocusTarget(
  triggerElement: HTMLElement | null,
  focusedBeforeOpen: HTMLElement | null,
): HTMLElement | null {
  if (triggerElement?.matches("button, a, input, select, textarea, [tabindex]")) {
    return triggerElement;
  }
  if (focusedBeforeOpen?.isConnected) {
    return focusedBeforeOpen;
  }
  return triggerElement?.closest<HTMLElement>('[role="grid"]') ?? null;
}
