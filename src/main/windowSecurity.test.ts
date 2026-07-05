/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { installWindowSecurity } from "./windowSecurity.js";
import { makeWebContents } from "./windowSecurityTestHarness.js";

describe("window security", () => {
  it("allows navigation within the dev-server origin", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "http://127.0.0.1:5173/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "http://127.0.0.1:5173/assets/app.js");

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("blocks production file navigation outside the packaged renderer", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "file:///home/user/.aws/credentials");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("denies unsafe navigations and popup windows", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "javascript:alert(document.cookie)");
    const popupDecision = webContents.openWindow("data:text/html,hello");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(popupDecision).toEqual({ action: "deny" });
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("denies malformed navigation and popup URLs", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "not a valid url");
    const popupDecision = webContents.openWindow("also not a valid url");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(popupDecision).toEqual({ action: "deny" });
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("denies external URLs with embedded userinfo", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "https://user:secret@example.invalid/docs");
    const popupDecision = webContents.openWindow("https://user@example.invalid/help");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(popupDecision).toEqual({ action: "deny" });
    expect(shell.openExternal).not.toHaveBeenCalled();
  });
});
