import { waitFor } from "@testing-library/react";
import { expect } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import { connectionId } from "../../../../test/appTestHarness.js";

export function expectStartedDelete(
  api: Pick<BuckyApi, "startDelete">,
  keys: string[],
  prefixes: string[],
): Promise<void> {
  return waitFor(() =>
    expect(api.startDelete).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      keys,
      prefixes,
    }),
  );
}
