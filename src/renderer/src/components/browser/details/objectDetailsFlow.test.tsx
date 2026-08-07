/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { NormalizedError } from "../../../../../shared/types.js";
import { getInspectorView } from "./objectDetailsFlowTestHelpers.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object details flow", () => {
  installAppTestHooks();

  it("clears stale inspector details when row detail loading fails", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const headObject = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        key: "manifest.json",
        escapedKey: "manifest.json",
        s3Uri: "s3://example-backups/manifest.json",
        size: 3481,
        contentType: "application/json",
        metadata: {},
      })
      .mockRejectedValueOnce(detailsError)
      .mockResolvedValueOnce({
        bucket: "example-backups",
        key: "README.md",
        escapedKey: "README.md",
        s3Uri: "s3://example-backups/README.md",
        size: 1200,
        contentType: "text/markdown",
        metadata: {},
      });
    await renderWithMockApi({ api: { headObject } });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.click(screen.getByText("manifest.json"));
    expect(
      await getInspectorView().findByRole("heading", { name: "manifest.json" }),
    ).toBeInTheDocument();

    await user.click(screen.getByText("README.md"));

    expect(await screen.findAllByText("The provider denied head object.")).not.toHaveLength(0);
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton).queryByText("The provider denied head object."),
    ).not.toBeInTheDocument();
    expect(
      getInspectorView().queryByRole("heading", { name: "manifest.json" }),
    ).not.toBeInTheDocument();
    const inspectorView = getInspectorView();
    expect(inspectorView.getByText("Object details unavailable")).toBeInTheDocument();
    expect(
      inspectorView.getByRole("button", { name: "Retry loading details for README.md" }),
    ).toBeInTheDocument();
    await user.click(
      inspectorView.getByRole("button", { name: "Retry loading details for README.md" }),
    );
    expect(
      await getInspectorView().findByRole("heading", { name: "README.md" }),
    ).toBeInTheDocument();
  });

  it("marks the active bucket erroring when object detail loading fails from provider reachability", async () => {
    const detailsError: NormalizedError = {
      category: "network",
      title: "Provider offline",
      message: "The provider is offline.",
      hint: "Check the endpoint or network connection.",
    };
    const headObject = vi.fn().mockRejectedValueOnce(detailsError).mockResolvedValueOnce({
      bucket: "example-backups",
      key: "README.md",
      escapedKey: "README.md",
      s3Uri: "s3://example-backups/README.md",
      size: 1200,
      contentType: "text/markdown",
      metadata: {},
    });
    await renderWithMockApi({ api: { headObject } });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.click(screen.getByText("manifest.json"));

    expect(await screen.findAllByText("The provider is offline.")).not.toHaveLength(0);
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(bucketButton).toHaveTextContent("The provider is offline.");

    await user.click(screen.getByText("README.md"));

    expect(
      await getInspectorView().findByRole("heading", { name: "README.md" }),
    ).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
  });

  it("surfaces generic object detail failures without marking the bucket errored", async () => {
    const headObject = vi.fn().mockRejectedValueOnce("provider closed stream");
    await renderWithMockApi({ api: { headObject } });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    expect(await screen.findAllByText("Object details failed.")).not.toHaveLength(0);
    expect(headObject).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "manifest.json",
      false,
    );
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).queryByText("Object details failed.")).not.toBeInTheDocument();
    const inspectorView = getInspectorView();
    expect(inspectorView.getByText("Object details unavailable")).toBeInTheDocument();
    expect(inspectorView.getByText("Object details failed.")).toBeInTheDocument();
    expect(inspectorView.queryByRole("button", { name: "Preview object" })).not.toBeInTheDocument();
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(screen.queryByText("provider closed stream")).not.toBeInTheDocument();
  });

  it("ignores stale row detail responses from older selections", async () => {
    type HeadObjectDetails = Awaited<ReturnType<BuckyApi["headObject"]>>;
    const manifestDetails = deferred<HeadObjectDetails>();
    const readmeDetails = deferred<HeadObjectDetails>();
    const readmeResponse: HeadObjectDetails = {
      bucket: "example-backups",
      key: "README.md",
      escapedKey: "README.md",
      s3Uri: "s3://example-backups/README.md",
      size: 1200,
      contentType: "text/markdown",
      metadata: {},
    };
    const headObject = vi.fn((_connection, _bucket, key) =>
      key === "manifest.json" ? manifestDetails.promise : readmeDetails.promise,
    );
    await renderWithMockApi({ api: { headObject } });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.click(screen.getByText("manifest.json"));
    await waitFor(() =>
      expect(headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    let inspectorView = getInspectorView();
    expect(
      inspectorView.getByRole("status", { name: "Loading details for manifest.json" }),
    ).toBeInTheDocument();
    expect(inspectorView.queryByRole("button", { name: "Preview object" })).not.toBeInTheDocument();
    await user.click(screen.getByText("README.md"));

    inspectorView = getInspectorView();
    expect(
      inspectorView.getByRole("status", { name: "Loading details for README.md" }),
    ).toBeInTheDocument();
    expect(inspectorView.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
    expect(inspectorView.queryByRole("button", { name: "Preview object" })).not.toBeInTheDocument();
    readmeDetails.resolve(readmeResponse);
    expect(
      await getInspectorView().findByRole("heading", { name: "README.md" }),
    ).toBeInTheDocument();
    manifestDetails.resolve({
      bucket: "example-backups",
      key: "manifest.json",
      escapedKey: "manifest.json",
      s3Uri: "s3://example-backups/manifest.json",
      size: 3481,
      contentType: "application/json",
      metadata: {},
    });

    await waitFor(() =>
      expect(
        getInspectorView().queryByRole("heading", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: "README.md" })).toBeInTheDocument();
  });
});
