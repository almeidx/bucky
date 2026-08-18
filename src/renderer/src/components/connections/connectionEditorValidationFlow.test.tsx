/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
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
    expect(await screen.findByRole("heading", { name: "Edit Connection" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(api.testConnection).toHaveBeenCalledWith(connectionId));
    const validationAlert = (await screen.findByText("Connection verified")).closest(
      '[data-slot="alert"]',
    );
    expect(validationAlert).toHaveTextContent("Connected. 1 bucket(s) visible or pinned.");
    expect(validationAlert).toHaveTextContent("Saved settings checked 2026-06-06 00:00:00 UTC");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Test connection" })).toHaveFocus(),
    );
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
    const testButton = screen.getByRole("button", { name: "Test connection" });
    await user.click(testButton);

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    const connectionRow = screen.getByRole("button", {
      hidden: true,
      name: "Select connection AWS",
    });
    expect(connectionRow).toHaveTextContent("AKIA...TEST");
    expect(screen.getByText("Testing saved connection")).toBeInTheDocument();
    expect(connectionRow).toHaveAccessibleDescription("AWS S3 · us-east-1 · AKIA...TEST Testing");

    validation.resolve({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    });

    expect(await screen.findByText("Connection verified")).toBeInTheDocument();
    await waitFor(() => expect(testButton).toHaveFocus());
    await waitFor(() =>
      expect(connectionRow).toHaveAccessibleDescription(
        "AWS S3 · us-east-1 · AKIA...TEST Verified",
      ),
    );
  });
});
