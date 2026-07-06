export interface NavigationEventLike {
  preventDefault(): void;
}

export interface WindowOpenDetailsLike {
  url: string;
}

export interface WebContentsSecurityLike {
  on(event: "will-navigate", listener: (event: NavigationEventLike, url: string) => void): void;
  setWindowOpenHandler(
    handler: (details: WindowOpenDetailsLike) => { action: "allow" | "deny" },
  ): void;
}

export interface ExternalShellLike {
  openExternal(url: string): Promise<void>;
}

export function installWindowSecurity(input: {
  webContents: WebContentsSecurityLike;
  shell: ExternalShellLike;
  appUrl: string;
}): void {
  input.webContents.on("will-navigate", (event, url) => {
    if (isAllowedAppNavigation(url, input.appUrl)) {
      return;
    }
    event.preventDefault();
    openSafeExternal(input.shell, url);
  });

  input.webContents.setWindowOpenHandler(({ url }) => {
    openSafeExternal(input.shell, url);
    return { action: "deny" };
  });
}

function isAllowedAppNavigation(url: string, appUrl: string): boolean {
  try {
    const target = new URL(url);
    const app = new URL(appUrl);
    if (app.protocol === "http:" || app.protocol === "https:") {
      return target.origin === app.origin;
    }
    return target.href === app.href;
  } catch {
    return false;
  }
}

function openSafeExternal(shell: ExternalShellLike, url: string): void {
  const safeUrl = safeExternalUrl(url);
  if (!safeUrl) {
    return;
  }
  void shell.openExternal(safeUrl).catch(() => undefined);
}

function safeExternalUrl(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username ||
      parsed.password
    ) {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}
