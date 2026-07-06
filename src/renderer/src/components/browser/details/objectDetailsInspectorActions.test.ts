import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../../shared/types.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
import { createObjectDetailsInspectorActions } from "./objectDetailsInspectorActions.js";
import {
  activeTabForSource,
  bucket,
  connectionId,
  key,
} from "./objectDetailsLoadActionsTestHelpers.js";

describe("objectDetailsInspectorActions", () => {
  it("loads inspector details for the active bucket tab", async () => {
    const loadObjectDetailsForLocation = vi.fn<LoadObjectDetailsForLocation>();
    const actions = createObjectDetailsInspectorActions({
      activeTab: activeTabForSource(),
      loadObjectDetailsForLocation,
    });

    await actions.loadInspector(key, true);

    expect(loadObjectDetailsForLocation).toHaveBeenCalledWith(connectionId, bucket, key, true);
  });

  it("uses the non-tagged inspector load by default", async () => {
    const loadObjectDetailsForLocation = vi.fn<LoadObjectDetailsForLocation>();
    const actions = createObjectDetailsInspectorActions({
      activeTab: activeTabForSource(),
      loadObjectDetailsForLocation,
    });

    await actions.loadInspector(key);

    expect(loadObjectDetailsForLocation).toHaveBeenCalledWith(connectionId, bucket, key, false);
  });

  it("ignores non-bucket active tabs", async () => {
    const loadObjectDetailsForLocation = vi.fn<LoadObjectDetailsForLocation>();

    for (const activeTab of [
      undefined,
      activeTabForSource({ bucket: undefined }),
      activeTabForSource({ connectionId: undefined }),
    ] satisfies Array<BrowseTabState | undefined>) {
      const actions = createObjectDetailsInspectorActions({
        activeTab,
        loadObjectDetailsForLocation,
      });

      await actions.loadInspector(key);
    }

    expect(loadObjectDetailsForLocation).not.toHaveBeenCalled();
  });
});
