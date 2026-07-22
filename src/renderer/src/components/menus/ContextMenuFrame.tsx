import { useMemo, type ReactElement, type ReactNode } from "react";
import { ContextMenu, ContextMenuContent } from "../ui/context-menu.js";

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
    <ContextMenu
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <ContextMenuContent
        anchor={anchor}
        aria-label={ariaLabel}
        className="context-menu"
        collisionPadding={8}
        positionerClassName="context-menu-positioner"
        onContextMenu={(event) => event.preventDefault()}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {children}
      </ContextMenuContent>
    </ContextMenu>
  );
}
