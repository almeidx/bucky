import { Braces, Edit3, Ellipsis, Folder, KeyRound, Link, Tags, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#components/ui/dropdown-menu";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsSecondaryActionsProps extends Pick<
  InspectorActions,
  | "onCopyBucket"
  | "onCopyRawKey"
  | "onCopyS3Uri"
  | "onDelete"
  | "onMetadata"
  | "onPresign"
  | "onRename"
  | "onTags"
> {}

export function InspectorDetailsSecondaryActions({
  onCopyBucket,
  onCopyRawKey,
  onCopyS3Uri,
  onDelete,
  onMetadata,
  onPresign,
  onRename,
  onTags,
}: InspectorDetailsSecondaryActionsProps): ReactElement {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button aria-label="More object actions" size="sm" type="button" variant="outline" />
        }
      >
        <Ellipsis data-icon="inline-start" />
        More
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Edit object</DropdownMenuLabel>
          <DropdownMenuItem onClick={onTags}>
            <Tags />
            Edit tags
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onMetadata}>
            <Braces />
            Rewrite metadata
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onRename}>
            <Edit3 />
            Rename or move
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Share and copy</DropdownMenuLabel>
          <DropdownMenuItem onClick={onPresign}>
            <Link />
            Create presigned URL
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onCopyS3Uri}>
            <Link />
            Copy S3 URI
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onCopyBucket}>
            <Folder />
            Copy bucket name
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onCopyRawKey}>
            <KeyRound />
            Copy raw key
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onDelete} variant="destructive">
            <Trash2 />
            Delete object
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
