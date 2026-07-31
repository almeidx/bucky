import { describe, expect, it, vi } from "vitest";
import { installPermissionPolicy, type PermissionSessionLike } from "./windowPermissions.js";

type PermissionRequestHandler = Exclude<
  Parameters<PermissionSessionLike["setPermissionRequestHandler"]>[0],
  null
>;
type PermissionCheckHandler = Exclude<
  Parameters<PermissionSessionLike["setPermissionCheckHandler"]>[0],
  null
>;

describe("window permissions", () => {
  it("registers both permission policy handlers", () => {
    const session = makeSession();

    installPermissionPolicy(session.session);

    expect(session.setPermissionRequestHandler).toHaveBeenCalledOnce();
    expect(session.setPermissionCheckHandler).toHaveBeenCalledOnce();
  });

  it("allows clipboard write permission requests", () => {
    const session = makeSession();
    const callback = vi.fn<(granted: boolean) => void>();
    installPermissionPolicy(session.session);

    session.requestHandler?.(undefined, "clipboard-sanitized-write", callback);

    expect(callback).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("denies arbitrary permission requests", () => {
    const session = makeSession();
    const callback = vi.fn<(granted: boolean) => void>();
    installPermissionPolicy(session.session);

    session.requestHandler?.(undefined, "media", callback);

    expect(callback).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("allows clipboard writes and denies other synchronous permission checks", () => {
    const session = makeSession();
    installPermissionPolicy(session.session);

    expect(session.checkHandler?.(undefined, "clipboard-sanitized-write")).toBe(true);
    expect(session.checkHandler?.(undefined, "clipboard-read")).toBe(false);
    expect(session.checkHandler?.(undefined, "media")).toBe(false);
  });
});

function makeSession() {
  let requestHandler: PermissionRequestHandler | null = null;
  let checkHandler: PermissionCheckHandler | null = null;
  const setPermissionRequestHandler = vi.fn<(handler: PermissionRequestHandler | null) => void>(
    (handler) => {
      requestHandler = handler;
    },
  );
  const setPermissionCheckHandler = vi.fn<(handler: PermissionCheckHandler | null) => void>(
    (handler) => {
      checkHandler = handler;
    },
  );

  return {
    session: { setPermissionRequestHandler, setPermissionCheckHandler },
    setPermissionRequestHandler,
    setPermissionCheckHandler,
    get requestHandler() {
      return requestHandler;
    },
    get checkHandler() {
      return checkHandler;
    },
  };
}
