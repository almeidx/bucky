import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { maskAccessKey } from "../../shared/modelPathHelpers.js";
import type { ImportCandidate, SecretPayload } from "../../shared/types.js";
import { inferProviderTemplateId } from "../providerInference.js";

export interface ImportDiscovery {
	awsReadable: boolean;
	rcloneReadable: boolean;
	candidates: ImportCandidate[];
}

interface ImportMaterial {
	candidate: ImportCandidate;
	secret?: SecretPayload;
}

interface ParsedSection {
	name: string;
	values: Record<string, string>;
}

const AWS_CONFIG = [".aws", "config"];
const AWS_CREDENTIALS = [".aws", "credentials"];
const RCLONE_CONFIG = [".config", "rclone", "rclone.conf"];

export async function discoverImportCandidates(): Promise<ImportDiscovery> {
	const home = homeRoot();
	if (!home) {
		return { awsReadable: false, rcloneReadable: false, candidates: [] };
	}
	const [awsConfig, awsCredentials, rclone] = await Promise.all([
		readSourceFile(home, AWS_CONFIG),
		readSourceFile(home, AWS_CREDENTIALS),
		readSourceFile(home, RCLONE_CONFIG),
	]);
	return {
		awsReadable: awsConfig !== undefined || awsCredentials !== undefined,
		rcloneReadable: rclone !== undefined,
		candidates: [
			...awsCandidates(parseIni(awsConfig), parseIni(awsCredentials)),
			...rcloneCandidates(parseIni(rclone)),
		],
	};
}

export async function loadImportMaterial(candidateId: string): Promise<ImportMaterial | undefined> {
	return loadImportMaterialFromDiscovery(await discoverImportCandidates(), candidateId);
}

/** The source files are read again: a candidate whose profile has since disappeared loads without a secret. */
export async function loadImportMaterialFromDiscovery(
	discovery: ImportDiscovery,
	candidateId: string,
): Promise<ImportMaterial | undefined> {
	const candidate = discovery.candidates.find((item) => item.id === candidateId);
	if (!candidate) {
		return undefined;
	}
	const home = homeRoot();
	if (!home) {
		return { candidate };
	}
	const secret = candidate.source === "aws" ? await awsSecret(home, candidate) : await rcloneSecret(home, candidate);
	return secret ? { candidate, secret } : { candidate };
}

function awsCandidates(configSections: ParsedSection[], credentialSections: ParsedSection[]): ImportCandidate[] {
	const names = new Set([...configSections, ...credentialSections].map((section) => section.name));
	return [...names].map((name) => {
		const config = configSections.find((section) => section.name === name)?.values ?? {};
		const credentials = credentialSections.find((section) => section.name === name)?.values ?? {};
		const accessKeyId = credentials.aws_access_key_id ?? config.aws_access_key_id;
		const hasSecret = Boolean(credentials.aws_secret_access_key ?? config.aws_secret_access_key);
		const endpoint = config.endpoint_url;
		const addressingStyle = config.s3_addressing_style;
		return {
			id: `aws:${name}`,
			source: "aws",
			profileName: name,
			displayName: `AWS ${name}`,
			provider: inferProviderTemplateId({ endpoint }) ?? (endpoint ? "custom" : "aws-s3"),
			endpoint,
			region: config.region ?? credentials.region,
			addressing: addressingStyle
				? addressingStyle === "path" || addressingStyle === "path_style"
					? "path"
					: "virtual"
				: undefined,
			maskedAccessKeyId: accessKeyId ? maskAccessKey(accessKeyId) : undefined,
			hasSecret,
			requiresHttpWarning: requiresHttpCredentialWarning(endpoint, hasSecret),
		};
	});
}

async function awsSecret(home: string, candidate: ImportCandidate): Promise<SecretPayload | undefined> {
	const [configText, credentialsText] = await Promise.all([
		readSourceFile(home, AWS_CONFIG),
		readSourceFile(home, AWS_CREDENTIALS),
	]);
	const valuesOf = (text: string | undefined): Record<string, string> =>
		parseIni(text).find((section) => `aws:${section.name}` === candidate.id)?.values ?? {};
	const config = valuesOf(configText);
	const credentials = valuesOf(credentialsText);
	if (Object.keys(config).length === 0 && Object.keys(credentials).length === 0) {
		return undefined;
	}
	return {
		accessKeyId: credentials.aws_access_key_id ?? config.aws_access_key_id ?? "",
		secretAccessKey: credentials.aws_secret_access_key ?? config.aws_secret_access_key ?? "",
		sessionToken: credentials.aws_session_token ?? config.aws_session_token,
	};
}

function rcloneCandidates(sections: ParsedSection[]): ImportCandidate[] {
	return sections
		.filter((section) => section.values.type === "s3")
		.map(({ name, values }) => ({
			id: `rclone:${name}`,
			source: "rclone",
			profileName: name,
			displayName: `${values.provider ? `${values.provider} ` : ""}${name}`.trim(),
			provider: inferProviderTemplateId({ provider: values.provider, endpoint: values.endpoint }),
			endpoint: values.endpoint,
			region: values.region,
			addressing: values.force_path_style === "true" ? "path" : undefined,
			maskedAccessKeyId: values.access_key_id ? maskAccessKey(values.access_key_id) : undefined,
			hasSecret: Boolean(values.secret_access_key),
			requiresHttpWarning: requiresHttpCredentialWarning(values.endpoint, Boolean(values.secret_access_key)),
		}));
}

async function rcloneSecret(home: string, candidate: ImportCandidate): Promise<SecretPayload | undefined> {
	const sections = parseIni(await readSourceFile(home, RCLONE_CONFIG));
	const values = sections.find((section) => `rclone:${section.name}` === candidate.id)?.values;
	return (
		values && {
			accessKeyId: values.access_key_id ?? "",
			secretAccessKey: values.secret_access_key ?? "",
			sessionToken: values.session_token,
		}
	);
}

/** Credentials sent to a plain-HTTP endpoint travel unencrypted, so saving such a connection needs explicit consent. */
export function requiresHttpCredentialWarning(endpoint: string | undefined, hasSecret: boolean): boolean {
	return Boolean(endpoint?.trim().toLowerCase().startsWith("http://") && hasSecret);
}

/** Reads the INI dialect AWS and rclone share; an unreadable (undefined) source has no sections. */
export function parseIni(input = ""): ParsedSection[] {
	const sections: ParsedSection[] = [];
	let current: ParsedSection | undefined;
	for (const rawLine of input.split(/\r?\n/u)) {
		const line = rawLine.trim();
		if (!line || line.startsWith("#") || line.startsWith(";")) {
			continue;
		}
		const sectionMatch = /^\[(.+)\]$/u.exec(line);
		if (sectionMatch) {
			const rawName = sectionMatch[1]!.trim();
			// AWS config files prefix every profile but the default one: `[profile name]`.
			const name = (rawName.startsWith("profile ") ? rawName.slice("profile ".length) : rawName).trim();
			current = name ? { name, values: {} } : undefined;
			if (current) {
				sections.push(current);
			}
			continue;
		}
		const delimiter = line.indexOf("=");
		if (delimiter === -1 || !current) {
			continue;
		}
		current.values[line.slice(0, delimiter).trim()] = line.slice(delimiter + 1).trim();
	}
	return sections;
}

async function readSourceFile(home: string, segments: string[]): Promise<string | undefined> {
	try {
		return await readFile(join(home, ...segments), "utf8");
	} catch {
		return undefined;
	}
}

function homeRoot(): string | undefined {
	const home = homedir();
	return home && isAbsolute(home) ? home : undefined;
}
