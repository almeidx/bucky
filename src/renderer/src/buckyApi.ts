import type { BuckyApi } from "../../preload/api.js";

let testApi: BuckyApi | undefined;

export function getBuckyApi(): BuckyApi {
  const api = testApi ?? window.bucky;
  if (!api) {
    throw new Error("Missing Bucky preload API.");
  }
  return api;
}

export function setBuckyApiForTests(api: BuckyApi | undefined): void {
  testApi = api;
}
