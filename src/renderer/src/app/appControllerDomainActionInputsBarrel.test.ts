import { describe, expect, it } from "vitest";
import {
  buildDomainBucketActionsOptions,
  buildDomainClipboardActionsOptions,
  buildDomainConnectionActionsOptions,
  buildDomainContextMenuActionsOptions,
  buildDomainObjectActionsOptions,
  buildDomainTransferActionsOptions,
} from "./appControllerDomainActionInputs.js";
import {
  buildDomainBucketActionsOptions as buildDomainBucketActionsOptionsSource,
  buildDomainClipboardActionsOptions as buildDomainClipboardActionsOptionsSource,
  buildDomainContextMenuActionsOptions as buildDomainContextMenuActionsOptionsSource,
  buildDomainTransferActionsOptions as buildDomainTransferActionsOptionsSource,
} from "./appControllerDomainBaseActionInputs.js";
import {
  buildDomainConnectionActionsOptions as buildDomainConnectionActionsOptionsSource,
  buildDomainObjectActionsOptions as buildDomainObjectActionsOptionsSource,
} from "./appControllerDomainEntityActionInputs.js";

describe("app controller domain action input barrel", () => {
  it("re-exports base and entity domain input builders", () => {
    expect(buildDomainBucketActionsOptions).toBe(buildDomainBucketActionsOptionsSource);
    expect(buildDomainClipboardActionsOptions).toBe(buildDomainClipboardActionsOptionsSource);
    expect(buildDomainContextMenuActionsOptions).toBe(buildDomainContextMenuActionsOptionsSource);
    expect(buildDomainTransferActionsOptions).toBe(buildDomainTransferActionsOptionsSource);
    expect(buildDomainConnectionActionsOptions).toBe(buildDomainConnectionActionsOptionsSource);
    expect(buildDomainObjectActionsOptions).toBe(buildDomainObjectActionsOptionsSource);
  });
});
