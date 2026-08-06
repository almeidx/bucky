export function isImportCapabilityWarning(message: string): boolean {
  return (
    /import/iu.test(message) &&
    /(?:aws cli|rclone|source|file)/iu.test(message) &&
    /(?:unreadable|absent|unavailable)/iu.test(message)
  );
}

export function isSecretStorageCapabilityWarning(message: string): boolean {
  return /(?:secure credential storage|secret service|keyring|plaintext fallback)/iu.test(message);
}

export function isSetupOnlyCapabilityWarning(message: string): boolean {
  return isImportCapabilityWarning(message) || isSecretStorageCapabilityWarning(message);
}
