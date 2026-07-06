import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";

export type DirectJump = BuckyApi["directJump"];
export type SetRowSoftCeiling = BuckyApi["setRowSoftCeiling"];

type User = ReturnType<typeof userEvent.setup>;

export function directJumpToLargePartialPrefix() {
  return vi.fn<DirectJump>(async () => ({
    bucket: "example-backups",
    prefix: "logs/",
    treatedAs: "prefix",
    rows: {
      bucket: "example-backups",
      prefix: "logs/",
      rows: [
        {
          id: "object:logs/a.log",
          type: "object",
          key: "logs/a.log",
          displayName: "a.log",
          size: 1,
        },
        {
          id: "object:logs/b.log",
          type: "object",
          key: "logs/b.log",
          displayName: "b.log",
          size: 2,
        },
      ],
      continuationToken: "page-2",
      isTruncated: true,
      loadedCount: 2,
      statusMessage: "Loaded first page.",
    },
  }));
}

export async function openLargePartialPrefix(user: User): Promise<void> {
  await screen.findByText("manifest.json");
  await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");
  await screen.findByText("Row Soft Ceiling");
}

export async function enterRowSoftCeiling(user: User, value: string): Promise<void> {
  const ceilingInput = screen.getByLabelText("New row soft ceiling");
  await user.clear(ceilingInput);
  await user.type(ceilingInput, value);
}
