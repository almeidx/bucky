/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { setPreview } from "../../state/objectDetailsStore.js";
import {
  expectPreviewOverlay,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("object preview find flow", () => {
  installAppTestHooks();

  it("focuses preview find from Ctrl-F while the preview overlay is open", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    const dialog = expectPreviewOverlay();

    await user.keyboard("{Control>}f{/Control}");

    const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
    expect(findInput).toHaveFocus();
    expect(findInput).toHaveAttribute("data-slot", "input-group-control");
    expect(findInput.closest('[data-slot="input-group"]')).toBeInTheDocument();
    expect(screen.getByLabelText("Toolbar filter loaded rows")).not.toHaveFocus();

    await user.type(findInput, "ok");

    expect(within(dialog).getByText("1 of 1")).toBeInTheDocument();
    expect(dialog.querySelector(".preview-find-match")).toHaveTextContent("ok");

    await user.clear(findInput);
    await user.type(findInput, "missing?");

    expect(within(dialog).getByText("0 matches")).toBeInTheDocument();
    expect(dialog.querySelector(".preview-find-match")).toBeNull();
  });

  it("focuses preview find from Meta-F while the preview overlay is open", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    const dialog = expectPreviewOverlay();

    await user.keyboard("{Meta>}f{/Meta}");

    const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
    expect(findInput).toHaveFocus();
    expect(screen.getByLabelText("Toolbar filter loaded rows")).not.toHaveFocus();
  });

  it("closes the preview with Escape while the find input is focused", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    const dialog = expectPreviewOverlay();
    await waitFor(() => expect(dialog).toHaveFocus());
    const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
    findInput.focus();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );
  });

  it("highlights preview find matches that span the whole text", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "text" as const,
          title: "manifest.json",
          contentType: "application/json",
          bytesFetched: 2,
          text: "ok",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    const dialog = expectPreviewOverlay("ok");
    await user.type(within(dialog).getByRole("textbox", { name: "Find in preview" }), "ok");

    expect(within(dialog).getByText("1 of 1")).toBeInTheDocument();
    expect(dialog.querySelector(".preview-text")).toHaveTextContent("ok");
    expect(dialog.querySelector(".preview-find-match")).toHaveTextContent("ok");
  });

  it("navigates preview find matches with buttons and Enter, wrapping at both ends", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "text" as const,
          title: "manifest.json",
          contentType: "application/json",
          bytesFetched: 18,
          text: "ok\nnot ok\nOK",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    const dialog = expectPreviewOverlay("ok not ok OK");
    const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
    await user.type(findInput, "ok");

    const matches = dialog.querySelectorAll(".preview-find-match");
    expect(matches).toHaveLength(3);
    expect(within(dialog).getByText("1 of 3")).toBeInTheDocument();
    expect(matches[0]).toHaveAttribute("aria-current", "true");

    await user.type(findInput, "{Enter}");
    expect(within(dialog).getByText("2 of 3")).toBeInTheDocument();
    expect(matches[1]).toHaveAttribute("aria-current", "true");

    await user.type(findInput, "{Shift>}{Enter}{/Shift}");
    expect(within(dialog).getByText("1 of 3")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Previous match" }));
    expect(within(dialog).getByText("3 of 3")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Next match" }));
    expect(within(dialog).getByText("1 of 3")).toBeInTheDocument();

    await user.clear(findInput);
    await user.type(findInput, "not");
    expect(within(dialog).getByText("1 of 1")).toBeInTheDocument();
    expect(dialog.querySelector('.preview-find-match[aria-current="true"]')).toHaveTextContent(
      "not",
    );
  });

  it("resets the current match when preview text changes", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "text" as const,
          title: "manifest.json",
          contentType: "text/plain",
          bytesFetched: 14,
          text: "ok ok ok ok ok",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);
    await user.keyboard(" ");
    const dialog = expectPreviewOverlay("ok ok ok ok ok");
    const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
    await user.type(findInput, "ok{Enter}{Enter}{Enter}{Enter}");
    expect(within(dialog).getByText("5 of 5")).toBeInTheDocument();

    act(() =>
      setPreview({
        kind: "text",
        title: "manifest.json",
        contentType: "text/plain",
        bytesFetched: 5,
        text: "ok ok",
      }),
    );

    expect(within(dialog).getByText("1 of 2")).toBeInTheDocument();
    await user.type(findInput, "{Enter}");
    expect(within(dialog).getByText("2 of 2")).toBeInTheDocument();
  });

  it("scrolls the current preview search match into view", async () => {
    const originalScrollIntoView = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollIntoView",
    );
    const scrolledElements: HTMLElement[] = [];
    const scrollIntoView = vi.fn(function (this: HTMLElement) {
      scrolledElements.push(this);
    });
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    try {
      await renderWithMockApi({
        api: {
          preview: vi.fn(async () => ({
            kind: "text" as const,
            title: "manifest.json",
            contentType: "application/json",
            bytesFetched: 18,
            text: "ok\nnot ok\nOK",
          })),
        },
      });
      const user = userEvent.setup();
      await selectManifest(user);

      await user.keyboard(" ");
      const dialog = expectPreviewOverlay("ok not ok OK");
      const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
      await user.type(findInput, "ok");

      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" }));
      const matches = dialog.querySelectorAll(".preview-find-match");
      await user.click(within(dialog).getByRole("button", { name: "Next match" }));
      await waitFor(() => expect(scrolledElements.at(-1)).toBe(matches[1]));
    } finally {
      if (originalScrollIntoView) {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScrollIntoView);
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
      }
    }
  });
});
