/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick } from "../../../test/appTestHarness.js";
import {
  fireHistoryMouseButton,
  renderAtConfigsPrefix,
} from "./browserMouseHistoryNavigationFlowTestHelpers.js";

describe("browser mouse history preview guard flow", () => {
  installAppTestHooks();

  it("ignores mouse history navigation while an object preview is open", async () => {
    const { api, listPrefix, user } = await renderAtConfigsPrefix({ withContentType: true });
    const objectList = screen.getByLabelText("Object list");
    await user.click(await screen.findByText("item.json"));
    await objectList.focus();
    await user.keyboard(" ");
    expect(await screen.findByRole("dialog", { name: "Object preview" })).toBeInTheDocument();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    fireHistoryMouseButton(3);

    await nextTick();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
    expect(listPrefix).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalled();
  });
});
