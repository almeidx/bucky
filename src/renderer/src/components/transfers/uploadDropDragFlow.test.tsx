/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("upload drop drag flow", () => {
  installAppTestHooks();

  it("ignores non-file drag payloads for upload highlighting", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) =>
      files.map((file) => ({ path: file.name, kind: "file" as const })),
    );
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const dataTransfer = {
      dropEffect: "none",
      files: [],
      types: ["text/plain"],
    };

    fireEvent.dragOver(objectList, { dataTransfer });

    expect(dataTransfer.dropEffect).toBe("none");
    expect(screen.queryByText("Drop files or folders to upload")).not.toBeInTheDocument();
    expect(droppedFilePaths).not.toHaveBeenCalled();
  });

  it("clears upload drag feedback when files leave the drop target", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) =>
      files.map((file) => ({ path: file.name, kind: "file" as const })),
    );
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "leaving.txt");
    const dataTransfer = {
      dropEffect: "none",
      files: [file],
      types: ["Files"],
    };

    fireEvent.dragOver(objectList, { dataTransfer });

    expect(dataTransfer.dropEffect).toBe("copy");
    expect(screen.getByText("Drop files or folders to upload")).toBeInTheDocument();

    fireEvent.dragLeave(objectList, { dataTransfer, relatedTarget: null });

    await waitFor(() =>
      expect(screen.queryByText("Drop files or folders to upload")).not.toBeInTheDocument(),
    );
    expect(droppedFilePaths).not.toHaveBeenCalled();
  });

  it("keeps upload drag feedback when files move inside the drop target", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) =>
      files.map((file) => ({ path: file.name, kind: "file" as const })),
    );
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const childTarget = within(objectList).getByText("manifest.json");
    const file = new File(["content"], "still-inside.txt");
    const dataTransfer = {
      dropEffect: "none",
      files: [file],
      types: ["Files"],
    };

    fireEvent.dragOver(objectList, { dataTransfer });
    expect(screen.getByText("Drop files or folders to upload")).toBeInTheDocument();

    const leaveEvent = createEvent.dragLeave(objectList, { dataTransfer });
    Object.defineProperty(leaveEvent, "relatedTarget", { value: childTarget });
    fireEvent(objectList, leaveEvent);

    expect(screen.getByText("Drop files or folders to upload")).toBeInTheDocument();
    expect(droppedFilePaths).not.toHaveBeenCalled();
  });

  it("clears upload drag feedback when drag-over or drop becomes ineligible", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) =>
      files.map((file) => ({ path: file.name, kind: "file" as const })),
    );
    await renderWithMockApi({ api: { droppedFilePaths } });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "upload.txt");

    fireEvent.dragOver(objectList, {
      dataTransfer: { dropEffect: "none", files: [file], types: ["Files"] },
    });
    expect(screen.getByText("Drop files or folders to upload")).toBeInTheDocument();

    fireEvent.dragOver(objectList, {
      dataTransfer: { dropEffect: "none", files: [], types: ["text/plain"] },
    });
    expect(screen.queryByText("Drop files or folders to upload")).not.toBeInTheDocument();

    fireEvent.dragOver(objectList, {
      dataTransfer: { dropEffect: "none", files: [file], types: ["Files"] },
    });
    fireEvent.drop(objectList, {
      dataTransfer: { files: [], types: ["text/plain"] },
    });

    expect(screen.queryByText("Drop files or folders to upload")).not.toBeInTheDocument();
    expect(droppedFilePaths).not.toHaveBeenCalled();
  });

  it("ignores upload drops when the active tab has no bucket target", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) =>
      files.map((file) => ({ path: file.name, kind: "file" as const })),
    );
    await renderWithMockApi({
      state: { bucket: undefined },
      api: {
        droppedFilePaths,
      },
    });
    await screen.findByLabelText("Object list");
    const appShell = document.querySelector(".app-shell");
    const file = new File(["content"], "stray-drop.txt");
    expect(appShell).toBeInstanceOf(HTMLElement);

    fireEvent.dragOver(appShell as HTMLElement, {
      dataTransfer: {
        dropEffect: "none",
        files: [file],
        types: ["Files"],
      },
    });
    fireEvent.drop(appShell as HTMLElement, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    expect(droppedFilePaths).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Upload" })).not.toBeInTheDocument();
  });
});
