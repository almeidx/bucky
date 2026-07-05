import { afterEach, describe, expect, it } from "vitest";
import type { HeadObjectDetails, PreviewResult } from "../../../shared/types.js";
import {
  objectDetailsStore,
  resetObjectDetails,
  setInspector,
  setPreview,
} from "./objectDetailsStore.js";

const inspector: HeadObjectDetails = {
  bucket: "example-backups",
  escapedKey: "manifest.json",
  key: "manifest.json",
  metadata: { owner: "ops" },
  s3Uri: "s3://example-backups/manifest.json",
};

const preview: PreviewResult = {
  bytesFetched: 12,
  kind: "text",
  text: '{"ok":true}',
  title: "manifest.json",
};

describe("objectDetailsStore", () => {
  afterEach(() => {
    resetObjectDetails();
  });

  it("updates and resets object detail state", () => {
    setInspector(inspector);
    setPreview(preview);

    expect(objectDetailsStore.state).toEqual({ inspector, preview });

    setInspector((current) => current && { ...current, key: "renamed.json" });
    setPreview((current) => current && { ...current, title: "renamed.json" });

    expect(objectDetailsStore.state.inspector?.key).toBe("renamed.json");
    expect(objectDetailsStore.state.preview?.title).toBe("renamed.json");

    resetObjectDetails();

    expect(objectDetailsStore.state).toEqual({});
  });

  it("preserves the current state object for no-op functional updates", () => {
    setInspector(inspector);
    setPreview(preview);
    const previous = objectDetailsStore.state;

    setInspector((current) => current);
    setPreview((current) => current);

    expect(objectDetailsStore.state).toBe(previous);
  });
});
