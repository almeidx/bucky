import * as dbus from "dbus-next";
import { fileURLToPath } from "node:url";

const PORTAL_REQUEST_INTERFACE = "org.freedesktop.portal.Request";
const DEFAULT_PORTAL_RESPONSE_TIMEOUT_MS = 120_000;

export type PortalSelectionResult =
  | { status: "selected"; path: string }
  | { status: "canceled" }
  | { status: "unavailable" };

export async function withPortalBus<T>(fn: (bus: dbus.MessageBus) => Promise<T>): Promise<T> {
  const bus = dbus.sessionBus();
  try {
    return await fn(bus);
  } finally {
    bus.disconnect();
  }
}

export async function waitForPortalResponse(
  bus: dbus.MessageBus,
  destination: string,
  handle: unknown,
): Promise<{ response: number; results: Record<string, dbus.Variant> }> {
  const handlePath = portalHandlePath(handle);
  const object = await bus.getProxyObject(destination, handlePath);
  const request = object.getInterface(PORTAL_REQUEST_INTERFACE);
  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      clearTimeout(timeout);
      request.off("Response", onResponse);
      bus.off("error", onError);
    };
    const onResponse = (response: number, results: Record<string, dbus.Variant>): void => {
      cleanup();
      resolve({ response, results });
    };
    const onError = (error: unknown): void => {
      cleanup();
      reject(error instanceof Error ? error : new Error("Portal request failed."));
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Portal request timed out."));
    }, portalResponseTimeoutMs());
    request.once("Response", onResponse);
    bus.once("error", onError);
  });
}

export function portalSelectionFromResponse(response: {
  response: number;
  results: Record<string, dbus.Variant>;
}): PortalSelectionResult {
  if (response.response !== 0) {
    return { status: "canceled" };
  }
  const uris = response.results.uris?.value;
  if (!Array.isArray(uris)) {
    return { status: "unavailable" };
  }
  const uri = uris[0];
  if (typeof uri !== "string") {
    return { status: "unavailable" };
  }
  return { status: "selected", path: fileURLToPath(uri) };
}

function portalResponseTimeoutMs(): number {
  const value = Number(process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_PORTAL_RESPONSE_TIMEOUT_MS;
}

function portalHandlePath(handle: unknown): string {
  const path = Array.isArray(handle) ? handle[0] : handle;
  if (typeof path !== "string") {
    throw new Error("Portal did not return a request handle.");
  }
  return path;
}
