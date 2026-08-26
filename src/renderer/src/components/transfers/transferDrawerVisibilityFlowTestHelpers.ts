import { screen } from "@testing-library/react";
import { expect } from "vitest";
import type { OperationId, RendererSnapshot, TransferId } from "../../../../shared/types.js";
import { connectionId } from "../../test/appTestHarness.js";

const visibleTransferKey = "manual.json";
export const transfersRegionName = "Activity";
export const toggleTransfersButtonName = /^(?:Hide|Show) activity$/u;

export function runningTransfer(
  overrides: Partial<RendererSnapshot["transfers"][number]> = {},
): RendererSnapshot["transfers"][number] {
  return {
    id: "transfer_1" as TransferId,
    operationId: "op_1" as OperationId,
    kind: "download",
    status: "running",
    connectionId,
    bucket: "example-backups",
    key: visibleTransferKey,
    bytesDone: 12,
    bytesTotal: 120,
    attempts: 1,
    message: "Downloading",
    ...overrides,
  };
}

export async function expectTransferDrawerVisible(): Promise<void> {
  expect(await screen.findByRole("region", { name: transfersRegionName })).toBeVisible();
  expect(await screen.findByText(visibleTransferKey)).toBeInTheDocument();
}

export async function expectTogglePressed(pressed: boolean): Promise<void> {
  expect(await screen.findByRole("button", { name: toggleTransfersButtonName })).toHaveAttribute(
    "aria-pressed",
    String(pressed),
  );
}

export function expectTransferDrawerHidden(): void {
  expect(screen.queryByRole("region", { name: transfersRegionName })).not.toBeInTheDocument();
  expect(screen.queryByText(visibleTransferKey)).not.toBeInTheDocument();
}
