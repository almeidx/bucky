import { vi } from "vitest";
import type { Mock } from "vitest";

type Listener = (...args: unknown[]) => void;

class MockEmitter {
	private readonly listeners = new Map<string, Set<Listener>>();

	once(event: string, listener: Listener): this {
		const wrapped = (...args: unknown[]) => {
			this.off(event, wrapped);
			listener(...args);
		};
		return this.on(event, wrapped);
	}

	on(event: string, listener: Listener): this {
		let listeners = this.listeners.get(event);
		if (!listeners) {
			listeners = new Set();
			this.listeners.set(event, listeners);
		}
		listeners.add(listener);
		return this;
	}

	off(event: string, listener: Listener): this {
		this.listeners.get(event)?.delete(listener);
		return this;
	}

	emit(event: string, ...args: unknown[]): void {
		for (const listener of this.listeners.get(event) ?? []) {
			listener(...args);
		}
	}
}

type PortalCall = {
	args: unknown[];
	method: string;
};

type PortalProxy = {
	getInterface: (name: string) => unknown;
};

type FakeBus = MockEmitter & {
	disconnect: () => void;
	getProxyObject: (destination: string, path: string) => Promise<PortalProxy>;
};

type DbusMock = {
	Variant: new (signature: string, value: unknown) => { signature: string; value: unknown };
	calls: PortalCall[];
	failNextCall: () => void;
	failNextRequest: () => void;
	failNextRequestWithError: () => void;
	overrideNextStringVariant: (signature: string, value: unknown) => void;
	queueResponse: (uris: unknown, response?: number) => void;
	reset: () => void;
	returnArrayHandleOnce: () => void;
	returnMalformedHandleOnce: () => void;
	sessionBus: Mock<() => FakeBus>;
	suppressNextResponseOnce: () => void;
};

const dbusMock: DbusMock = vi.hoisted(() => {
	class Variant {
		signature: string;
		value: unknown;

		constructor(signature: string, value: unknown) {
			if (signature === "s" && nextStringVariantOverride) {
				const override = nextStringVariantOverride;
				nextStringVariantOverride = undefined;
				this.signature = override.signature;
				this.value = override.value;
				return;
			}
			this.signature = signature;
			this.value = value;
		}
	}

	interface QueuedResponse {
		response: number;
		uris: unknown;
	}

	const calls: PortalCall[] = [];
	const responses: QueuedResponse[] = [];
	const requests = new Map<string, MockEmitter>();
	let failNext = false;
	let failNextRequest = false;
	let failNextRequestWithError = false;
	let suppressNextResponse = false;
	let returnArrayHandle = false;
	let returnMalformedHandle = false;
	let nextStringVariantOverride: { signature: string; value: unknown } | undefined;
	let handleIndex = 0;

	const nextHandle = (): string => {
		handleIndex += 1;
		return `/org/freedesktop/portal/desktop/request/test/${handleIndex}`;
	};

	const emitResponse = (request: MockEmitter): void => {
		const response = responses.shift() ?? { response: 0, uris: [] };
		setTimeout(() => {
			request.emit("Response", response.response, {
				uris: new Variant("as", response.uris),
			});
		}, 0);
	};

	const callPortal = async (method: string, args: unknown[], request: MockEmitter, bus: MockEmitter) => {
		if (failNext) {
			failNext = false;
			throw new Error("Portal unavailable");
		}
		if (returnMalformedHandle) {
			returnMalformedHandle = false;
			return 12;
		}
		const handle = nextHandle();
		requests.set(handle, request);
		calls.push({ method, args });
		if (failNextRequest) {
			failNextRequest = false;
			setTimeout(() => {
				bus.emit("error", "Portal request failed");
			}, 0);
		} else if (failNextRequestWithError) {
			failNextRequestWithError = false;
			setTimeout(() => {
				bus.emit("error", new Error("Portal request failed"));
			}, 0);
		} else if (suppressNextResponse) {
			suppressNextResponse = false;
		} else {
			emitResponse(request);
		}
		if (returnArrayHandle) {
			returnArrayHandle = false;
			return [handle];
		}
		return handle;
	};

	const sessionBus = vi.fn<() => FakeBus>(() => {
		const bus = new MockEmitter() as FakeBus;
		bus.disconnect = vi.fn<() => void>();
		bus.getProxyObject = vi.fn<(destination: string, path: string) => Promise<PortalProxy>>(
			async (_destination: string, path: string) => {
				if (path === "/org/freedesktop/portal/desktop") {
					return {
						getInterface(name: string) {
							if (name === "org.freedesktop.portal.FileChooser") {
								return {
									OpenFile: (...args: unknown[]) => callPortal("FileChooser.OpenFile", args, new MockEmitter(), bus),
									SaveFile: (...args: unknown[]) => callPortal("FileChooser.SaveFile", args, new MockEmitter(), bus),
								};
							}
							if (name === "org.freedesktop.portal.OpenURI") {
								return {
									OpenFile: (...args: unknown[]) => callPortal("OpenURI.OpenFile", args, new MockEmitter(), bus),
									OpenDirectory: (...args: unknown[]) =>
										callPortal("OpenURI.OpenDirectory", args, new MockEmitter(), bus),
								};
							}
							throw new Error(`Unexpected interface ${name}`);
						},
					};
				}
				const request = requests.get(path);
				if (!request) {
					throw new Error(`Unexpected request path ${path}`);
				}
				return {
					getInterface(name: string) {
						if (name !== "org.freedesktop.portal.Request") {
							throw new Error(`Unexpected request interface ${name}`);
						}
						return request;
					},
				};
			},
		);
		return bus;
	});

	return {
		Variant,
		calls,
		failNextCall() {
			failNext = true;
		},
		failNextRequest() {
			failNextRequest = true;
		},
		failNextRequestWithError() {
			failNextRequestWithError = true;
		},
		suppressNextResponseOnce() {
			suppressNextResponse = true;
		},
		returnArrayHandleOnce() {
			returnArrayHandle = true;
		},
		returnMalformedHandleOnce() {
			returnMalformedHandle = true;
		},
		overrideNextStringVariant(signature: string, value: unknown) {
			nextStringVariantOverride = { signature, value };
		},
		queueResponse(uris: unknown, response = 0) {
			responses.push({ response, uris });
		},
		reset() {
			calls.length = 0;
			responses.length = 0;
			failNext = false;
			failNextRequest = false;
			failNextRequestWithError = false;
			suppressNextResponse = false;
			returnArrayHandle = false;
			returnMalformedHandle = false;
			nextStringVariantOverride = undefined;
			handleIndex = 0;
			requests.clear();
			sessionBus.mockClear();
		},
		sessionBus,
	};
});

export { dbusMock };
