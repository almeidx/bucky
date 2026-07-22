export interface ConnectionImportScanButtonModel {
  ariaLabel: string;
  disabled: boolean;
  icon: "archive" | "loader";
  label: string;
}

export function buildConnectionImportScanButtonModel(
  importAvailable: boolean,
  importLoading: boolean,
): ConnectionImportScanButtonModel {
  if (!importAvailable) {
    return {
      ariaLabel: "Import connections",
      disabled: true,
      icon: "archive",
      label: "Import unavailable",
    };
  }
  return {
    ariaLabel: importLoading ? "Scanning connections" : "Import connections",
    disabled: importLoading,
    icon: importLoading ? "loader" : "archive",
    label: importLoading ? "Scanning" : "Import connections",
  };
}
