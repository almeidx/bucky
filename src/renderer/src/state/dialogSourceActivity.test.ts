import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../../shared/types.js";
import {
  bucketSelectionSourceFromTab,
  connectionDialogSourceFromTab,
  connectionSelectionSourceFromTab,
  dialogSourceFromTab,
  isActiveBucketSelectionSource,
  isActiveConnectionDialogSource,
  isActiveConnectionDialogSourceInState,
  isActiveConnectionSelectionSource,
  isActiveCopyContextSource,
  isActiveDialogSource,
  isActiveDialogSourceInState,
  isConnectionSelectionTargetInState,
  isTabActivationTargetInState,
} from "./dialogSourceActivity.js";
import {
  connectionId,
  connectionSource,
  makeState,
  source,
  tab,
  tabWith,
} from "./dialogSourceTestHelpers.js";

describe("dialogSourceActivity", () => {
  it("builds and matches object dialog sources", () => {
    expect(dialogSourceFromTab(tab)).toEqual(source);
    expect(dialogSourceFromTab(tabWith({ bucket: undefined }))).toBeUndefined();
    expect(dialogSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
    expect(isActiveDialogSource(tab, source)).toBe(true);
    expect(isActiveDialogSource(undefined, source)).toBe(false);
    expect(isActiveDialogSource(tabWith({ prefix: "other/" }), source)).toBe(false);
    expect(isActiveDialogSourceInState(makeState(tab), source)).toBe(true);
    expect(isActiveDialogSourceInState(makeState(tabWith({ bucket: "archive" })), source)).toBe(
      false,
    );
  });

  it("builds and matches connection and bucket sources", () => {
    const selectionSource = connectionSelectionSourceFromTab(tab);
    const bucketSource = bucketSelectionSourceFromTab(tab);

    expect(connectionDialogSourceFromTab(tab)).toEqual(connectionSource);
    expect(connectionDialogSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
    expect(selectionSource).toEqual(source);
    expect(connectionSelectionSourceFromTab(undefined)).toBeUndefined();
    expect(connectionSelectionSourceFromTab(tabWith({ connectionId: undefined }))).toEqual({
      tabId: tab.id,
      connectionId: undefined,
      bucket: source.bucket,
      prefix: source.prefix,
    });
    expect(bucketSource).toEqual(source);
    expect(bucketSelectionSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
    expect(isActiveConnectionDialogSource(tab, connectionSource)).toBe(true);
    expect(isActiveConnectionDialogSource(undefined, connectionSource)).toBe(false);
    expect(isActiveConnectionDialogSourceInState(makeState(tab), connectionSource)).toBe(true);
    expect(isActiveConnectionSelectionSource(tab, selectionSource!)).toBe(true);
    expect(isActiveBucketSelectionSource(tab, bucketSource!)).toBe(true);
    expect(isActiveCopyContextSource(tab, source)).toBe(true);
    expect(isActiveCopyContextSource(tabWith({ bucket: "archive" }), source)).toBe(false);
    expect(isActiveCopyContextSource(tab, connectionSource)).toBe(true);
    expect(isActiveCopyContextSource(tabWith({ connectionId: undefined }), connectionSource)).toBe(
      false,
    );
  });

  it("matches state-level connection selection and tab activation targets", () => {
    const selectionSource = connectionSelectionSourceFromTab(tab)!;
    const connectionShell = tabWith({ bucket: undefined, prefix: "" });
    const otherConnectionId = "connection-2" as ConnectionId;

    expect(
      isConnectionSelectionTargetInState(makeState(connectionShell), selectionSource, connectionId),
    ).toBe(true);
    expect(
      isConnectionSelectionTargetInState(
        { ...makeState(connectionShell), activeTabId: undefined },
        selectionSource,
        connectionId,
      ),
    ).toBe(false);
    expect(
      isConnectionSelectionTargetInState(
        makeState(tabWith({ id: "tab-2" as typeof tab.id, bucket: undefined, prefix: "" })),
        selectionSource,
        connectionId,
      ),
    ).toBe(false);
    expect(
      isConnectionSelectionTargetInState(
        makeState(connectionShell),
        selectionSource,
        otherConnectionId,
      ),
    ).toBe(false);
    expect(isConnectionSelectionTargetInState(makeState(tab), selectionSource, connectionId)).toBe(
      false,
    );
    expect(
      isConnectionSelectionTargetInState(
        makeState(tabWith({ bucket: undefined, prefix: "reports/" })),
        selectionSource,
        connectionId,
      ),
    ).toBe(false);
    expect(isTabActivationTargetInState(makeState(tab), tab)).toBe(true);
    expect(isTabActivationTargetInState(makeState(tabWith({ prefix: "other/" })), tab)).toBe(false);
  });
});
