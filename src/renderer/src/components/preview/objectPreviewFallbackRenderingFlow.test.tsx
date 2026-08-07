/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { NormalizedError } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

type Preview = BuckyApi["preview"];

describe("object preview fallback flow", () => {
  installAppTestHooks();

  it("offers download from unsupported preview fallbacks", async () => {
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn<Preview>(async () => ({
          kind: "unsupported",
          title: "manifest.json",
          contentType: "application/octet-stream",
          bytesFetched: 0,
          message: "Unsupported preview type. Download the object to inspect it.",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(
      await screen.findByText("Unsupported preview type. Download the object to inspect it."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Download object" }));

    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();
    expect(api.startDownload).not.toHaveBeenCalled();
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
    expect(screen.getByText("Preview unavailable.")).toBeInTheDocument();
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

    expect(await screen.findByText("Preview denied by bucket policy.")).toBeInTheDocument();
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

    expect(await screen.findByText("Preview failed.")).toBeInTheDocument();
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

    expect(await screen.findByText("Preview stream timed out.")).toBeInTheDocument();
    expect(screen.queryByText("Preview failed.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });
});
