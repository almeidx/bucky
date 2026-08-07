import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { resetRendererSingletons } from "./rendererStateResets.js";

if (typeof Element !== "undefined" && typeof Element.prototype.getAnimations !== "function") {
  Element.prototype.getAnimations = () => [];
}

afterEach(() => {
  cleanup();
  resetRendererSingletons();
});
