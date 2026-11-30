/* @vitest-environment happy-dom */
import { render } from "@testing-library/react";
import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, ConnectionMetadata } from "../../../../shared/types.js";
import { beginLoadAllRequest, setLoadAllPageRequest } from "../../app/request-guards/requestGuards.js";
import { setInspector } from "../../state/objectDetailsStore.js";
import { setObjectPage, type ObjectPageState } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { installMockApi } from "../../test/appTestRender.js";
import { SidebarProvider } from "../ui/sidebar.js";
import { Workspace } from "./Workspace.js";
import {
	connection as defaultConnection,
	details,
	makeWorkspaceSnapshot,
	page,
	tab as defaultTab,
} from "./workspaceFlowTestFixtures.js";

/** Renders the workspace against the real stores and returns the mock api its actions call. */
export function renderWorkspace({
	api: apiOverrides = {},
	connection = {},
	layout = { inspectorOpen: true, transferDrawerOpen: true },
	page: pageOverride = page,
	sidebarDefaultOpen = true,
	tab = defaultTab,
	viewportWidth = 1440,
}: {
	api?: Partial<BuckyApi>;
	connection?: Partial<ConnectionMetadata>;
	layout?: { inspectorOpen: boolean; transferDrawerOpen: boolean };
	page?: ObjectPageState;
	sidebarDefaultOpen?: boolean;
	tab?: BrowseTabState;
	viewportWidth?: number;
} = {}): BuckyApi {
	const snapshot = makeWorkspaceSnapshot({
		connection: { ...defaultConnection, ...connection },
		layout,
		tab,
	});
	setRendererSnapshot(snapshot);
	// The mock api edits the snapshot it is given, so it gets its own copy.
	const api = installMockApi(structuredClone(snapshot), apiOverrides);
	setObjectPage(pageOverride);
	setInspector(details);
	setLoadAllPageRequest(beginLoadAllRequest(2), "load-all", 2);
	installMatchMedia(viewportWidth);
	Object.defineProperty(window, "innerWidth", {
		configurable: true,
		value: viewportWidth,
	});
	const workspaceWidth = viewportWidth < 768 || !sidebarDefaultOpen ? viewportWidth : viewportWidth - 256;
	Object.defineProperty(globalThis, "ResizeObserver", {
		configurable: true,
		value: class ResizeObserver {
			readonly #callback: ResizeObserverCallback;

			constructor(callback: ResizeObserverCallback) {
				this.#callback = callback;
			}

			disconnect(): void {}
			observe(target: Element): void {
				this.#callback(
					[
						{
							borderBoxSize: [],
							contentBoxSize: [],
							contentRect: {
								bottom: 0,
								height: 0,
								left: 0,
								right: workspaceWidth,
								toJSON: () => ({}),
								top: 0,
								width: workspaceWidth,
								x: 0,
								y: 0,
							},
							devicePixelContentBoxSize: [],
							target,
						},
					],
					this,
				);
			}
			unobserve(): void {}
		},
	});
	Object.defineProperty(Element.prototype, "getAnimations", {
		configurable: true,
		value: () => [],
	});
	render(
		<SidebarProvider defaultOpen={sidebarDefaultOpen}>
			<Workspace />
		</SidebarProvider>,
	);
	return api;
}

function installMatchMedia(viewportWidth: number): void {
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: vi.fn<(query: string) => MediaQueryList>((query) => {
			const minWidth = Number.parseInt(query.match(/min-width:\s*(\d+)px/u)?.[1] ?? "0", 10);
			const maxWidth = Number.parseInt(
				query.match(/max-width:\s*(\d+)px/u)?.[1] ?? String(Number.MAX_SAFE_INTEGER),
				10,
			);
			return {
				addEventListener: vi.fn<MediaQueryList["addEventListener"]>(),
				addListener: vi.fn<MediaQueryList["addListener"]>(),
				dispatchEvent: vi.fn<MediaQueryList["dispatchEvent"]>(() => true),
				matches: viewportWidth >= minWidth && viewportWidth <= maxWidth,
				media: query,
				onchange: null,
				removeEventListener: vi.fn<MediaQueryList["removeEventListener"]>(),
				removeListener: vi.fn<MediaQueryList["removeListener"]>(),
			};
		}),
	});
}
