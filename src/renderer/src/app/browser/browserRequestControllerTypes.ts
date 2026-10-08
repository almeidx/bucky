import type { HeadObjectDetails, PreviewResult } from "../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../state/objectDetailsStore.js";

export interface BrowserRequestControllerOptions {
	closeContextMenus: () => void;
	dialogOpen: () => boolean;
	setInspector: (update: ObjectDetailsUpdater<HeadObjectDetails>) => void;
	setPreview: (update: ObjectDetailsUpdater<PreviewResult>) => void;
}
