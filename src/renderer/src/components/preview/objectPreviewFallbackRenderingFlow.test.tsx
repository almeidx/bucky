/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { NormalizedError } from "../../../../shared/types.js";
import { setFocusedRowId } from "../../state/objectListFocusStore.js";
import {
  installAppTestHooks,
  makeManifestDetails,
  makeState,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

type Preview = BuckyApi["preview"];

describe("object preview fallback flow", () => {
  installAppTestHooks();

  it("downloads the keyboard preview target instead of the full selection", async () => {
    const targetCheck = Promise.withResolvers<boolean>();
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      appState: makeState({
        selectedKeys: ["configs/"],
        selectedRowIds: ["prefix:configs/"],
      }),
      api: {
        localPathExists: vi.fn<BuckyApi["localPathExists"]>(() => targetCheck.promise),
        headObject: vi.fn<BuckyApi["headObject"]>(async (_connectionId, bucket, key) => ({
          ...makeManifestDetails(),
          bucket,
          key,
          escapedKey: encodeURIComponent(key),
          s3Uri: `s3://${bucket}/${key}`,
        })),
        preview: vi.fn<Preview>(async (request) => ({
          kind: "unsupported",
          title: request.key,
          contentType: "application/octet-stream",
          bytesFetched: 0,
          message: "Unsupported preview type. Download the object to inspect it.",
        })),
      },
    });
    const user = userEvent.setup();
    await screen.findByRole("rowheader", { name: "configs" });
    const objectList = screen.getByRole("grid", { name: "Object list" });
    objectList.focus();
    expect(screen.getByRole("rowheader", { name: "configs" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    act(() => setFocusedRowId("object:README.md"));
    const readmeNavigationCell = screen
      .getByRole("rowheader", { name: "README.md" })
      .closest("tr")
      ?.querySelector<HTMLElement>("[aria-colindex='1']");
    expect(readmeNavigationCell?.id).toBeTruthy();
    await waitFor(() =>
      expect(objectList).toHaveAttribute("aria-activedescendant", readmeNavigationCell?.id),
    );
    await nextTick();
    expect(objectList).toHaveFocus();

    await user.keyboard(" ");

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(expect.objectContaining({ key: "README.md" })),
    );
    expect(
      await screen.findByText("Unsupported preview type. Download the object to inspect it.", {
        selector: "[data-slot='empty-description']",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Find in preview" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Download object" }));

    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/README.md"),
    );
    expect(screen.getByRole("button", { name: "Preparing download" })).toBeDisabled();
    await act(async () => {
      targetCheck.resolve(true);
      await targetCheck.promise;
    });

    const destination = await screen.findByLabelText("Download destination");
    expect(screen.getByText(/1 selected item\(s\)/u)).toBeInTheDocument();
    expect(api.startDownload).not.toHaveBeenCalled();
    await user.clear(destination);
    await user.type(destination, "/tmp/preview-target");
    await user.click(screen.getByRole("button", { name: "Start download" }));
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith(
        expect.objectContaining({ keys: ["README.md"], prefixes: [] }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Close preview" }));
    await waitFor(() => expect(objectList).toHaveFocus());
    expect(objectList).toHaveAttribute("aria-activedescendant", readmeNavigationCell?.id);
    expect(screen.getByRole("rowheader", { name: "configs" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("rowheader", { name: "README.md" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  it("falls back when image preview payloads contain non-image data URLs", async () => {
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn<Preview>(async () => ({
          kind: "image",
          title: "diagram.png",
          contentType: "image/png",
          bytesFetched: 42,
          dataUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    expect(screen.queryByRole("img", { name: "diagram.png" })).not.toBeInTheDocument();
    expect(
      screen.getByText("Preview unavailable.", {
        selector: "[data-slot='empty-description']",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });

  it("shows normalized provider errors from failed object previews", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn<Preview>(() =>
          Promise.reject({
            category: "access-denied",
            title: "Permission denied",
            message: "Preview denied by bucket policy.",
            hint: "Check that the credentials allow s3:GetObject for this key.",
          } satisfies NormalizedError),
        ),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(
      await screen.findByText("Preview denied by bucket policy.", {
        selector: "[data-slot='empty-description']",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });

  it("uses a generic fallback message for unstructured preview errors", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn<Preview>(() => Promise.reject("provider failed")),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(
      await screen.findByText("Preview failed.", {
        selector: "[data-slot='empty-description']",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });

  it("shows thrown preview error messages", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn<Preview>(() => Promise.reject(new Error("Preview stream timed out."))),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(
      await screen.findByText("Preview stream timed out.", {
        selector: "[data-slot='empty-description']",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Preview failed.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });
});
