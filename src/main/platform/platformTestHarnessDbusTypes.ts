import type { Mock } from "vitest";
import type { MockEmitter } from "./platformTestHarnessEmitter.js";

export type PortalCall = {
	args: unknown[];
	method: string;
};

export type PortalProxy = {
	getInterface: (name: string) => unknown;
};

export type FakeBus = MockEmitter & {
	disconnect: () => void;
	getProxyObject: (destination: string, path: string) => Promise<PortalProxy>;
};

export type DbusMock = {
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
