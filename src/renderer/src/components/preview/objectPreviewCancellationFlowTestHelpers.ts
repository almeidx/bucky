import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { renderWithMockApi, selectManifest } from "../../test/appTestHarness.js";

export type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;

interface DeferredPreview {
  promise: Promise<Preview>;
  reject(error: unknown): void;
  resolve(value: Preview): void;
}

interface InProgressPreviewOptions {
  cancelPreviewRequest?: BuckyApi["cancelPreviewRequest"];
}

interface InProgressPreview {
  api: BuckyApi;
  previewResult: DeferredPreview;
  requestId: string;
  user: ReturnType<typeof userEvent.setup>;
}

export async function renderInProgressPreview({
  cancelPreviewRequest,
}: InProgressPreviewOptions = {}): Promise<InProgressPreview> {
  const previewResult = Promise.withResolvers<Preview>();
  const { api } = await renderWithMockApi({
    api: {
      preview: vi.fn<BuckyApi["preview"]>(() => previewResult.promise),
      ...(cancelPreviewRequest ? { cancelPreviewRequest } : {}),
    },
  });
  const user = userEvent.setup();
  await selectManifest(user);

  await user.click(screen.getByRole("button", { name: "Preview object" }));
  await waitFor(() => expect(api.preview).toHaveBeenCalled());
  const requestId = vi.mocked(api.preview).mock.calls[0]?.[0].requestId;
  if (!requestId) {
    throw new Error("Expected in-progress preview request id.");
  }

  return { api, previewResult, requestId, user };
}

export function textPreview(text: string): Preview {
  return {
    bytesFetched: text.length,
    kind: "text",
    text,
    title: "manifest.json",
  };
}
