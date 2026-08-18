/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  deferred,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  fillNewConnectionForm,
  openNewConnectionForm,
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
      const alert = await within(dialog).findByRole("alert", { name: "Connection not saved" });
      expect(alert).toHaveTextContent("Connection not saved");
      expect(alert).toHaveTextContent("Connection save failed: Keyring is locked.");
      expect(alert).toHaveTextContent("choose Save to retry");
      expect(screen.getByLabelText("Display name")).toHaveValue("Locked account");
      expect(screen.queryByLabelText("Select connection Locked account")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("locks duplicate submissions and every competing form action immediately", async () => {
    type SaveResult = Awaited<ReturnType<BuckyApi["createConnection"]>>;
    const pending = deferred<SaveResult>();
    const createConnection = vi.fn(() => pending.promise);
    const { api } = await renderWithMockApi({ api: { createConnection } });
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Archive",
      endpoint: "https://objects.example.test",
      accessKeyId: "ARCHIVE_ACCESS",
      secretAccessKey: "archive-secret",
    });
    const save = screen.getByRole("button", { name: "Save connection" });
    const form = save.closest("form");
    expect(form).toBeInstanceOf(HTMLFormElement);
    screen.getByLabelText("Display name").focus();
    expect(screen.getByLabelText("Display name")).toHaveFocus();

    fireEvent.submit(form!);
    fireEvent.submit(form!);

    await waitFor(() => expect(createConnection).toHaveBeenCalledOnce());
    const saving = screen.getByRole("button", { name: "Saving connection" });
    expect(saving).toHaveFocus();
    expect(saving).toHaveAttribute("aria-disabled", "true");
    expect(saving).not.toBeDisabled();
    expect(screen.getByLabelText("Display name")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Import connections" })).toBeDisabled();
    expect(document.querySelector('[data-slot="spinner"]')).toHaveAttribute("aria-hidden", "true");

    await act(async () => {
      pending.resolve(await api.snapshot());
    });
  });

  it("keeps Save focused, replaces stale failure feedback, and retries inline", async () => {
    type SaveResult = Awaited<ReturnType<BuckyApi["createConnection"]>>;
    const first = deferred<SaveResult>();
    const retry = deferred<SaveResult>();
    const createConnection = vi
      .fn<BuckyApi["createConnection"]>()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => retry.promise);
    const { api } = await renderWithMockApi({ api: { createConnection } });
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Retry account",
      endpoint: "https://objects.example.test",
      accessKeyId: "RETRY_ACCESS",
      secretAccessKey: "retry-secret",
    });
    const viewport = screen
      .getByLabelText("Display name")
      .closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    expect(viewport).toBeInTheDocument();
    viewport!.scrollTop = 240;
    await user.click(screen.getByRole("button", { name: "Save connection" }));
    expect(screen.getByRole("button", { name: "Saving connection" })).toHaveFocus();

    await act(async () => {
      first.reject(new Error("Keyring is locked."));
    });

    const failure = await screen.findByRole("alert", { name: "Connection not saved" });
    expect(failure).toHaveTextContent("choose Save to retry");
    expect(viewport).toHaveProperty("scrollTop", 0);
    const save = screen.getByRole("button", { name: "Save connection" });
    expect(save).toHaveFocus();
    expect(screen.getByLabelText("Secret access key")).toHaveValue("retry-secret");

    await user.click(save);
    await waitFor(() => expect(createConnection).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("alert", { name: "Connection not saved" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saving connection" })).toHaveFocus();

    await act(async () => {
      retry.resolve(await api.snapshot());
    });
  });
});

function setFieldValue(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
