import { describe, expect, it } from "vitest";
import {
  STALE_STARTUP_PREFIX_ACTIVATION_STATUS,
  STARTUP_PREFIX_REFRESH_TO_LOAD_STATUS,
  staleStartupPrefixObjectPage,
  startupPrefixRefreshToLoadObjectPage,
} from "./startupPrefixState.js";
import { objectPage } from "./startupPrefixStateTestHelpers.js";

describe("startup prefix object-page state", () => {
  it("builds stale activation and refresh-to-load object pages without dropping rows", () => {
    const page = objectPage();
    const stalePage = staleStartupPrefixObjectPage(page);
    const refreshPage = startupPrefixRefreshToLoadObjectPage(page);

    expect(stalePage).not.toBe(page);
    expect(refreshPage).not.toBe(page);
    expect(page).toMatchObject({
      loading: true,
      status: "Loading prefix.",
    });
    expect(stalePage).toEqual({
      ...page,
      loading: false,
      status: STALE_STARTUP_PREFIX_ACTIVATION_STATUS,
    });
    expect(refreshPage).toEqual({
      ...page,
      loading: false,
      status: STARTUP_PREFIX_REFRESH_TO_LOAD_STATUS,
    });
    expect(stalePage).toMatchObject({
      rows: page.rows,
      continuationToken: "next-token",
      isTruncated: true,
      fullyLoaded: false,
    });
    expect(refreshPage).toMatchObject({
      rows: page.rows,
      continuationToken: "next-token",
      isTruncated: true,
      fullyLoaded: false,
    });
  });
});
