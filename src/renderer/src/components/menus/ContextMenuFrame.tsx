import type { ReactElement, ReactNode } from "react";

export interface MenuPosition {
  x: number;
  y: number;
}

export function ContextMenuFrame({
  ariaLabel,
  children,
  position,
}: {
  ariaLabel: string;
  children: ReactNode;
  position: MenuPosition;
}): ReactElement {
  return (
    <div
      aria-label={ariaLabel}
      className="context-menu"
      onContextMenu={(event) => event.preventDefault()}
      onMouseDown={(event) => event.stopPropagation()}
      role="menu"
      style={{ left: position.x, top: position.y }}
      tabIndex={-1}
    >
      {children}
    </div>
  );
}
