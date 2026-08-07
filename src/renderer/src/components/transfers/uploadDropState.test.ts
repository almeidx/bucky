/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import {
  droppedUploadPayload,
  hasUploadDragPayload,
  isUploadDragLeaveInside,
  uploadDragLeavePlan,
  uploadDragOverPlan,
  uploadDropPlan,
} from "./uploadDropState.js";

describe("uploadDropState", () => {
  it("detects file drag payloads by exact DataTransfer type", () => {
    expect(hasUploadDragPayload(["Files"])).toBe(true);
    expect(hasUploadDragPayload(["text/plain", "Files"])).toBe(true);
    expect(hasUploadDragPayload(["files"])).toBe(false);
    expect(hasUploadDragPayload(["text/plain"])).toBe(false);
  });

  it("detects drag-leave events that remain inside the current target", () => {
    const container = document.createElement("div");
    const child = document.createElement("button");
    const outside = document.createElement("span");
    container.append(child);

    expect(isUploadDragLeaveInside(container, child)).toBe(true);
    expect(isUploadDragLeaveInside(container, outside)).toBe(false);
    expect(isUploadDragLeaveInside(container, null)).toBe(false);
    expect(isUploadDragLeaveInside({} as EventTarget, child)).toBe(false);
  });

  it("plans drag feedback only for file payloads with an active upload target", () => {
    expect(uploadDragOverPlan({ hasUploadTarget: true, types: ["Files"] })).toEqual({
      dropEffect: "copy",
      kind: "show-drag-feedback",
      preventDefault: true,
    });
    expect(uploadDragOverPlan({ hasUploadTarget: false, types: ["Files"] })).toEqual({
      kind: "noop",
      preventDefault: false,
    });
    expect(uploadDragOverPlan({ hasUploadTarget: true, types: ["text/plain"] })).toEqual({
      kind: "noop",
      preventDefault: false,
    });
  });

  it("plans drag feedback clearing only when leaving the drop target", () => {
    const container = document.createElement("div");
    const child = document.createElement("button");
    container.append(child);

    expect(uploadDragLeavePlan(container, child)).toEqual({ kind: "noop" });
    expect(uploadDragLeavePlan(container, null)).toEqual({ kind: "clear-drag-feedback" });
  });

  it("extracts files and directory-capable items from dropped data transfer", () => {
    const file = new File(["content"], "upload.txt");
    const item = {
      kind: "file",
      getAsFile: vi.fn<() => File | null>(() => file),
    } as unknown as DataTransferItem;

    expect(droppedUploadPayload({ files: [file], items: [item] })).toEqual({
      files: [file],
      items: [item],
    });
    expect(droppedUploadPayload({ files: [file] })).toEqual({
      files: [file],
      items: [],
    });
    expect(item.getAsFile).not.toHaveBeenCalled();
  });

  it("plans dropped path inspection only for file payloads with an active upload target", () => {
    const file = new File(["content"], "upload.txt");
    const item = {
      kind: "file",
      getAsFile: vi.fn<() => File | null>(() => file),
    } as unknown as DataTransferItem;

    expect(
      uploadDropPlan({
        dataTransfer: { files: [file], items: [item], types: ["Files"] },
        hasUploadTarget: true,
      }),
    ).toEqual({
      kind: "inspect-dropped-paths",
      payload: { files: [file], items: [item] },
      preventDefault: true,
    });
    expect(
      uploadDropPlan({
        dataTransfer: { files: [file], types: ["Files"] },
        hasUploadTarget: false,
      }),
    ).toEqual({ kind: "noop", preventDefault: false });
    expect(
      uploadDropPlan({
        dataTransfer: { files: [file], types: ["text/plain"] },
        hasUploadTarget: true,
      }),
    ).toEqual({ kind: "noop", preventDefault: false });
  });
});
