import { describe, expect, it } from "vitest";
import {
  isImportCapabilityWarning,
  isSecretStorageCapabilityWarning,
  isSetupOnlyCapabilityWarning,
} from "./appHelpers.js";

describe("appHelpers capability warning exports", () => {
  it("identifies import setup warnings from supported source labels", () => {
    expect(isImportCapabilityWarning("AWS CLI import files are unreadable or absent.")).toBe(true);
    expect(isImportCapabilityWarning("rclone import source file unavailable.")).toBe(true);
    expect(isImportCapabilityWarning("Desktop integration fallback active.")).toBe(false);
  });

  it("identifies secret-storage setup warnings", () => {
    expect(isSecretStorageCapabilityWarning("Secure credential storage is unavailable.")).toBe(
      true,
    );
    expect(
      isSecretStorageCapabilityWarning("Using disclosed plaintext fallback for secrets."),
    ).toBe(true);
    expect(isSecretStorageCapabilityWarning("AWS CLI import files are unreadable.")).toBe(false);
  });

  it("groups setup-only capability warnings", () => {
    expect(isSetupOnlyCapabilityWarning("AWS CLI import files are unreadable or absent.")).toBe(
      true,
    );
    expect(isSetupOnlyCapabilityWarning("Secure credential storage is unavailable.")).toBe(true);
    expect(isSetupOnlyCapabilityWarning("Desktop integration fallback active.")).toBe(false);
  });
});
