import { HotkeyManager, KeyStateTracker, SequenceManager } from "@tanstack/react-hotkeys";
import { toast } from "sonner";
import { resetCommandPaletteReturnFocus } from "../components/command/commandPaletteFocusTarget.js";
import { resetObjectOperationReturnFocus } from "../components/dialogs/dialogReturnFocus.js";
import { resetAppUi } from "../state/appUiStore.js";
import { resetBucketList } from "../state/bucketListStore.js";
import { resetCommandPalette } from "../state/commandPaletteStore.js";
import { closeContextMenus } from "../state/contextMenuStore.js";
import { resetDialog } from "../state/dialogStore.js";
import { clearFilterDraft } from "../state/filterDraftStore.js";
import { resetObjectDetails } from "../state/objectDetailsStore.js";
import { resetObjectListFocus } from "../state/objectListFocusStore.js";
import { resetObjectPage } from "../state/objectPageStore.js";
import { resetRendererSnapshot } from "../state/rendererSnapshotStore.js";
import { resetRequestLifecycle } from "../state/requestLifecycleStore.js";
import { setThemeMode } from "../state/themeModeStore.js";
import { resetTransferActivity } from "../state/transferActivityStore.js";

export function resetRendererStores(): void {
  resetAppUi();
  resetBucketList();
  resetCommandPalette();
  resetCommandPaletteReturnFocus();
  resetObjectOperationReturnFocus();
  closeContextMenus();
  resetDialog();
  clearFilterDraft();
  resetObjectDetails();
  resetObjectListFocus();
  resetObjectPage();
  resetRendererSnapshot();
  resetRequestLifecycle();
  resetTransferActivity();
}

export function resetRendererSingletons(): void {
  resetRendererStores();
  setThemeMode("system");
  toast.dismiss();
  HotkeyManager.resetInstance();
  KeyStateTracker.resetInstance();
  SequenceManager.resetInstance();
}
