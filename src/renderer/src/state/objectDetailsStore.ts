import { useSelector } from "@tanstack/react-store";
import type { HeadObjectDetails, PreviewResult } from "../../../shared/types.js";
import { sessionStore, type Update, withField } from "./appSession.js";
import type { DialogSource } from "./dialogSources.js";

export interface ObjectPreviewTarget {
	key: string;
	source: DialogSource;
}

interface ObjectDetailsState {
	inspector?: HeadObjectDetails;
	preview?: PreviewResult;
	previewTarget?: ObjectPreviewTarget;
}

const INITIAL_OBJECT_DETAILS_STATE: ObjectDetailsState = {};

export const objectDetailsStore = sessionStore(INITIAL_OBJECT_DETAILS_STATE, (store) => ({
	reset(): void {
		store.setState(() => INITIAL_OBJECT_DETAILS_STATE);
	},
	setField<K extends keyof ObjectDetailsState>(key: K, update: Update<ObjectDetailsState[K]>): void {
		store.setState((state) => withField(state, key, update));
	},
	clearPreview(): void {
		store.setState((state) =>
			state.preview === undefined && state.previewTarget === undefined
				? state
				: { ...state, preview: undefined, previewTarget: undefined },
		);
	},
}));

export function resetObjectDetails(): void {
	objectDetailsStore.actions.reset();
}

export function setInspector(update: Update<HeadObjectDetails | undefined>): void {
	objectDetailsStore.actions.setField("inspector", update);
}

/** Clearing the preview (passing undefined itself, not an updater returning it) also forgets its target. */
export function setPreview(update: Update<PreviewResult | undefined>): void {
	if (update === undefined) {
		objectDetailsStore.actions.clearPreview();
	} else {
		objectDetailsStore.actions.setField("preview", update);
	}
}

export function setPreviewTarget(update: Update<ObjectPreviewTarget | undefined>): void {
	objectDetailsStore.actions.setField("previewTarget", update);
}

export function getInspectorDetails(): HeadObjectDetails | undefined {
	return objectDetailsStore.state.inspector;
}

export function useInspectorDetails(): HeadObjectDetails | undefined {
	return useSelector(objectDetailsStore, (state) => state.inspector);
}

export function useObjectPreview(): PreviewResult | undefined {
	return useSelector(objectDetailsStore, (state) => state.preview);
}

export function useObjectPreviewTarget(): ObjectPreviewTarget | undefined {
	return useSelector(objectDetailsStore, (state) => state.previewTarget);
}

export function isObjectPreviewOpen(): boolean {
	return Boolean(objectDetailsStore.state.preview);
}

export function useObjectPreviewOpen(): boolean {
	return useSelector(objectDetailsStore, (state) => Boolean(state.preview));
}
