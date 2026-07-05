/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  fillNewConnectionForm,
  openNewConnectionForm,
  saveNewConnectionForm,
} from "./connectionFormCreateSaveFlowTestHelpers.js";

describe("connection form create failure flow", () => {
  installAppTestHooks();

  it("surfaces new connection save failures without closing the form", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        createConnection: vi.fn(async () => {
          throw new Error("Keyring is locked.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await openNewConnectionForm(user);
      await fillNewConnectionForm(user, {
        displayName: "Locked account",
        endpoint: "https://objects.example.test",
        region: "us-east-1",
        accessKeyId: "LOCKED_ACCESS",
        secretAccessKey: "locked-secret",
      });

      await saveNewConnectionForm(user);

      await waitFor(() => expect(api.createConnection).toHaveBeenCalledOnce());
      expect(
        await screen.findByText("Connection save failed: Keyring is locked."),
      ).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "New Connection" })).toBeInTheDocument();
      expect(screen.getByLabelText("Display name")).toHaveValue("Locked account");
      expect(screen.queryByLabelText("Select connection Locked account")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
