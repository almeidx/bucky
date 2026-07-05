import { readFile } from "node:fs/promises";

export function waitForReadyMarker(path, child, timeoutMs) {
  let output = "";
  child.stdout?.on("data", (chunk) => {
    output += String(chunk);
  });
  child.stderr?.on("data", (chunk) => {
    output += String(chunk);
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      settled = true;
      clearInterval(interval);
      clearTimeout(timeout);
      child.off("exit", onExit);
    };
    const onExit = (code, signal) => {
      if (settled) {
        return;
      }
      void readFile(path, "utf8")
        .then((content) => {
          if (!settled) {
            cleanup();
            resolve(content);
          }
        })
        .catch(() => {
          if (!settled) {
            cleanup();
            reject(
              new Error(
                `AppImage exited before renderer readiness (code ${String(code)}, signal ${String(
                  signal,
                )}).\n${output}`,
              ),
            );
          }
        });
    };
    const interval = setInterval(() => {
      void readFile(path, "utf8")
        .then((content) => {
          if (!settled) {
            cleanup();
            resolve(content);
          }
        })
        .catch((error) => {
          if (error?.code !== "ENOENT" && !settled) {
            cleanup();
            reject(error);
          }
        });
    }, 100);
    const timeout = setTimeout(() => {
      if (!settled) {
        cleanup();
        reject(new Error(`Timed out waiting for AppImage renderer readiness.\n${output}`));
      }
    }, timeoutMs);
    child.once("exit", onExit);
  });
}

export function waitForExit(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.off("exit", onExit);
      reject(new Error("Timed out waiting for AppImage process to exit."));
    }, timeoutMs);
    const onExit = () => {
      clearTimeout(timeout);
      resolve();
    };
    child.once("exit", onExit);
  });
}
