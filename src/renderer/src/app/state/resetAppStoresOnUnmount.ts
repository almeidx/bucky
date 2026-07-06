import { resetAppUi } from "../../state/appUiStore.js";
import { resetBucketList } from "../../state/bucketListStore.js";
import { resetCommandPalette } from "../../state/commandPaletteStore.js";
import { closeContextMenus } from "../../state/contextMenuStore.js";
import { resetDialog } from "../../state/dialogStore.js";
import { resetObjectDetails } from "../../state/objectDetailsStore.js";
import { resetObjectListFocus } from "../../state/objectListFocusStore.js";
import { resetObjectPage } from "../../state/objectPageStore.js";
import { resetRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { resetRequestLifecycle } from "../../state/requestLifecycleStore.js";
import { resetTransferActivity } from "../../state/transferActivityStore.js";

export function resetAppStoresOnUnmount(): void {
  resetDialog();
  resetCommandPalette();
  closeContextMenus();
  resetAppUi();
  resetBucketList();
  resetRequestLifecycle();
  resetObjectDetails();
  resetObjectListFocus();
  resetObjectPage();
  resetRendererSnapshot();
  resetTransferActivity();
}
