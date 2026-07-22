import { ContextMenu } from "@base-ui/react/context-menu";
import { useMemo, type ReactElement, type ReactNode } from "react";

export interface MenuPosition {
  x: number;
  y: number;
}

export function ContextMenuFrame({
  ariaLabel,
  children,
  onClose,
  position,
}: {
  ariaLabel: string;
  children: ReactNode;
  onClose(): void;
  position: MenuPosition;
}): ReactElement {
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () =>
        DOMRect.fromRect({
          height: 0,
          width: 0,
          x: position.x,
          y: position.y,
        }),
    }),
    [position.x, position.y],
  );

  return (
    <ContextMenu.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <ContextMenu.Portal>
        <ContextMenu.Positioner
          anchor={anchor}
          className="context-menu-positioner"
          collisionPadding={8}
        >
          <ContextMenu.Popup
            aria-label={ariaLabel}
            className="context-menu"
            onContextMenu={(event) => event.preventDefault()}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {children}
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
