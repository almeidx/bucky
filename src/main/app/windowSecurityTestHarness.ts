import type {
  NavigationEventLike,
  WebContentsSecurityLike,
  WindowOpenDetailsLike,
} from "./windowSecurity.js";

export function makeWebContents(): WebContentsSecurityLike & {
  navigate(event: NavigationEventLike, url: string): void;
  openWindow(url: string): { action: "allow" | "deny" };
} {
  let navigationListener: ((event: NavigationEventLike, url: string) => void) | undefined;
  let windowOpenHandler:
    | ((details: WindowOpenDetailsLike) => { action: "allow" | "deny" })
    | undefined;
  return {
    on(_event, listener): void {
      navigationListener = listener;
    },
    setWindowOpenHandler(handler): void {
      windowOpenHandler = handler;
    },
    navigate(event, url): void {
      navigationListener?.(event, url);
    },
    openWindow(url): { action: "allow" | "deny" } {
      return windowOpenHandler?.({ url }) ?? { action: "allow" };
    },
  };
}
