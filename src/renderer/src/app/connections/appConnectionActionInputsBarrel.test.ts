import { describe, expect, it } from "vitest";
import {
  buildConnectionCommandOptions,
  buildConnectionEditorOptions,
  buildConnectionImportOptions,
  buildConnectionManualBucketOptions,
  buildConnectionRemovalOptions,
  buildConnectionSidebarOptions,
} from "./appConnectionActionInputs.js";
import { buildConnectionCommandOptions as buildConnectionCommandOptionsSource } from "./appConnectionCommandActionInputs.js";
import { buildConnectionEditorOptions as buildConnectionEditorOptionsSource } from "./appConnectionEditorActionInputs.js";
import { buildConnectionImportOptions as buildConnectionImportOptionsSource } from "./appConnectionImportActionInputs.js";
import { buildConnectionManualBucketOptions as buildConnectionManualBucketOptionsSource } from "./appConnectionManualBucketActionInputs.js";
import { buildConnectionRemovalOptions as buildConnectionRemovalOptionsSource } from "./appConnectionRemovalActionInputs.js";
import { buildConnectionSidebarOptions as buildConnectionSidebarOptionsSource } from "./appConnectionSidebarActionInputs.js";

describe("appConnectionActionInputs barrel", () => {
  it("re-exports the connection action input builders", () => {
    expect(buildConnectionCommandOptions).toBe(buildConnectionCommandOptionsSource);
    expect(buildConnectionEditorOptions).toBe(buildConnectionEditorOptionsSource);
    expect(buildConnectionImportOptions).toBe(buildConnectionImportOptionsSource);
    expect(buildConnectionManualBucketOptions).toBe(buildConnectionManualBucketOptionsSource);
    expect(buildConnectionRemovalOptions).toBe(buildConnectionRemovalOptionsSource);
    expect(buildConnectionSidebarOptions).toBe(buildConnectionSidebarOptionsSource);
  });
});
