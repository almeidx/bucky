import { type ComponentType, type ReactElement, type ReactNode, type RefObject, useRef, useState } from "react";
import { cn } from "#lib/utils";
import { captureActiveElement, type ReturnFocusHandoff, takeReturnFocus } from "../../app/returnFocus.js";
import { AlertDialog, AlertDialogContent } from "../../components/ui/alert-dialog.js";
import { Dialog, DialogContent } from "../../components/ui/dialog.js";
import type { OpenDialogState } from "../../state/dialogState.js";
import { setDialog } from "../../state/dialogStore.js";

/** The elements a dialog may return focus to, captured when its frame opened. */
interface DialogReturnFocusCandidates {
	/** What the launching surface left behind, in the order the declaration claims it. */
	claimed: readonly (HTMLElement | null)[];
	/** The element that had focus when the frame opened. */
	opener: HTMLElement | null;
}

/** How one dialog kind takes focus when it opens and gives it back when it closes. */
export interface DialogFocus<Dialog extends OpenDialogState> {
	/** Selector, within the dialog, of the element focused when it opens; default: the frame's choice. */
	initial?: string | ((dialog: Dialog) => string | undefined);
	/** What the dialog claims from the surface that launched it when its frame opens. */
	claims?: (dialog: Dialog) => readonly ReturnFocusHandoff[];
	/**
	 * Returns how to find the element focused when the dialog closes, or undefined to
	 * leave that to the dialog primitive. The two differ: with a finder focus is always
	 * moved (a finder returning null: to where the primitive would have put it); without
	 * one, the primitive leaves focus alone if an action moved it elsewhere meanwhile.
	 */
	final?: (dialog: Dialog, candidates: DialogReturnFocusCandidates) => (() => HTMLElement | null) | undefined;
}

/** Everything the frame needs to know about one dialog kind. */
export interface DialogDeclaration<Dialog extends OpenDialogState> {
	Content: ComponentType<{ dialog: Dialog }>;
	/**
	 * - `confirmation`: an alert dialog, which opens on its cancel button.
	 * - `form`: a dialog whose form brings its own cancel button.
	 * - `compact-form`: a form at the narrow width.
	 * - `plain`: a dialog with the corner close button.
	 */
	frame: "confirmation" | "form" | "compact-form" | "plain";
	/** Tells one opening of the kind from the next, which starts with fresh contents; default: every opening is the same one. */
	instance?: (dialog: Dialog) => string | number;
	className?: (dialog: Dialog) => string;
	focus?: DialogFocus<Dialog>;
}

interface DialogFrameProps {
	children: ReactNode;
	declaration: DialogDeclaration<OpenDialogState>;
	dialog: OpenDialogState;
}

export function DialogFrame({ children, declaration, dialog }: DialogFrameProps): ReactElement {
	const frame = useDialogFrame(declaration, dialog);
	const initialFocus = declaration.focus?.initial;
	const initialFocusSelector = typeof initialFocus === "function" ? initialFocus(dialog) : initialFocus;

	return (
		<Dialog key={frame.key} open onOpenChange={frame.onOpenChange}>
			<DialogContent
				ref={frame.contentRef}
				className={cn(
					"max-h-[82vh] overflow-hidden",
					declaration.className?.(dialog),
					declaration.frame === "compact-form" && "sm:max-w-lg",
				)}
				finalFocus={frame.finalFocus}
				initialFocus={
					initialFocusSelector
						? () => frame.contentRef.current?.querySelector<HTMLElement>(initialFocusSelector) ?? null
						: undefined
				}
				showCloseButton={declaration.frame === "plain"}
			>
				{children}
			</DialogContent>
		</Dialog>
	);
}

export function ConfirmationDialogFrame({ children, declaration, dialog }: DialogFrameProps): ReactElement {
	const frame = useDialogFrame(declaration, dialog);

	return (
		<AlertDialog key={frame.key} open onOpenChange={frame.onOpenChange}>
			<AlertDialogContent
				ref={frame.contentRef}
				className={declaration.className?.(dialog)}
				finalFocus={frame.finalFocus}
				initialFocus={() => frame.contentRef.current?.querySelector<HTMLElement>("[data-slot='alert-dialog-cancel']")}
			>
				{children}
			</AlertDialogContent>
		</AlertDialog>
	);
}

interface DialogFrameState {
	contentRef: RefObject<HTMLDivElement | null>;
	finalFocus: (() => HTMLElement | null) | undefined;
	key: string;
	onOpenChange: (open: boolean, eventDetails: { cancel: () => void }) => void;
}

function useDialogFrame(declaration: DialogDeclaration<OpenDialogState>, dialog: OpenDialogState): DialogFrameState {
	const contentRef = useRef<HTMLDivElement>(null);
	// Captured once per frame: a dialog that replaces another of the same frame
	// returns focus to where the first one was opened from.
	const [returnFocusCandidates] = useState<DialogReturnFocusCandidates>(() => ({
		opener: captureActiveElement(),
		claimed: (declaration.focus?.claims?.(dialog) ?? []).map(takeReturnFocus),
	}));

	return {
		contentRef,
		finalFocus: declaration.focus?.final?.(dialog, returnFocusCandidates),
		key: declaration.instance ? `${dialog.kind}:${declaration.instance(dialog)}` : dialog.kind,
		onOpenChange: (open, eventDetails) => {
			if (open) {
				return;
			}
			// A dialog whose submission is in flight stays open until it settles.
			if (contentRef.current?.querySelector('[aria-busy="true"]')) {
				eventDetails.cancel();
				return;
			}
			setDialog({ kind: "none" });
		},
	};
}
