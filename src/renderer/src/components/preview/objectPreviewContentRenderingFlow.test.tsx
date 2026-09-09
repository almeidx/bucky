/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";
import { PREVIEW_FIND_HIGHLIGHT_LIMIT } from "./previewFind.js";

type Preview = BuckyApi["preview"];

describe("object preview content rendering flow", () => {
  installAppTestHooks();

  it("renders empty text previews without falling back to the download panel", async () => {
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn<Preview>(async () => ({
          kind: "text",
          title: "empty.txt",
          contentType: "text/plain",
          bytesFetched: 0,
          text: "",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    const previewText = document.querySelector(".preview-text");
    expect(previewText).toBeInstanceOf(HTMLElement);
    expect(previewText).toHaveTextContent("");
    expect(screen.queryByText("Preview unavailable.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download object" })).not.toBeInTheDocument();
  });

  it("renders image previews with descriptive alt text", async () => {
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn<Preview>(async () => ({
          kind: "image",
          title: "diagram.png",
          contentType: "image/png",
          bytesFetched: 68,
          dataUrl:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFAgH+AyZ6DwAAAABJRU5ErkJggg==",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    const image = await screen.findByRole("img", { name: "diagram.png" });
    expect(image).toHaveAttribute("src", expect.stringContaining("data:image/png;base64,"));
    expect(api.preview).toHaveBeenCalled();
    expect(screen.queryByRole("textbox", { name: "Find in preview" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download object" })).not.toBeInTheDocument();

    fireEvent.error(image);

    expect(screen.queryByRole("img", { name: "diagram.png" })).not.toBeInTheDocument();
    expect(
      screen.getByText("Preview unavailable.", {
        selector: "[data-slot='empty-description']",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });

  it("preserves selectable text across bounded highlight windows", async () => {
    const text = `before\n${"[match]\t😀\n".repeat(300)}after\n`;
    await renderWithMockApi({
      api: {
        preview: vi.fn<Preview>(async () => ({
          kind: "text",
          title: "manifest.json",
          contentType: "text/plain",
          bytesFetched: new TextEncoder().encode(text).byteLength,
          text,
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);
    await user.click(screen.getByRole("button", { name: "Preview object" }));
    const dialog = screen.getByRole("dialog", { name: "manifest.json" });
    const previewText = dialog.querySelector<HTMLElement>(".preview-text");
    expect(previewText).toBeInstanceOf(HTMLElement);
    if (!previewText) {
      throw new Error("Missing text preview");
    }
    const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
    fireEvent.change(findInput, { target: { value: "[match]" } });

    for (const index of [0, 299]) {
      expect(within(dialog).getByText(`${index + 1} of 300`)).toBeInTheDocument();
      expect(previewText.querySelector('[aria-current="true"]')).toHaveAttribute(
        "data-preview-match-index",
        String(index),
      );
      expect(previewText.querySelectorAll(".preview-find-match").length).toBeLessThanOrEqual(
        PREVIEW_FIND_HIGHLIGHT_LIMIT,
      );
      expect(previewText.textContent).toBe(text);
      const selection = document.createRange();
      selection.selectNodeContents(previewText);
      expect(selection.toString()).toBe(text);
      if (index === 0) {
        await user.click(within(dialog).getByRole("button", { name: "Previous match" }));
      }
    }

    fireEvent.change(findInput, { target: { value: "" } });
    expect(previewText.querySelector("mark")).toBeNull();
    expect(previewText.textContent).toBe(text);
  });
});
