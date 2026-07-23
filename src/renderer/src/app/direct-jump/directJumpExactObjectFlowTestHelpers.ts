import { screen, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { DirectJumpResult, HeadObjectDetails } from "../../../../shared/types.js";
import { renderWithMockApi } from "../../test/appTestHarness.js";

export const exactObjectBucket = "reports";
export const exactObjectKey = "archive/report.csv";
export const exactObjectPath = "s3://reports/archive/report.csv";
export const exactObjectPrefix = "archive/";

type DirectJump = Pick<BuckyApi, "directJump">["directJump"];
type HeadObject = Pick<BuckyApi, "headObject">["headObject"];
type ExactObjectJumpApiOverrides = Partial<
  Pick<BuckyApi, "directJump" | "headObject" | "listBuckets">
>;

export async function renderExactObjectJump(options: { api?: ExactObjectJumpApiOverrides } = {}) {
  const { api } = await renderWithMockApi({
    api: {
      directJump: exactObjectDirectJump(),
      headObject: exactObjectHeadObject(),
      ...options.api,
    },
  });
  const user = userEvent.setup();

  await screen.findByText("manifest.json");

  return { api, user };
}

export async function submitExactObjectJump(user: UserEvent): Promise<void> {
  await user.type(screen.getByLabelText("Path or S3 URI"), `${exactObjectPath}{Enter}`);
}

export async function expectReportsBucketActiveAndVerified(): Promise<void> {
  const reportsBucket = await screen.findByRole("button", { name: "Open bucket reports" });

  expect(reportsBucket).toHaveAttribute("aria-current", "page");
  expect(within(reportsBucket).getByText("pinned")).toBeInTheDocument();
  expect(
    within(reportsBucket.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
      "Bucket status: verified",
    ),
  ).toHaveTextContent("verified");
}

export function exactObjectDirectJump() {
  return vi.fn<DirectJump>(async () => exactObjectDirectJumpResult());
}

export function exactObjectHeadObject() {
  return vi.fn<HeadObject>(async () => exactObjectDetails());
}

export function exactObjectDirectJumpResult(): DirectJumpResult {
  return {
    bucket: exactObjectBucket,
    prefix: exactObjectPrefix,
    selectedKey: exactObjectKey,
    treatedAs: "object",
    rows: {
      bucket: exactObjectBucket,
      prefix: exactObjectPrefix,
      rows: [
        {
          id: `object:${exactObjectKey}`,
          type: "object",
          key: exactObjectKey,
          displayName: "report.csv",
          size: 256,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    },
  };
}

export function exactObjectDetails(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
  return {
    bucket: exactObjectBucket,
    key: exactObjectKey,
    escapedKey: exactObjectKey,
    s3Uri: exactObjectPath,
    size: 256,
    contentType: "text/csv",
    metadata: {},
    ...patch,
  };
}
