import { within } from "@testing-library/react";
import { expect } from "vitest";

export function getInspectorView(): ReturnType<typeof within> {
  const inspectorPane = document.querySelector(".inspector");
  expect(inspectorPane).toBeInstanceOf(HTMLElement);
  return within(inspectorPane as HTMLElement);
}
