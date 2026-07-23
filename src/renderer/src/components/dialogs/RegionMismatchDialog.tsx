import { Check } from "lucide-react";
import { type ReactElement } from "react";
import { Button } from "#components/ui/button";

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
    <div className="dialog-stack">
      <h2>Bucket Region</h2>
      <p>
        {bucket} is configured for {currentRegion ?? "the current region"}, but the provider reports{" "}
        {correctRegion}. Use and remember that region for this bucket?
      </p>
      <Button
        aria-label="Use detected bucket region"
        onClick={() => void confirmRegionAdoption()}
        type="button"
        variant="outline"
      >
        <Check data-icon="inline-start" />
        Use {correctRegion}
      </Button>
    </div>
  );
}
