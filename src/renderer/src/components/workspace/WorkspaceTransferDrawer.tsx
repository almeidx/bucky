import type { ReactElement } from "react";
import { useTransferReports, useTransfers } from "../../state/transferActivityStore.js";
import { TransferDrawer } from "../transfers/TransferDrawer.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

interface WorkspaceTransferDrawerProps {
  actions: Pick<WorkspaceProps["actions"], "onToggleTransfers" | "transferActivity">;
  open: WorkspaceProps["layout"]["transferDrawerOpen"];
}

export function WorkspaceTransferDrawer({
  actions,
  open,
}: WorkspaceTransferDrawerProps): ReactElement | null {
  const transfers = useTransfers();
  const reports = useTransferReports();

  return (
    <TransferDrawer
      open={open}
      transfers={transfers}
      reports={reports}
      onToggle={actions.onToggleTransfers}
      {...actions.transferActivity}
    />
  );
}
