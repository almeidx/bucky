import { Download } from "lucide-react";
import { type ReactElement, useState } from "react";
import { Button } from "#components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from "#components/ui/empty";
import { ScrollArea } from "#components/ui/scroll-area";
import { Spinner } from "#components/ui/spinner";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { type ObjectPreviewTarget, useObjectPreviewTarget } from "../../state/objectDetailsStore.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { useDownloadAttempt } from "../../state/requestLifecycleStore.js";
import { requestDownload } from "../transfers/downloadActions.js";
import { PreviewFindText, type PreviewFindMatches } from "./previewFind.js";
import type { PreviewOverlayBodyModel } from "./previewOverlayBodyModel.js";

interface PreviewOverlayBodyProps {
	activeMatchIndex: number;
	matches: PreviewFindMatches;
	model: PreviewOverlayBodyModel;
}

export function PreviewOverlayBody({ activeMatchIndex, matches, model }: PreviewOverlayBodyProps): ReactElement {
	return (
		<ScrollArea className="min-h-0 min-w-0">
			<div className="h-full min-w-0" data-preview-body="">
				<output aria-atomic="true" aria-live="polite" className="sr-only">
					{model.kind === "message" ? model.message : ""}
				</output>
				{model.kind !== "loading" ? (
					<PreviewPane activeMatchIndex={activeMatchIndex} matches={matches} model={model} />
				) : (
					<Empty className="h-full min-h-[120px]">
						<EmptyHeader>
							<EmptyMedia>
								<Spinner />
							</EmptyMedia>
							<EmptyDescription>{model.message}</EmptyDescription>
						</EmptyHeader>
					</Empty>
				)}
			</div>
		</ScrollArea>
	);
}

function PreviewPane({
	activeMatchIndex,
	matches,
	model,
}: {
	activeMatchIndex: number;
	matches: PreviewFindMatches;
	model: Exclude<PreviewOverlayBodyModel, { kind: "loading" }>;
}): ReactElement {
	if (model.kind === "image") {
		return <PreviewImage key={model.dataUrl} model={model} />;
	}
	if (model.kind === "text") {
		return <PreviewFindText text={model.text} matches={matches} activeMatchIndex={activeMatchIndex} />;
	}
	return <PreviewMessage model={model} />;
}

function PreviewImage({ model }: { model: Extract<PreviewOverlayBodyModel, { kind: "image" }> }): ReactElement {
	const [loadFailed, setLoadFailed] = useState(false);

	return (
		<>
			<output aria-atomic="true" aria-live="polite" className="sr-only">
				{loadFailed ? "Preview unavailable." : ""}
			</output>
			{loadFailed ? (
				<PreviewMessage
					model={{
						downloadAriaLabel: "Download object",
						downloadLabel: "Download",
						kind: "message",
						message: "Preview unavailable.",
					}}
				/>
			) : (
				<img
					className="mx-auto block max-h-full max-w-full object-contain"
					src={model.dataUrl}
					alt={model.alt}
					onError={() => setLoadFailed(true)}
				/>
			)}
		</>
	);
}

function PreviewMessage({ model }: { model: Extract<PreviewOverlayBodyModel, { kind: "message" }> }): ReactElement {
	const downloadPending = Boolean(useDownloadAttempt());
	const previewTarget = useObjectPreviewTarget();
	return (
		<Empty className="h-full min-h-[120px]">
			<EmptyHeader>
				<EmptyDescription className="break-words [overflow-wrap:anywhere]">{model.message}</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Button
					aria-label={downloadPending ? "Preparing download" : model.downloadAriaLabel}
					disabled={downloadPending}
					onClick={() => downloadPreviewedObject(previewTarget)}
					type="button"
					variant="outline"
				>
					{downloadPending ? (
						<Spinner aria-hidden="true" data-icon="inline-start" />
					) : (
						<Download data-icon="inline-start" />
					)}
					{downloadPending ? "Preparing" : model.downloadLabel}
				</Button>
			</EmptyContent>
		</Empty>
	);
}

function downloadPreviewedObject(previewTarget: ObjectPreviewTarget | undefined): void {
	if (!previewTarget || !isActiveDialogSource(getRendererActiveTab(), previewTarget.source)) {
		return;
	}
	const { key } = previewTarget;
	void requestDownload(false, [{ id: `object:${key}`, type: "object", key, displayName: key }], previewTarget.source);
}
