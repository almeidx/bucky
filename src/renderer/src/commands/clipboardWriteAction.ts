import type { BrowseTabState } from "../../../shared/types.js";
import { isActiveCopyContextSource } from "../utils/appHelpers.js";
import type { CopyContextSource } from "../state/dialogSources.js";
import type { ObjectPageUpdater } from "../state/objectPageStore.js";
import { copyFailedObjectPage, staleCopyObjectPage } from "./clipboardState.js";

interface ClipboardWriteActionOptions {
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
  writeText?(text: string): Promise<void>;
}

export type ClipboardWriteAction = (
  label: string,
  text: string,
  source?: CopyContextSource,
) => Promise<void>;

export function createClipboardWriteAction({
  latestActiveTab,
  setObjectPage,
  writeText = (text) => navigator.clipboard.writeText(text),
}: ClipboardWriteActionOptions): ClipboardWriteAction {
  return async function copyText(
    label: string,
    text: string,
    source?: CopyContextSource,
  ): Promise<void> {
    try {
      await writeText(text);
    } catch (error) {
      if (source && !isActiveCopyContextSource(latestActiveTab(), source)) {
        setObjectPage(staleCopyObjectPage);
        return;
      }
      setObjectPage((current) => copyFailedObjectPage(current, label, error));
    }
  };
}
