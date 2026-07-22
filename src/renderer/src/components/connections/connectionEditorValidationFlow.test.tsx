/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { openActiveConnectionEditor } from "./connectionEditorFlowTestHelpers.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("connection editor validation flow", () => {
  installAppTestHooks();

  it("tests an existing connection from the connection editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    expect(await screen.findByRole("heading", { name: "Connection" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(api.testConnection).toHaveBeenCalledWith(connectionId));
    expect(await screen.findByText("Verified")).toBeInTheDocument();
    expect(
      await screen.findByText("Connected. 1 bucket(s) visible or pinned."),
    ).toBeInTheDocument();
    await waitFor(() => expect(api.snapshot).toHaveBeenCalled());
    await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(connectionId));
  });

  it("shows the active connection row as loading while validation is running", async () => {
    type Validation = Awaited<ReturnType<BuckyApi["testConnection"]>>;
    const validation = deferred<Validation>();
    const testConnection = vi.fn(async () => validation.promise);
    await renderWithMockApi({ api: { testConnection } });
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    const connectionRow = screen.getByRole("button", {
      hidden: true,
      name: "Select connection AWS",
    });
    expect(within(connectionRow).getByText("AKIA...TEST · loading")).toBeInTheDocument();

    validation.resolve({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    });

    expect(await screen.findByText("Verified")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(connectionRow).getByText("AKIA...TEST · verified")).toBeInTheDocument(),
    );
  });
});
