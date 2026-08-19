import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import { renderWithMockApi } from "../../test/appTestHarness.js";

type DirectJumpResult = Awaited<ReturnType<BuckyApi["directJump"]>>;

interface RenderDirectJumpPathInputOptions {
  api?: Partial<BuckyApi>;
  appState?: AppState;
  state?: Partial<BrowseTabState>;
  settledRowText?: string | undefined;
}

export async function renderDirectJumpPathInput({
  api: apiOverrides,
  appState,
  state,
  settledRowText = "manifest.json",
}: RenderDirectJumpPathInputOptions = {}): Promise<{
  api: BuckyApi;
  pathInput: HTMLElement;
  user: ReturnType<typeof userEvent.setup>;
}> {
  const { api } = await renderWithMockApi({ api: apiOverrides, appState, state });
  const user = userEvent.setup();
  if (settledRowText !== undefined) {
    await screen.findByText(settledRowText);
  }
  const pathInput = await screen.findByLabelText("Path or S3 URI");

  return { api, pathInput, user };
}

export function directJumpPrefixResult(
  prefix: string,
  displayName: string,
  size: number,
): DirectJumpResult {
  return {
    bucket: "example-backups",
    prefix,
    treatedAs: "prefix",
    rows: {
      bucket: "example-backups",
      prefix,
      rows: [
        {
          displayName,
          id: `object:${prefix}${displayName}`,
          key: `${prefix}${displayName}`,
          size,
          type: "object",
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    },
  };
}
