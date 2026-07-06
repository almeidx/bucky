export interface ParsedSection {
  name: string;
  values: Record<string, string>;
}

export function parseIni(input: string): ParsedSection[] {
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
      const name = (
        rawName.startsWith("profile ") ? rawName.slice("profile ".length) : rawName
      ).trim();
      if (!name) {
        current = undefined;
        continue;
      }
      current = { name, values: {} };
      sections.push(current);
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
