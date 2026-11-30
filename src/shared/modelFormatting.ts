export function formatBytes(bytes?: number): string {
	if (bytes === undefined) {
		return "-";
	}
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	const units = ["KiB", "MiB", "GiB", "TiB"];
	let value = bytes / 1024;
	let unit = units[0]!;
	for (const next of units.slice(1)) {
		if (value < 1024) {
			break;
		}
		value /= 1024;
		unit = next;
	}
	return `${value.toFixed(value >= 10 ? 1 : 2)} ${unit}`;
}

const COUNT_FORMATTER = new Intl.NumberFormat("en-US");

export function formatCount(count: number): string {
	return COUNT_FORMATTER.format(count);
}
