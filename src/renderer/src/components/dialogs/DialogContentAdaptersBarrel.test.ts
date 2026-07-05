import { describe, expect, it } from "vitest";
import {
  DownloadDialogAdapter,
  PresignDialogAdapter,
  RowCeilingDialogAdapter,
  UploadDialogAdapter,
} from "./DialogContentAdapters.js";
import { DownloadDialogAdapter as DownloadDialogAdapterSource } from "./DownloadDialogAdapter.js";
import { PresignDialogAdapter as PresignDialogAdapterSource } from "./PresignDialogAdapter.js";
import { RowCeilingDialogAdapter as RowCeilingDialogAdapterSource } from "./RowCeilingDialogAdapter.js";
import { UploadDialogAdapter as UploadDialogAdapterSource } from "./UploadDialogAdapter.js";

describe("DialogContentAdapters barrel", () => {
  it("re-exports dialog content adapter components", () => {
    expect(DownloadDialogAdapter).toBe(DownloadDialogAdapterSource);
    expect(PresignDialogAdapter).toBe(PresignDialogAdapterSource);
    expect(RowCeilingDialogAdapter).toBe(RowCeilingDialogAdapterSource);
    expect(UploadDialogAdapter).toBe(UploadDialogAdapterSource);
  });
});
