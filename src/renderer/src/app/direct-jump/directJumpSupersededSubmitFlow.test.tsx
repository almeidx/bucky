/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { connectionId, deferred, installAppTestHooks } from "../../test/appTestHarness.js";
import {
  directJumpPrefixResult,
  renderDirectJumpPathInput,
} from "./directJumpStaleFlowTestHelpers.js";

describe("direct jump superseded-submit flow", () => {
  installAppTestHooks();

  it("ignores stale direct path jump responses from older submits", async () => {
    type DirectJumpResult = Awaited<ReturnType<BuckyApi["directJump"]>>;
    const configsJump = deferred<DirectJumpResult>();
    const logsJump = deferred<DirectJumpResult>();
    const directJump = vi.fn<BuckyApi["directJump"]>((_connection, _bucket, path) => {
      if (path === "configs/") {
        return configsJump.promise;
      }
      if (path === "logs/") {
        return logsJump.promise;
      }
      throw new Error(`Unexpected path ${path}`);
    });
    const { api, pathInput, user } = await renderDirectJumpPathInput({ api: { directJump } });
    vi.mocked(api.updateTab).mockClear();

    await user.type(pathInput, "configs/{Enter}");
    await waitFor(() =>
      expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
    );
    await user.clear(pathInput);
    await user.type(pathInput, "logs/{Enter}");

    logsJump.resolve(directJumpPrefixResult("logs/", "run.log", 32));

    expect(await screen.findByText("run.log")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalledTimes(1));

    configsJump.resolve(directJumpPrefixResult("configs/", "app.json", 100));
    await Promise.resolve();

    expect(api.updateTab).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("app.json")).not.toBeInTheDocument();
    expect(screen.getByText("run.log")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });
});
