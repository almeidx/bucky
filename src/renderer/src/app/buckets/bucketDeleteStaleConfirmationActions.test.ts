import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import { createBucketDeleteStaleConfirmationActions } from "./bucketDeleteStaleConfirmationActions.js";
import { bucket, deleteDialog, source, tab } from "./bucketDeleteActionsTestFixtures.js";

describe("bucket delete stale confirmation actions", () => {
  it("closes only stale matching dialogs and preserves existing object-page fields", () => {
    const active = staleOptions({ activeTab: tab() });

    expect(active.actions.closeStaleDeleteBucketDialog(bucket(), source)).toBe(false);
    expect(active.dialog).toEqual(deleteDialog());
    expect(active.page.status).toBe("Loaded.");

    const stale = staleOptions({ activeTab: tab({ id: "other-tab" as BrowseTabState["id"] }) });

    expect(stale.actions.closeStaleDeleteBucketDialog(bucket(), source)).toBe(true);
    expect(stale.dialog).toEqual({ kind: "none" });
    expect(stale.page).toMatchObject({
      fullyLoaded: true,
      status: "Bucket context changed. Open the bucket menu again to continue.",
    });
  });
});

function staleOptions({ activeTab }: { activeTab: BrowseTabState | undefined }) {
  let dialog: DialogState = deleteDialog();
  let page = objectPage();
  const options = {
    latestActiveTab: () => activeTab,
    setDialog: vi.fn<BucketDeleteActionsOptions["setDialog"]>((update) => {
      dialog = typeof update === "function" ? update(dialog) : update;
    }),
    setObjectPage: vi.fn<(update: ObjectPageUpdater) => void>((update) => {
      page = typeof update === "function" ? update(page) : update;
    }),
  };
  return {
    actions: createBucketDeleteStaleConfirmationActions(options),
    get dialog() {
      return dialog;
    },
    get page() {
      return page;
    },
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Loaded.",
    fullyLoaded: true,
  };
}
