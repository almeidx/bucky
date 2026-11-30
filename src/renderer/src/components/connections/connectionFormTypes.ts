import type { ConnectionMetadata } from "../../../../shared/types.js";

export interface ConnectionFormValues {
	displayName: string;
	provider: ConnectionMetadata["provider"];
	endpoint: string;
	region: string;
	addressing: ConnectionMetadata["addressing"];
	accessKeyId: string;
	secretAccessKey: string;
	sessionToken: string;
	sessionExpiresAt: string;
	customCaBundlePath: string;
	skipTlsVerify: boolean;
	acceptedHttpWarning: boolean;
	acceptedTlsWarning: boolean;
	acceptPlaintextStorage: boolean;
	pinnedBuckets: string;
}
