import type { ReactElement, ReactNode } from "react";
import { ScrollArea } from "#components/ui/scroll-area";

export const DIALOG_FORM_LAYOUT_CLASS_NAME =
  "grid max-h-[calc(82vh-2rem)] min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-4 overflow-hidden";

interface DialogScrollableBodyProps {
  children: ReactNode;
}

export function DialogScrollableBody({ children }: DialogScrollableBodyProps): ReactElement {
  return (
    <ScrollArea className="min-h-0" viewportClassName="pr-3">
      <div className="flex flex-col gap-4 pb-4">{children}</div>
    </ScrollArea>
  );
}
