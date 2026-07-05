import { afterEach, describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../shared/types.js";
import {
  INITIAL_OBJECT_PAGE_STATE,
  objectPageStore,
  resetObjectPage,
  setObjectPage,
} from "./objectPageStore.js";

const row: ObjectRow = {
  displayName: "alpha.txt",
  id: "object:alpha.txt",
  key: "alpha.txt",
  type: "object",
};

describe("objectPageStore", () => {
  afterEach(() => {
    resetObjectPage();
  });

  it("updates and resets object page state", () => {
    setObjectPage({
      rows: [row],
      continuationToken: "next-page",
      fullyLoaded: false,
      isTruncated: true,
      loading: false,
      status: "Loaded prefix.",
    });

    expect(objectPageStore.state).toEqual({
      rows: [row],
      continuationToken: "next-page",
      fullyLoaded: false,
      isTruncated: true,
      loading: false,
      status: "Loaded prefix.",
    });

    setObjectPage((current) => ({
      ...current,
      loading: true,
      status: "Loading next page.",
    }));

    expect(objectPageStore.state).toMatchObject({
      loading: true,
      status: "Loading next page.",
    });

    resetObjectPage();

    expect(objectPageStore.state).toEqual(INITIAL_OBJECT_PAGE_STATE);
  });

  it("preserves the current state object for no-op functional updates", () => {
    setObjectPage((current) => ({
      ...current,
      status: "Refresh to load.",
    }));
    const previous = objectPageStore.state;

    setObjectPage((current) => current);

    expect(objectPageStore.state).toBe(previous);
  });
});
