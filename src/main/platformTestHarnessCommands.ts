import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function portalIntrospectionScript(): string {
  return [
    "#!/bin/sh",
    "printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
    "exit 0",
    "",
  ].join("\n");
}

export function portalOpenUriScript(): string {
  return [
    "#!/bin/sh",
    'if [ "$1" = "introspect" ]; then',
    "  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
    "  exit 0",
    "fi",
    "method=''",
    "previous=''",
    'for argument in "$@"; do',
    '  if [ "$previous" = "--method" ]; then method="$argument"; fi',
    '  previous="$argument"',
    "done",
    "bytes=$(/usr/bin/wc -c <&3 | /usr/bin/tr -d '[:space:]')",
    'printf \'%s bytes=%s args=%s\\n\' "$method" "$bytes" "$*" >> "$BUCKY_PLATFORM_LOG"',
    "printf '%s\\n' \"('/org/freedesktop/portal/desktop/request/test/1',)\"",
    "exit 0",
    "",
  ].join("\n");
}

export function failingPortalOpenUriScript(): string {
  return [
    "#!/bin/sh",
    'if [ "$1" = "introspect" ]; then',
    "  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
    "  exit 0",
    "fi",
    "exit 1",
    "",
  ].join("\n");
}

export function disappearingPortalOpenUriScript(): string {
  return [
    "#!/bin/sh",
    'if [ "$1" = "introspect" ]; then',
    "  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
    '  rm "$0"',
    "  exit 0",
    "fi",
    "exit 1",
    "",
  ].join("\n");
}

export async function withCommands(
  commands: string[],
  callback: () => Promise<void>,
): Promise<void> {
  await withCommandScripts(
    Object.fromEntries(commands.map((command) => [command, "#!/bin/sh\nexit 0\n"])),
    async () => callback(),
  );
}

export async function withCommandScripts(
  commands: Record<string, string>,
  callback: (root: string) => Promise<void>,
): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "bucky-platform-"));
  process.env.PATH = root;
  try {
    for (const [command, script] of Object.entries(commands)) {
      const executable = join(root, command);
      await writeFile(executable, script);
      await chmod(executable, 0o755);
    }
    await callback(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
