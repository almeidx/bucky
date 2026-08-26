/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import {
  resetTransferActivity,
  setReports,
  setTransfers,
} from "../../state/transferActivityStore.js";
import { makeWorkspaceActions } from "./workspaceFlowTestActions.js";
import { renderWorkspace } from "./workspaceFlowTestRender.js";
import { report, transfer } from "./workspaceFlowTestFixtures.js";

describe("workspace transfer drawer flow", () => {
  afterEach(() => {
    cleanup();
    resetTransferActivity();
  });

  it("renders open transfer drawer reports and forwards hide actions", async () => {
    const user = userEvent.setup();
    const actions = makeWorkspaceActions();
    setReports([report]);
    setTransfers([transfer]);
    renderWorkspace({
      actions,
      layout: { inspectorOpen: false, transferDrawerOpen: true },
    });

    const transferDrawer = screen.getByRole("region", { name: "Activity" });
    expect(transferDrawer).toHaveAttribute("data-slot", "card");
    expect(transferDrawer).toHaveAttribute("data-size", "sm");
    expect(transferDrawer.querySelector('[data-slot="card-header"]')).toBeInTheDocument();
    expect(transferDrawer.querySelector('[data-slot="card-title"]')).toHaveTextContent("Activity");
    expect(transferDrawer.querySelector('[data-slot="card-content"]')).toBeInTheDocument();
    expect(screen.getAllByText("Downloading 1 item.").length).toBeGreaterThan(0);

    const hideTransfers = screen.getByRole("button", { name: "Hide activity panel" });
    await user.click(hideTransfers);

    expect(actions.onToggleTransfers).toHaveBeenCalledOnce();
  });

  it("does not render the transfer drawer while collapsed", () => {
    renderWorkspace({
      layout: { inspectorOpen: true, transferDrawerOpen: false },
    });

    expect(screen.queryByRole("region", { name: "Activity" })).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Activity updates" })).toBeEmptyDOMElement();
  });

  it("announces status transitions without repeating byte-progress updates", async () => {
    renderWorkspace({ layout: { inspectorOpen: true, transferDrawerOpen: false } });
    const status = screen.getByRole("status", { name: "Activity updates" });

    act(() => setTransfers([transfer]));
    await waitFor(() => expect(status).toHaveTextContent("Activity updated: 1 running."));
    let mutationCount = 0;
    const observer = new MutationObserver((mutations) => {
      mutationCount += mutations.length;
    });
    observer.observe(status, { childList: true, subtree: true });

    await act(async () => {
      setTransfers([{ ...transfer, bytesDone: transfer.bytesDone + 1 }]);
      await Promise.resolve();
    });
    expect(status).toHaveTextContent("Activity updated: 1 running.");
    expect(mutationCount).toBe(0);

    act(() => setTransfers([{ ...transfer, status: "succeeded" }]));
    await waitFor(() => expect(status).toHaveTextContent("Activity updated: 1 succeeded."));
    mutationCount = 0;
    act(() =>
      setTransfers([
        { ...transfer, status: "succeeded" },
        {
          ...transfer,
          id: "transfer_workspace_2" as typeof transfer.id,
          operationId: "op_workspace_2" as typeof transfer.operationId,
          status: "succeeded",
        },
      ]),
    );
    await waitFor(() => expect(mutationCount).toBeGreaterThan(0));
    expect(status).toHaveTextContent("Activity updated: 1 succeeded.");
    observer.disconnect();
  });

  it("announces an item failure while its operation report is still running", async () => {
    setReports([report]);
    setTransfers([transfer]);
    renderWorkspace({ layout: { inspectorOpen: true, transferDrawerOpen: false } });
    const status = screen.getByRole("status", { name: "Activity updates" });
    expect(status).toBeEmptyDOMElement();

    act(() => setTransfers([{ ...transfer, status: "failed" }]));

    await waitFor(() => expect(status).toHaveTextContent("Activity updated: 1 failed."));
  });

  it("groups child transfers under the matching report status without duplicating its summary", () => {
    setReports([
      {
        ...report,
        status: "succeeded",
        summary: "An earlier download finished.",
      },
    ]);
    setTransfers([transfer]);
    renderWorkspace({
      layout: { inspectorOpen: false, transferDrawerOpen: true },
    });

    expect(screen.getByText("1 recent activity")).toBeInTheDocument();
    expect(screen.getAllByText("An earlier download finished.")).toHaveLength(1);
    expect(screen.getByText("logs/app.log")).toBeInTheDocument();
  });

  it("keeps an open drawer compact when there is no activity", () => {
    renderWorkspace({
      layout: { inspectorOpen: false, transferDrawerOpen: true },
    });

    const transferDrawer = screen.getByRole("region", { name: "Activity" });
    expect(screen.getByText("No activity yet")).toBeInTheDocument();
    expect(within(transferDrawer).queryByRole("tab")).not.toBeInTheDocument();
    expect(transferDrawer.querySelector('[data-slot="card-content"]')).toBeInTheDocument();
    expect(transferDrawer.querySelector('[data-slot="empty"]')).toBeInTheDocument();
    expect(transferDrawer.querySelector('[data-slot="separator"]')).not.toBeInTheDocument();
  });
});
