import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type NoRustVerifierModule = {
  verifyNoRust(root?: string): Promise<string[]>;
};

describe("No Rust verifier script", () => {
  it("passes clean source trees and ignores generated dependency output", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-no-rust-clean-"));
    try {
      await mkdir(join(root, "src", "main"), { recursive: true });
      await mkdir(join(root, "node_modules", "native"), { recursive: true });
      await mkdir(join(root, "dist"), { recursive: true });
      await mkdir(join(root, "release"), { recursive: true });
      await writeFile(join(root, "src", "main", "index.ts"), "export {};\n");
      await writeFile(join(root, "node_modules", "native", "binding.rs"), "ignored\n");
      await writeFile(join(root, "dist", "view.slint"), "ignored\n");
      await writeFile(join(root, "release", "Cargo.toml"), "ignored\n");

      const verifier = await loadVerifier();

      await expect(verifier.verifyNoRust(root)).resolves.toEqual([]);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects Rust, Slint, and Cargo artifacts in the source tree", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-no-rust-bad-"));
    try {
      await mkdir(join(root, "src", "native"), { recursive: true });
      await mkdir(join(root, "ui"), { recursive: true });
      await writeFile(join(root, "src", "native", "adapter.rs"), "forbidden\n");
      await writeFile(join(root, "ui", "shell.slint"), "forbidden\n");
      await writeFile(join(root, "Cargo.lock"), "forbidden\n");
      await writeFile(join(root, "Cargo.toml"), "forbidden\n");

      const verifier = await loadVerifier();

      await expect(verifier.verifyNoRust(root)).rejects.toThrow(
        [
          "Rust/Slint artifacts are not allowed:",
          "Cargo.lock",
          "Cargo.toml",
          "src/native/adapter.rs",
          "ui/shell.slint",
        ].join("\n"),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});

async function loadVerifier(): Promise<NoRustVerifierModule> {
  return (await import(
    new URL("../../scripts/verify-no-rust.mjs", import.meta.url).href
  )) as NoRustVerifierModule;
}
