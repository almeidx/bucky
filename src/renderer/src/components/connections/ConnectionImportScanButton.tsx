import { Archive } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
import { Spinner } from "../ui/spinner.js";
import type { ConnectionImportScanButtonModel } from "./connectionImportSectionModel.js";

interface ConnectionImportScanButtonProps {
  importAvailable: boolean;
  scanButton: ConnectionImportScanButtonModel;
  onLoadImports(): Promise<void>;
}

export function ConnectionImportScanButton({
  importAvailable,
  scanButton,
  onLoadImports,
}: ConnectionImportScanButtonProps): ReactElement {
  return (
    <AppButton
      aria-label={scanButton.ariaLabel}
      className="connection-import-scan"
      disabled={scanButton.disabled}
      onClick={importAvailable ? () => void onLoadImports() : undefined}
      type="button"
      variant="secondary"
    >
      <ScanButtonIcon scanButton={scanButton} />
      {scanButton.label}
    </AppButton>
  );
}

function ScanButtonIcon({
  scanButton,
}: {
  scanButton: ConnectionImportScanButtonModel;
}): ReactElement {
  return scanButton.icon === "loader" ? (
    <Spinner data-icon="inline-start" />
  ) : (
    <Archive aria-hidden="true" data-icon="inline-start" />
  );
}
