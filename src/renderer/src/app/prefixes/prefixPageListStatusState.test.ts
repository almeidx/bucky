import { describe, expect, it } from "vitest";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import {
  canceledPageListObjectPage,
  cancelingPageListObjectPage,
  cancelPageListFailureObjectPage,
  cancelPageListRequestStatusLabel,
  stalePrefixRefreshObjectPage,
} from "./prefixPageListStatusState.js";

describe("prefixPageListStatusState", () => {
  it("builds cancel request labels and in-flight statuses by request kind", () => {
    expect(cancelPageListRequestStatusLabel(cancelState("refresh"))).toBe("Cancel prefix load");
    expect(cancelPageListRequestStatusLabel(cancelState("prefetch"))).toBe("Cancel next page load");

    expect(cancelingPageListObjectPage(objectPage(), cancelState("refresh"))).toMatchObject({
      loading: true,
      status: "Canceling prefix load.",
    });
    expect(cancelingPageListObjectPage(objectPage(), cancelState("prefetch"))).toMatchObject({
      loading: true,
      status: "Canceling next page load.",
    });
  });

  it("builds canceled and failed cancel object-page statuses", () => {
    expect(canceledPageListObjectPage(objectPage(), cancelState("refresh"))).toMatchObject({
      loading: false,
      status: "Prefix load canceled.",
    });
    expect(canceledPageListObjectPage(objectPage(), cancelState("prefetch"))).toMatchObject({
      loading: false,
      status: "Next page load canceled.",
    });
    expect(
      cancelPageListFailureObjectPage(
        objectPage(),
        "Cancel next page load",
        new Error("Request already finished."),
      ),
    ).toMatchObject({
      loading: true,
      status: "Cancel next page load failed: Request already finished.",
    });
  });

  it("builds stale prefix refresh object-page statuses", () => {
    expect(stalePrefixRefreshObjectPage(objectPage())).toMatchObject({
      loading: false,
      status: "Prefix context changed. Refresh again to continue.",
    });
    expect(stalePrefixRefreshObjectPage(objectPage(), "Bucket changed.")).toMatchObject({
      loading: false,
      status: "Bucket changed.",
    });
  });
});

function cancelState(kind: PageListCancelState["kind"]): PageListCancelState {
  return {
    canceled: true,
    kind,
    requestId: `${kind}-request`,
  };
}

function objectPage(): ObjectPageState {
  return {
    continuationToken: "next-token",
    fullyLoaded: false,
    isTruncated: true,
    loading: true,
    rows: [],
    status: "Loading prefix.",
  };
}
