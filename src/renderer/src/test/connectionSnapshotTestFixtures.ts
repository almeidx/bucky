import type {
	BrowseTabState,
	ConnectionId,
	ConnectionMetadata,
	RendererSnapshot,
	TabId,
} from "../../../shared/types.js";

export function makeTab(connectionId: ConnectionId): BrowseTabState {
	return {
		id: "tab-1" as TabId,
		connectionId,
		bucket: "demo-bucket",
		prefix: "",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
	};
}

export function makeConnection(): ConnectionMetadata {
	return {
		id: "connection-1" as ConnectionId,
		displayName: "AWS",
		provider: "aws-s3",
		endpoint: "https://s3.amazonaws.com",
		region: "us-east-1",
		addressing: "virtual",
		maskedAccessKeyId: "AKIA...TEST",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: false,
		pinnedBuckets: ["demo-bucket"],
		bucketRegions: {},
		status: "verified",
		secretStorage: "keyring",
		createdAt: "2026-06-06T00:00:00.000Z",
		updatedAt: "2026-06-06T00:00:00.000Z",
	};
}

export function makeConnectionSnapshot(connection: ConnectionMetadata, activeTab: BrowseTabState): RendererSnapshot {
	return {
		config: {
			schemaVersion: 1,
			rowSoftCeiling: 250_000,
			alwaysAskDownloadDirectory: false,
			verboseLogging: false,
			connections: [connection],
		},
		state: {
			schemaVersion: 1,
			activeTabId: activeTab.id,
			tabs: [activeTab],
			layout: {
				inspectorOpen: true,
				transferDrawerOpen: false,
				diagnosticsOpen: false,
			},
			recentReports: [],
		},
		capabilities: {
			keyringAvailable: true,
			importAwsReadable: true,
			importRcloneReadable: false,
			desktopIntegration: "electron-shell",
			warnings: [],
		},
		diagnostics: [],
		transfers: [],
	};
}
