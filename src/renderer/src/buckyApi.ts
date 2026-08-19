import type { BuckyApi } from "../../preload/api.js";

export function getBuckyApi(): BuckyApi {
  const api = window.bucky;
  if (!api) {
    throw new Error("Missing Bucky preload API.");
  }
  return api;
}
