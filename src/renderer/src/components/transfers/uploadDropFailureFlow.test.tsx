/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("upload drop failure flow", () => {
  installAppTestHooks();

  it("reports dropped items that do not expose local upload paths", async () => {
    const droppedFilePaths = vi.fn(async () => []);
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "browser-only.txt");

    fireEvent.drop(objectList, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    expect(droppedFilePaths).toHaveBeenCalledWith([file], []);
    expect(
      await screen.findByText("Dropped items did not expose local paths for upload."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("surfaces dropped upload path inspection failures without opening a dialog", async () => {
    const droppedFilePaths = vi.fn(async () => {
      throw new Error("Local file access denied.");
    });
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "blocked.txt");

    fireEvent.drop(objectList, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    expect(droppedFilePaths).toHaveBeenCalledWith([file], []);
    expect(
      await screen.findByText("Dropped upload inspection failed: Local file access denied."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });
});
