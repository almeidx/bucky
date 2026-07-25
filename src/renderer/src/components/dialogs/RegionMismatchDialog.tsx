import { Check } from "lucide-react";
import { type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";

export function RegionMismatchDialog({
  bucket,
  correctRegion,
  currentRegion,
  confirmRegionAdoption,
}: {
  bucket: string;
  correctRegion: string;
  currentRegion?: string;
  confirmRegionAdoption(): void | Promise<void>;
}): ReactElement {
  const { pending, run } = usePendingDialogAction(confirmRegionAdoption);

  return (
    <div aria-busy={pending} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Bucket Region</DialogTitle>
        <DialogDescription>
          {bucket} is configured for {currentRegion ?? "the current region"}, but the provider
          reports {correctRegion}. Use and remember that region for this bucket?
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          aria-label={pending ? "Applying detected bucket region" : "Use detected bucket region"}
          disabled={pending}
          onClick={() => void run()}
          type="button"
        >
          {pending ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
          {pending ? "Applying" : `Use ${correctRegion}`}
        </Button>
      </DialogFooter>
    </div>
  );
}
