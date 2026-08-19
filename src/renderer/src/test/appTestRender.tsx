import { act, cleanup, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { type BuckyApi } from "../../../preload/api.js";
import {
  type AppState,
  type BrowseTabState,
  type NativeMenuCommand,
  type RendererSnapshot,
} from "../../../shared/types.js";
import { loadThemeMode, themeModeStore } from "../state/themeModeStore.js";
import { makeConfigApiMocks } from "./appTestApiConfigMocks.js";
import { createAppTestApiContext } from "./appTestApiContext.js";
import { makeObjectApiMocks } from "./appTestApiObjectMocks.js";
import { makeOperationApiMocks } from "./appTestApiOperationMocks.js";
import { makeStateApiMocks } from "./appTestApiStateMocks.js";
import { makeSnapshot, makeState } from "./appTestFixtures.js";
import { resetRendererStores } from "./rendererStateResets.js";

/* oxlint-disable vitest/require-mock-type-parameters */

const nativeGetBoundingClientRect = Element.prototype.getBoundingClientRect;

export function installAppTestHooks(): void {
  beforeEach(async () => {
    resetRendererStores();
    await resetTanStackHotkeyManagers();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: makeLocalStorage(),
    });
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((media: string): MediaQueryList => ({
        addEventListener: vi.fn(),
        addListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
        matches: media === "(min-width: 1280px)",
        media,
        onchange: null,
        removeEventListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    });
    Object.defineProperty(globalThis, "ResizeObserver", {
      configurable: true,
      value: class ResizeObserver {
        disconnect(): void {}
        observe(): void {}
        unobserve(): void {}
      },
    });
    Object.defineProperty(Element.prototype, "getAnimations", {
      configurable: true,
      value: () => [],
    });
    Object.defineProperty(Element.prototype, "getBoundingClientRect", {
      configurable: true,
      value(this: Element): DOMRect {
        if (this.getAttribute("data-slot") === "resizable-panel-group") {
          return new DOMRect(0, 0, 1_184, 1_000);
        }
        if (this.getAttribute("data-slot") === "resizable-handle") {
          return new DOMRect(10_000, 0, 1, 1_000);
        }
        return nativeGetBoundingClientRect.call(this);
      },
    });
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: () => undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn() },
    });
  });

  afterEach(async () => {
    cleanup();
    toast.dismiss();
    resetRendererStores();
    Object.defineProperty(Element.prototype, "getBoundingClientRect", {
      configurable: true,
      value: nativeGetBoundingClientRect,
    });
    await resetTanStackHotkeyManagers();
  });
}

async function resetTanStackHotkeyManagers(): Promise<void> {
  const { HotkeyManager, KeyStateTracker, SequenceManager } =
    await import("@tanstack/react-hotkeys");
  HotkeyManager.resetInstance();
  KeyStateTracker.resetInstance();
  SequenceManager.resetInstance();
}

export async function renderWithMockApi(
  options: {
    config?: Partial<RendererSnapshot["config"]>;
    capabilities?: Partial<RendererSnapshot["capabilities"]>;
    appState?: AppState;
    state?: Partial<BrowseTabState>;
    diagnostics?: RendererSnapshot["diagnostics"];
    transfers?: RendererSnapshot["transfers"];
    api?: Partial<BuckyApi>;
    strictMode?: boolean;
  } = {},
): Promise<{ api: BuckyApi }> {
  const state = options.appState ?? makeState(options.state);
  const snapshot = makeSnapshot(state);
  snapshot.config = {
    ...snapshot.config,
    ...options.config,
  };
  snapshot.capabilities = {
    ...snapshot.capabilities,
    ...options.capabilities,
  };
  snapshot.diagnostics = options.diagnostics ?? snapshot.diagnostics;
  snapshot.transfers = options.transfers ?? snapshot.transfers;
  const api = {
    ...makeApi(snapshot),
    ...options.api,
  } as BuckyApi;
  Object.defineProperty(window, "bucky", {
    configurable: true,
    value: api,
  });
  const { default: App } = await import("../App.js");
  themeModeStore.setState(() => loadThemeMode());
  render(
    options.strictMode ? (
      <StrictMode>
        <App />
      </StrictMode>
    ) : (
      <App />
    ),
  );
  return { api };
}

export async function emitNativeMenuCommand(
  api: BuckyApi,
  command: NativeMenuCommand,
): Promise<void> {
  let listener: ((command: NativeMenuCommand) => void) | undefined;
  await waitFor(() => {
    listener = vi.mocked(api.onNativeMenuCommand).mock.calls.at(-1)?.[0];
    expect(listener).toBeDefined();
  });
  await act(async () => {
    listener?.(command);
    await Promise.resolve();
  });
}

export function makeApi(snapshot: RendererSnapshot): BuckyApi {
  const context = createAppTestApiContext(snapshot);
  return {
    ...makeConfigApiMocks(context),
    ...makeObjectApiMocks(),
    ...makeOperationApiMocks(),
    ...makeStateApiMocks(context),
  };
}

/* oxlint-disable vitest/require-mock-type-parameters */

export function makeLocalStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: vi.fn(() => values.clear()),
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    key: vi.fn((index: number) => Array.from(values.keys())[index] ?? null),
    removeItem: vi.fn((key: string) => values.delete(key)),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
  };
}
