import { RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "../ui/spinner.js";
import type { ConnectionImportScanButtonModel } from "./connectionImportSectionModel.js";

interface ConnectionImportScanButtonProps {
  scanButton: ConnectionImportScanButtonModel;
  onLoadImports(): Promise<void>;
}

export function ConnectionImportScanButton({
  scanButton,
  onLoadImports,
}: ConnectionImportScanButtonProps): ReactElement {
  return (
    <Button
      aria-label={scanButton.ariaLabel}
      className="w-fit"
      disabled={scanButton.disabled}
      id="connection-import-scan"
      onClick={() => void onLoadImports()}
      size="sm"
      type="button"
      variant="secondary"
    >
      <ScanButtonIcon scanButton={scanButton} />
      {scanButton.label}
    </Button>
  );
}

function ScanButtonIcon({
  scanButton,
}: {
  scanButton: ConnectionImportScanButtonModel;
}): ReactElement {
  return scanButton.loading ? (
    <Spinner aria-hidden="true" data-icon="inline-start" />
  ) : (
    <RefreshCw aria-hidden="true" data-icon="inline-start" />
  );
}
