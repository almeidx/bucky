/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";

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
    process.on("unhandledRejection", onUnhandled);
    try {
      fireEvent.click(await screen.findByRole("button", { name: "New connection" }));
      setFieldValue("Display name", "Locked account");
      setFieldValue("Endpoint URL", "https://objects.example.test");
      setFieldValue("Region", "us-east-1");
      setFieldValue("Access key ID", "LOCKED_ACCESS");
      setFieldValue("Secret access key", "locked-secret");

      fireEvent.click(screen.getByLabelText("Save connection"));

      await waitFor(() => expect(api.createConnection).toHaveBeenCalledOnce());
      const dialog = screen.getByRole("dialog", { name: "New Connection" });
      const alert = await within(dialog).findByRole("alert", { name: "Action failed" });
      expect(alert).toHaveTextContent("Action failed");
      expect(alert).toHaveTextContent("Connection save failed: Keyring is locked.");
      expect(screen.getByLabelText("Display name")).toHaveValue("Locked account");
      expect(screen.queryByLabelText("Select connection Locked account")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

function setFieldValue(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
