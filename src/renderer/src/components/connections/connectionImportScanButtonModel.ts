export interface ConnectionImportScanButtonModel {
  ariaLabel: string;
  disabled: boolean;
  label: string;
  loading: boolean;
}

export function buildConnectionImportScanButtonModel(
  importAvailable: boolean,
  importLoading: boolean,
  hasScanned: boolean,
  scanFailed: boolean,
  importPending: boolean,
): ConnectionImportScanButtonModel {
  if (!importAvailable) {
    return {
      ariaLabel: "Import connections",
      disabled: true,
      label: "Import unavailable",
      loading: false,
    };
  }
  if (importLoading) {
    return {
      ariaLabel: "Scanning profiles",
      disabled: true,
      label: "Scanning",
      loading: true,
    };
  }
  const label = scanFailed ? "Retry scan" : hasScanned ? "Scan again" : "Find profiles";
  return {
    ariaLabel: label,
    disabled: importPending,
    label,
    loading: false,
  };
}
