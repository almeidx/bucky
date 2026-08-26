import { Braces, Edit3, Ellipsis, Folder, Link, Tags, Trash2 } from "lucide-react";
import { useRef, type ReactElement } from "react";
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
import { rememberObjectOperationReturnFocus } from "../../dialogs/dialogReturnFocus.js";

interface InspectorDetailsSecondaryActionsProps extends Pick<
  InspectorActions,
  "onCopyBucket" | "onDelete" | "onMetadata" | "onPresign" | "onRename" | "onTags"
> {}

export function InspectorDetailsSecondaryActions({
  onCopyBucket,
  onDelete,
  onMetadata,
  onPresign,
  onRename,
  onTags,
}: InspectorDetailsSecondaryActionsProps): ReactElement {
  const moreActionsRef = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            ref={moreActionsRef}
            aria-label="More object actions"
            size="sm"
            type="button"
            variant="outline"
          />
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
          <DropdownMenuItem
            onClick={() => {
              rememberObjectOperationReturnFocus(moreActionsRef.current);
              onRename();
            }}
          >
            <Edit3 />
            Move selection
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Share and copy</DropdownMenuLabel>
          <DropdownMenuItem onClick={onPresign}>
            <Link />
            Create presigned URL
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onCopyBucket}>
            <Folder />
            Copy bucket name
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
