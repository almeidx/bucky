import { useLayoutEffect, useRef, type ReactElement } from "react";
import { useRendererTransferDrawerOpen } from "../../state/rendererSnapshotStore.js";
import { useTransferReports, useTransfers } from "../../state/transferActivityStore.js";
import { TransferDrawer } from "../transfers/TransferDrawer.js";
import { TransferActivityAnnouncer } from "../transfers/TransferActivityAnnouncer.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

interface WorkspaceTransferDrawerProps {
  actions: Pick<WorkspaceProps["actions"], "onToggleTransfers" | "transferActivity">;
}

export function WorkspaceTransferDrawer({
  actions,
}: WorkspaceTransferDrawerProps): ReactElement | null {
  const open = useRendererTransferDrawerOpen();
  const transfers = useTransfers();
  const reports = useTransferReports();
  const keyboardHideTriggerRef = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    if (open) {
      return;
    }
    const hideTrigger = keyboardHideTriggerRef.current;
    keyboardHideTriggerRef.current = null;
    if (!hideTrigger) {
      return;
    }
    const activeElement = document.activeElement;
    if (activeElement !== hideTrigger && activeElement !== document.body) {
      return;
    }
    document.querySelector<HTMLElement>("[data-workspace-transfer-toggle]")?.focus();
  }, [open]);

  return (
    <>
      <TransferActivityAnnouncer reports={reports} transfers={transfers} />
      <TransferDrawer
        open={open}
        transfers={transfers}
        reports={reports}
        onHideActivation={(trigger, keyboard) => {
          keyboardHideTriggerRef.current = keyboard ? trigger : null;
        }}
        onToggle={actions.onToggleTransfers}
        {...actions.transferActivity}
      />
    </>
  );
}
