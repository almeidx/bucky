/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeObjectRow } from "../../../../../shared/model.js";
import { getInspectorView } from "./objectDetailsFlowTestHelpers.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object details selection summary flow", () => {
  installAppTestHooks();

  it("inspects prefix selections and copies bucket, key, and S3 URI fields", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await user.click(await screen.findByText("configs"));

    expect(await screen.findByRole("heading", { name: "configs/" })).toBeInTheDocument();
    expect(screen.getByText("s3://example-backups/configs/")).toBeInTheDocument();
    expect(screen.getByText("1 prefix")).toBeInTheDocument();
    expect(screen.getByText("0 objects")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy bucket name" }));
    expect(writeText).toHaveBeenLastCalledWith("example-backups");

    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    expect(writeText).toHaveBeenLastCalledWith("configs/");

    await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/configs/");
  });

  it("summarizes mixed batch selections and copies multi-line identity fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();
    screen.getByLabelText("Object list").focus();

    await user.keyboard("{Control>}a{/Control}");

    expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
    expect(screen.getByText("2 objects")).toBeInTheDocument();
    expect(screen.getByText("1 prefix")).toBeInTheDocument();
    expect(screen.getByText("configs/")).toBeInTheDocument();
    expect(api.headObject).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    expect(writeText).toHaveBeenLastCalledWith("configs/\nmanifest.json\nREADME.md");

    await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));
    expect(writeText).toHaveBeenLastCalledWith(
      "s3://example-backups/configs/\ns3://example-backups/manifest.json\ns3://example-backups/README.md",
    );
  });

  it("summarizes folder markers separately from object counts", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "configs/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "logs/", prefix: "", type: "folder-marker", size: 0 }),
            makeObjectRow({ key: "manifest.json", prefix: "", type: "object", size: 3481 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    screen.getByLabelText("Object list").focus();
    await user.keyboard("{Control>}a{/Control}");

    const inspectorView = getInspectorView();
    expect(inspectorView.getByRole("heading", { name: "3 selected" })).toBeInTheDocument();
    expect(inspectorView.getByText("1 object")).toBeInTheDocument();
    expect(inspectorView.getByText("1 prefix")).toBeInTheDocument();
    expect(inspectorView.getByText("1 marker")).toBeInTheDocument();
    expect(inspectorView.getByText("logs/")).toBeInTheDocument();
    expect(inspectorView.getByText("Folder marker")).toBeInTheDocument();
  });
});
