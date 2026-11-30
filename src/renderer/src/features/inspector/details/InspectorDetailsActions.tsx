import { Globe, KeyRound, Link } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { ItemActions } from "#components/ui/item";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { copyShownObjectKey, copyShownObjectPublicUrl, copyShownObjectS3Uri } from "../inspectorActions.js";
import { InspectorDetailsPrimaryActions } from "./InspectorDetailsPrimaryActions.js";
import { InspectorDetailsSecondaryActions } from "./InspectorDetailsSecondaryActions.js";

export function InspectorDetailsActions(): ReactElement {
	return (
		<ItemActions className="w-full min-w-0 flex-col items-stretch">
			<div className="flex min-w-0 gap-2">
				<InspectorDetailsPrimaryActions />
				<InspectorDetailsSecondaryActions />
			</div>
			<ButtonGroup aria-label="Copy object identity" className="w-full">
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-label="Copy key"
								className="flex-1"
								onClick={copyShownObjectKey}
								size="icon-sm"
								type="button"
								variant="outline"
							/>
						}
					>
						<KeyRound data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>Copy key</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-label="Copy public URL"
								className="flex-1"
								onClick={copyShownObjectPublicUrl}
								size="icon-sm"
								type="button"
								variant="outline"
							/>
						}
					>
						<Globe data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>Copy public URL</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-label="Copy S3 URI"
								className="flex-1"
								onClick={copyShownObjectS3Uri}
								size="icon-sm"
								type="button"
								variant="outline"
							/>
						}
					>
						<Link data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>Copy S3 URI</TooltipContent>
				</Tooltip>
			</ButtonGroup>
		</ItemActions>
	);
}
