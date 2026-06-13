import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type NoRustVerifierModule = {
  inspectPackageMetadata(packageMetadata: unknown, failures: string[]): void;
  inspectWorkflowSource(path: string, content: string, failures: string[]): void;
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
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          devDependencies: {
            oxfmt: "^0.53.0",
            oxlint: "^1.68.0",
          },
          scripts: {
            check: "pnpm run verify:no-rust && pnpm run lint",
          },
        }),
      );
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

  it("rejects direct Rust, Slint, and Tauri package metadata", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        dependencies: {
          "@slint-ui/slint": "^1.0.0",
          "@tauri-apps/api": "^2.0.0",
        },
        devDependencies: {
          "@napi-rs/cli": "^3.0.0",
          "neon-cli": "^0.10.0",
          "wasm-pack": "^0.13.0",
        },
        optionalDependencies: {
          tauri: "^0.0.0",
        },
        scripts: {
          build: "cargo build --release",
          clippy: "clippy-driver src/main.rs",
          ui: "slint-compiler ui/app.slint",
          desktop: "tauri build",
          addon: "napi build",
          wasm: "wasm-pack build",
        },
      },
      failures,
    );

    expect(failures).toEqual([
      "dependencies.@slint-ui/slint is blocked: Slint runtime/tooling dependency",
      "dependencies.@tauri-apps/api is blocked: Tauri/Rust desktop dependency",
      "devDependencies.@napi-rs/cli is blocked: Rust native-addon build tooling",
      "devDependencies.neon-cli is blocked: Rust native-addon build tooling",
      "devDependencies.wasm-pack is blocked: Rust/Wasm build tooling",
      "optionalDependencies.tauri is blocked: Tauri/Rust desktop dependency",
      "scripts.build uses cargo: Rust/Slint build tooling is blocked",
      "scripts.clippy uses clippy-driver: Rust/Slint build tooling is blocked",
      "scripts.ui uses slint-compiler: Rust/Slint build tooling is blocked",
      "scripts.desktop uses tauri: Rust/Slint build tooling is blocked",
      "scripts.addon uses napi: Rust/Slint build tooling is blocked",
      "scripts.wasm uses wasm-pack: Rust/Slint build tooling is blocked",
    ]);
  });

  it("ignores malformed package metadata and non-string script entries", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata(null, failures);
    verifier.inspectPackageMetadata(
      {
        dependencies: ["@tauri-apps/api"],
        scripts: {
          build: ["cargo build"],
          check: "pnpm run verify:no-rust",
        },
      },
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("rejects Rust, Slint, and Clippy tooling in CI workflows", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-no-rust-workflow-"));
    try {
      await mkdir(join(root, ".github", "workflows"), { recursive: true });
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          scripts: {
            check: "pnpm run verify:no-rust",
          },
        }),
      );
      await writeFile(
        join(root, ".github", "workflows", "ci.yml"),
        [
          "name: CI",
          "jobs:",
          "  linux:",
          "    steps:",
          "      - run: pnpm run check",
          "      - run: cargo clippy --all-targets",
          "      - run: clippy-driver src/main.rs",
        ].join("\n"),
      );
      const verifier = await loadVerifier();

      await expect(verifier.verifyNoRust(root)).rejects.toThrow(
        [
          ".github/workflows/ci.yml:6 uses cargo: Rust/Slint build tooling is blocked",
          ".github/workflows/ci.yml:7 uses clippy-driver: Rust/Slint build tooling is blocked",
        ].join("\n"),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("recursively scans nested workflow files", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-no-rust-nested-workflow-"));
    try {
      await mkdir(join(root, ".github", "workflows", "nested"), { recursive: true });
      await writeFile(join(root, "package.json"), JSON.stringify({ scripts: {} }));
      await writeFile(
        join(root, ".github", "workflows", "nested", "desktop.yaml"),
        ["name: nested", "jobs:", "  linux:", "    steps:", "      - run: rustup target list"].join(
          "\n",
        ),
      );
      await writeFile(
        join(root, ".github", "workflows", "nested", "notes.txt"),
        "cargo build is ignored outside workflow yaml\n",
      );
      const verifier = await loadVerifier();

      await expect(verifier.verifyNoRust(root)).rejects.toThrow(
        ".github/workflows/nested/desktop.yaml:5 uses rustup: Rust/Slint build tooling is blocked",
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("ignores workflow comments when scanning for Rust tooling", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      ["# cargo clippy is part of the rejected Rust path", "run: pnpm run check"].join("\n"),
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("fails closed when the workflow path is malformed", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-no-rust-malformed-workflow-"));
    try {
      await mkdir(join(root, ".github"), { recursive: true });
      await writeFile(join(root, "package.json"), JSON.stringify({ scripts: {} }));
      await writeFile(join(root, ".github", "workflows"), "not a directory\n");
      const verifier = await loadVerifier();

      await expect(verifier.verifyNoRust(root)).rejects.toMatchObject({ code: "ENOTDIR" });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("rejects Rust, Slint, Cargo, and toolchain artifacts in the source tree", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-no-rust-bad-"));
    try {
      await mkdir(join(root, ".cargo"), { recursive: true });
      await mkdir(join(root, "src", "native"), { recursive: true });
      await mkdir(join(root, "ui"), { recursive: true });
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          dependencies: {},
        }),
      );
      await writeFile(join(root, "src", "native", "adapter.rs"), "forbidden\n");
      await writeFile(join(root, "ui", "shell.slint"), "forbidden\n");
      await writeFile(join(root, ".cargo", "config.toml"), "forbidden\n");
      await writeFile(join(root, "Cargo.lock"), "forbidden\n");
      await writeFile(join(root, "Cargo.toml"), "forbidden\n");
      await writeFile(join(root, "clippy.toml"), "forbidden\n");
      await writeFile(join(root, "rust-toolchain.toml"), "forbidden\n");
      await writeFile(join(root, "rustfmt.toml"), "forbidden\n");

      const verifier = await loadVerifier();

      await expect(verifier.verifyNoRust(root)).rejects.toThrow(
        [
          "Rust/Slint artifacts are not allowed:",
          ".cargo/config.toml",
          "Cargo.lock",
          "Cargo.toml",
          "clippy.toml",
          "rust-toolchain.toml",
          "rustfmt.toml",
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
