import { useRef, type ReactElement } from "react";
import { useContextMenu } from "../../state/contextMenuStore.js";
import { useOptionalAppContextMenuLayer } from "./AppContextMenuLayer.js";
import { bindSelectionContextMenuActions } from "./appContextMenuBindings.js";
import { rememberObjectOperationReturnFocus } from "../dialogs/dialogReturnFocus.js";
import { ContextMenuTargetFrame } from "./ContextMenuTargetFrame.js";
import { SelectionContextMenuItems } from "./SelectionContextMenu.js";

export function SelectionContextMenuTrigger({
  trigger,
  triggerId,
}: {
  trigger: ReactElement;
  triggerId: string;
}): ReactElement {
  const contextMenu = useContextMenu();
  const layer = useOptionalAppContextMenuLayer();
  const afterDismissalActionRef = useRef<
    { action: () => void; rememberReturnFocus: boolean } | undefined
  >(undefined);
  if (!layer) {
    return trigger;
  }
  const ownsOpenMenu = contextMenu?.triggerId === triggerId;

  return (
    <ContextMenuTargetFrame
      ariaLabel="Selection actions"
      open={ownsOpenMenu}
      trigger={trigger}
      onOpenChange={(open) => {
        if (!open && ownsOpenMenu) {
          layer.closeContextMenu();
        }
      }}
      onOpenChangeComplete={(open, returnFocusTarget) => {
        if (!open) {
          const pending = afterDismissalActionRef.current;
          afterDismissalActionRef.current = undefined;
          if (pending?.rememberReturnFocus) {
            rememberObjectOperationReturnFocus(returnFocusTarget);
          }
          pending?.action();
        }
      }}
    >
      <SelectionContextMenuItems
        runAfterDismissal={(action, rememberReturnFocus) => {
          afterDismissalActionRef.current = { action, rememberReturnFocus };
        }}
        selectedRows={ownsOpenMenu ? contextMenu.rows : []}
        source={ownsOpenMenu ? contextMenu.source : undefined}
        {...bindSelectionContextMenuActions(layer, ownsOpenMenu ? contextMenu : undefined)}
      />
    </ContextMenuTargetFrame>
  );
}
