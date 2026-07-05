import { afterEach, describe, expect, it } from "vitest";
import {
  objectListFocusStore,
  resetObjectListFocus,
  setFocusedRowId,
  setSelectedIndexAnchor,
} from "./objectListFocusStore.js";

describe("objectListFocusStore", () => {
  afterEach(() => {
    resetObjectListFocus();
  });

  it("updates and resets object-list focus state", () => {
    setFocusedRowId("object:alpha");
    setSelectedIndexAnchor(2);

    expect(objectListFocusStore.state).toEqual({
      focusedRowId: "object:alpha",
      selectedIndexAnchor: 2,
    });

    setFocusedRowId((current) => (current === "object:alpha" ? "object:beta" : current));
    setSelectedIndexAnchor((current) => (current === undefined ? 0 : current + 1));

    expect(objectListFocusStore.state).toEqual({
      focusedRowId: "object:beta",
      selectedIndexAnchor: 3,
    });

    resetObjectListFocus();

    expect(objectListFocusStore.state).toEqual({});
  });

  it("preserves the current state object for no-op functional updates", () => {
    setFocusedRowId("object:alpha");
    setSelectedIndexAnchor(1);
    const previous = objectListFocusStore.state;

    setFocusedRowId((current) => current);
    setSelectedIndexAnchor((current) => current);

    expect(objectListFocusStore.state).toBe(previous);
  });
});
