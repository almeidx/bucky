import { Check } from "lucide-react";
import { type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";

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
  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Bucket Region</DialogTitle>
        <DialogDescription>
          {bucket} is configured for {currentRegion ?? "the current region"}, but the provider
          reports {correctRegion}. Use and remember that region for this bucket?
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          aria-label="Use detected bucket region"
          onClick={() => void confirmRegionAdoption()}
          type="button"
          variant="outline"
        >
          <Check data-icon="inline-start" />
          Use {correctRegion}
        </Button>
      </DialogFooter>
    </div>
  );
}
