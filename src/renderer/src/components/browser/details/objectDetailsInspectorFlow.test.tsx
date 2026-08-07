/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { getInspectorView } from "./objectDetailsFlowTestHelpers.js";
import {
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object details inspector flow", () => {
  installAppTestHooks();

  it("composes the compact object summary and actions before the details accordion", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorView = getInspectorView();
    const heading = await inspectorView.findByRole("heading", { name: "manifest.json" });
    const summary = heading.closest('[data-slot="item"]');
    expect(summary).toHaveAttribute("data-size", "xs");
    expect(summary).toHaveAttribute("data-variant", "muted");
    expect(summary?.querySelector('[data-slot="item-header"]')).toContainElement(heading);

    const footer = summary?.querySelector('[data-slot="item-footer"]');
    const primaryActions = inspectorView.getByRole("group", {
      name: "Primary object actions",
    });
    expect(primaryActions).toHaveAttribute("data-slot", "button-group");
    expect(footer).toContainElement(primaryActions);
    expect(footer).toContainElement(
      inspectorView.getByRole("button", { name: "More object actions" }),
    );

    const overviewTrigger = inspectorView.getByRole("button", { name: "Overview" });
    expect(overviewTrigger.closest('[data-slot="accordion"]')).toHaveAttribute(
      "data-slot",
      "accordion",
    );
  });

  it("renders provider HEAD metadata headers in the inspector", async () => {
    await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          lastModified: "2026-06-05T03:15:00.000Z",
          etag: "3fb17d47-1",
          checksum: {},
          storageClass: "Standard",
          contentType: "application/json",
          contentDisposition: 'attachment; filename="manifest.json"',
          contentEncoding: "gzip",
          cacheControl: "max-age=3600",
          metadata: { owner: "ops" },
        })),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorView = getInspectorView();
    await user.click(inspectorView.getByRole("button", { name: "HTTP metadata" }));
    expect(inspectorView.getByText("Content disposition")).toBeInTheDocument();
    expect(inspectorView.getByText('attachment; filename="manifest.json"')).toBeInTheDocument();
    expect(inspectorView.getByText("Content encoding")).toBeInTheDocument();
    expect(inspectorView.getByText("gzip")).toBeInTheDocument();
    expect(inspectorView.getByText("Cache control")).toBeInTheDocument();
    expect(inspectorView.getByText("max-age=3600")).toBeInTheDocument();
  });

  it("renders empty inspector metadata fallbacks without inventing values", async () => {
    await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          checksum: {},
          metadata: {},
          tags: {},
        })),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorView = getInspectorView();
    const contentTypeItem = inspectorView
      .getByText("Content type")
      .closest('[data-slot="table-row"]');
    expect(contentTypeItem).toHaveTextContent("Not set");
    await user.click(inspectorView.getByRole("button", { name: "Provider data" }));
    const tagsItem = inspectorView.getByText("Tags").closest('[data-slot="item"]');
    expect(tagsItem).toHaveTextContent("None");
  });

  it("renders object versioning warnings in the inspector", async () => {
    await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          lastModified: "2026-06-05T03:15:00.000Z",
          etag: "3fb17d47-1",
          checksum: {},
          storageClass: "Standard",
          contentType: "application/json",
          metadata: {},
          versioningWarning:
            "This bucket is versioned. Deletes create delete markers and metadata rewrites create new versions.",
        })),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorView = getInspectorView();
    const alert = inspectorView.getByRole("alert");
    expect(alert).toHaveAttribute("data-slot", "alert");
    expect(alert).toHaveTextContent("Versioning notice");
    expect(
      inspectorView.getByText(
        /Deletes create delete markers and metadata rewrites create new versions/u,
      ),
    ).toBeInTheDocument();
  });

  it("keeps object actions available on erroring connections until operations fail", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            status: "error",
            lastValidation: {
              ok: false,
              checkedAt: "2026-06-06T00:00:00.000Z",
              message: "Validation failed.",
              error: {
                category: "access-denied",
                title: "Permission denied",
                message: "List access was denied.",
                hint: "Check the bucket policy.",
              },
            },
          },
        ],
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorView = getInspectorView();
    expect(inspectorView.getByRole("button", { name: "Download" })).toBeEnabled();
    expect(inspectorView.getByRole("button", { name: "Preview object" })).toBeEnabled();
    inspectorView.getByRole("button", { name: "More object actions" }).focus();
    await user.keyboard("{ArrowDown}");
    for (const action of [
      "Rename or move",
      "Delete object",
      "Edit tags",
      "Rewrite metadata",
      "Create presigned URL",
    ]) {
      expect(screen.getByRole("menuitem", { name: action })).toBeEnabled();
    }
  });
});
