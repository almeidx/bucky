import { Check } from "lucide-react";
import { type ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";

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
      <AppButton
        aria-label="Use detected bucket region"
        onClick={() => void confirmRegionAdoption()}
      >
        <Check />
        Use {correctRegion}
      </AppButton>
    </div>
  );
}
