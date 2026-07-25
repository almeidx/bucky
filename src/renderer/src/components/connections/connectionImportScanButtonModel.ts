export interface ConnectionImportScanButtonModel {
  ariaLabel: string;
  disabled: boolean;
  label: string;
  loading: boolean;
}

export function buildConnectionImportScanButtonModel(
  importAvailable: boolean,
  importLoading: boolean,
): ConnectionImportScanButtonModel {
  if (!importAvailable) {
    return {
      ariaLabel: "Import connections",
      disabled: true,
      label: "Import unavailable",
      loading: false,
    };
  }
  return {
    ariaLabel: importLoading ? "Scanning connections" : "Import connections",
    disabled: importLoading,
    label: importLoading ? "Scanning" : "Import connections",
    loading: importLoading,
  };
}
