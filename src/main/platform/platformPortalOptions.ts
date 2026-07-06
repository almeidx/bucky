import * as dbus from "dbus-next";
import { randomUUID } from "node:crypto";

export type PortalOptions = Record<string, dbus.Variant>;

export function portalChooserOptions(input: {
  directory?: boolean;
  currentFolder?: string;
  currentName?: string;
}): PortalOptions {
  const options = portalRequestOptions();
  options.modal = new dbus.Variant("b", true);
  if (input.directory) {
    options.directory = new dbus.Variant("b", true);
  }
  if (input.currentFolder) {
    options.current_folder = new dbus.Variant("ay", Buffer.from(`${input.currentFolder}\0`));
  }
  if (input.currentName) {
    options.current_name = new dbus.Variant("s", input.currentName);
  }
  return options;
}

export function portalRequestOptions(): PortalOptions {
  return {
    handle_token: new dbus.Variant("s", portalHandleToken()),
  };
}

export function portalOptionsVariantText(options: PortalOptions): string {
  const entries = Object.entries(options).map(
    ([key, variant]) => `'${key}': ${portalVariantText(variant)}`,
  );
  return `{${entries.join(", ")}}`;
}

function portalVariantText(variant: dbus.Variant): string {
  if (variant.signature === "s") {
    return `<${gvariantString(variant.value)}>`;
  }
  if (variant.signature === "b") {
    return `<${variant.value ? "true" : "false"}>`;
  }
  throw new Error(`Unsupported portal option variant: ${variant.signature}`);
}

function gvariantString(value: unknown): string {
  const text = typeof value === "string" ? value : String(value);
  return `'${text.replace(/\\/gu, "\\\\").replace(/'/gu, "\\'")}'`;
}

function portalHandleToken(): string {
  return `bucky_${randomUUID().replaceAll("-", "_")}`;
}
