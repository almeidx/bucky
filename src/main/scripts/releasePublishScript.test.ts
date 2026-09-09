import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { devNull, tmpdir } from "node:os";
import { basename, join } from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";

type RunCommand = (command: string, args: string[], options: { cwd: string }) => Promise<string>;

type ReleasePublishScript = {
  publishRelease(options: {
    root: string;
    tag: string;
    commit: string;
    prerelease: boolean;
    run: RunCommand;
  }): Promise<"published" | "already-published">;
};

type MockRelease = {
  id: number;
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
};

const execFileAsync = promisify(execFile);
const temporaryRoots: string[] = [];
const tag = "v1.2.3-beta.1";
const appImageName = "Bucky-1.2.3-beta.1.AppImage";

function isGitMutation(args: string[]): boolean {
  return args[0] === "push" || (args[0] === "tag" && !args.includes("--list"));
}

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function git(root: string, args: string[]): Promise<string> {
  const result = await execFileAsync("git", args, {
    cwd: root,
    env: {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: devNull,
    },
  });
  return result.stdout.trim();
}

async function createFixture(releaseTag = tag) {
  const temporaryRoot = await mkdtemp(join(tmpdir(), "bucky-release-publish-"));
  temporaryRoots.push(temporaryRoot);
  const root = join(temporaryRoot, "checkout");
  const origin = join(temporaryRoot, "origin.git");
  await git(temporaryRoot, ["init", "--bare", origin]);
  await git(temporaryRoot, ["init", "--initial-branch=main", root]);
  await git(root, ["config", "user.name", "Release tests"]);
  await git(root, ["config", "user.email", "release-tests@example.invalid"]);
  await git(root, ["remote", "add", "origin", origin]);
  await writeFile(join(root, "README.md"), "Initial commit\n");
  await git(root, ["add", "README.md"]);
  await git(root, ["commit", "-m", "Initial commit"]);
  const previousCommit = await git(root, ["rev-parse", "HEAD"]);
  await writeFile(join(root, "README.md"), "Release commit\n");
  await git(root, ["commit", "-am", "Release commit"]);
  const commit = await git(root, ["rev-parse", "HEAD"]);
  await mkdir(join(root, "release"));
  await writeFile(join(root, "release", appImageName), "AppImage bytes\n");
  await writeFile(join(root, "release", "SHA256SUMS"), "checksums\n");
  await writeFile(join(root, "release_notes.txt"), "Release notes\n");

  const calls: { command: string; args: string[] }[] = [];
  const state = {
    pages: [[]] as MockRelease[][],
    uploaded: new Map<string, string>(),
    failUploadOnce: false,
    failApi: false,
    failRemoteLookup: false,
    afterReleaseLookup: undefined as (() => Promise<void>) | undefined,
    afterUpload: undefined as (() => Promise<void>) | undefined,
  };
  const run: RunCommand = async (command, args, options) => {
    calls.push({ command, args: [...args] });
    assert.equal(options.cwd, root);
    if (command === "git") {
      if (state.failRemoteLookup && args[0] === "ls-remote") {
        throw new Error("Remote lookup failed");
      }
      return git(root, args);
    }
    assert.equal(command, "gh");
    if (args[0] === "api") {
      assert(args.includes("--paginate"));
      assert(args.includes("--slurp"));
      assert(args.includes("repos/{owner}/{repo}/releases?per_page=100"));
      if (state.failApi) throw new Error("GitHub authentication failed");
      await state.afterReleaseLookup?.();
      return JSON.stringify(state.pages);
    }
    assert.equal(args[0], "release");
    assert.equal(args[2], releaseTag);
    let release = state.pages.flat().find((candidate) => candidate.tag_name === releaseTag);
    switch (args[1]) {
      case "create": {
        assert.equal(release, undefined);
        assert(args.includes("--draft"));
        assert(args.includes("--verify-tag"));
        release = {
          id: 1,
          tag_name: releaseTag,
          draft: true,
          prerelease: releaseTag.includes("-"),
        };
        state.pages[0]!.push(release);
        return "https://example.invalid/release";
      }
      case "upload": {
        assert.equal(release?.draft, true);
        assert(args.includes("--clobber"));
        const paths = args.slice(3).filter((arg) => !arg.startsWith("--"));
        for (const path of paths) {
          state.uploaded.set(basename(path), await readFile(path, "utf8"));
          if (state.failUploadOnce) {
            state.failUploadOnce = false;
            throw new Error("Upload interrupted");
          }
        }
        await state.afterUpload?.();
        return "";
      }
      case "edit": {
        assert.equal(release?.draft, true);
        assert(!args.includes("--draft=true"));
        if (args.includes("--draft=false")) {
          assert(args.includes("--verify-tag"));
          assert(args.includes("--tag"));
          assert.deepEqual([...state.uploaded.keys()].sort(), [appImageName, "SHA256SUMS"].sort());
          release!.draft = false;
        }
        return "";
      }
      default:
        throw new Error(`Unexpected release command: ${args.join(" ")}`);
    }
  };
  const script = await loadScript();
  return {
    root,
    origin,
    commit,
    previousCommit,
    calls,
    state,
    publish: () =>
      script.publishRelease({
        root,
        tag: releaseTag,
        commit,
        prerelease: releaseTag.includes("-"),
        run,
      }),
    createTag: async (target = commit, annotated = true) => {
      await git(
        root,
        annotated
          ? ["tag", "-a", releaseTag, target, "-m", "Original annotation"]
          : ["tag", releaseTag, target],
      );
    },
    pushTag: () => git(root, ["push", "origin", `refs/tags/${releaseTag}:refs/tags/${releaseTag}`]),
    mutations: () =>
      calls.filter(
        ({ command, args }) =>
          (command === "gh" && args[0] === "release") || (command === "git" && isGitMutation(args)),
      ),
  };
}

describe("release publication script", () => {
  it("creates an absent annotated tag, uploads to a draft, then publishes", async () => {
    const fixture = await createFixture();

    await expect(fixture.publish()).resolves.toBe("published");

    expect(await git(fixture.origin, ["rev-parse", `refs/tags/${tag}^{commit}`])).toBe(
      fixture.commit,
    );
    expect(await git(fixture.origin, ["cat-file", "-t", `refs/tags/${tag}`])).toBe("tag");
    const releaseCalls = fixture.calls
      .filter(({ command }) => command === "gh")
      .filter(({ args }) => args[0] === "release");
    expect(releaseCalls.map(({ args }) => args[1])).toEqual(["create", "upload", "edit"]);
    expect(releaseCalls[0]!.args).toEqual(
      expect.arrayContaining([
        "--title",
        `Bucky ${tag}`,
        "--notes-file",
        join(fixture.root, "release_notes.txt"),
        "--prerelease=true",
      ]),
    );
    expect(fixture.state.pages[0]![0]!.draft).toBe(false);
  });

  it.each([true, false])("preserves a matching existing tag (annotated: %s)", async (annotated) => {
    const fixture = await createFixture();
    await fixture.createTag(fixture.commit, annotated);
    await fixture.pushTag();
    const originalTag = await git(fixture.origin, ["rev-parse", `refs/tags/${tag}`]);

    await expect(fixture.publish()).resolves.toBe("published");

    expect(await git(fixture.origin, ["rev-parse", `refs/tags/${tag}`])).toBe(originalTag);
    expect(
      fixture.calls
        .filter(({ command }) => command === "git")
        .some(({ args }) => isGitMutation(args)),
    ).toBe(false);
  });

  it("publishes a stable version with prerelease disabled", async () => {
    const fixture = await createFixture("v1.2.3");

    await expect(fixture.publish()).resolves.toBe("published");

    const createCall = fixture.calls.find(
      ({ command, args }) => command === "gh" && args[1] === "create",
    );
    expect(createCall?.args).toContain("--prerelease=false");
    expect(fixture.state.pages[0]![0]).toMatchObject({
      tag_name: "v1.2.3",
      draft: false,
      prerelease: false,
    });
  });

  it("resumes from a matching remote tag that is absent locally", async () => {
    const fixture = await createFixture();
    await fixture.createTag();
    await fixture.pushTag();
    const originalTag = await git(fixture.origin, ["rev-parse", `refs/tags/${tag}`]);
    await git(fixture.root, ["tag", "-d", tag]);

    await expect(fixture.publish()).resolves.toBe("published");

    expect(await git(fixture.origin, ["rev-parse", `refs/tags/${tag}`])).toBe(originalTag);
    expect(fixture.calls.some(({ command, args }) => command === "git" && args[0] === "push")).toBe(
      false,
    );
  });

  it("pushes a matching local tag after an earlier push failure without replacing it", async () => {
    const fixture = await createFixture();
    await fixture.createTag();
    const originalTag = await git(fixture.root, ["rev-parse", `refs/tags/${tag}`]);

    await expect(fixture.publish()).resolves.toBe("published");

    expect(await git(fixture.origin, ["rev-parse", `refs/tags/${tag}`])).toBe(originalTag);
    expect(
      fixture.calls.some(
        ({ command, args }) => command === "git" && args[0] === "tag" && isGitMutation(args),
      ),
    ).toBe(false);
  });

  it.each(["local", "remote"])(
    "refuses a mismatched %s tag without modifying it",
    async (location) => {
      const fixture = await createFixture();
      await fixture.createTag(fixture.previousCommit);
      if (location === "remote") {
        await fixture.pushTag();
        await git(fixture.root, ["tag", "-d", tag]);
        await fixture.createTag();
      }
      const tagRoot = location === "remote" ? fixture.origin : fixture.root;
      const originalTag = await git(tagRoot, ["rev-parse", `refs/tags/${tag}`]);

      await expect(fixture.publish()).rejects.toThrow(/tag|commit/iu);

      expect(fixture.mutations()).toEqual([]);
      expect(await git(tagRoot, ["rev-parse", `refs/tags/${tag}`])).toBe(originalTag);
    },
  );

  it("keeps an interrupted upload in draft and replaces partial assets on retry", async () => {
    const fixture = await createFixture();
    fixture.state.failUploadOnce = true;

    await expect(fixture.publish()).rejects.toThrow("Upload interrupted");
    expect(fixture.state.pages[0]![0]!.draft).toBe(true);
    expect(fixture.state.uploaded.size).toBe(1);
    expect(fixture.calls.some(({ args }) => args.includes("--draft=false"))).toBe(false);
    const originalTag = await git(fixture.origin, ["rev-parse", `refs/tags/${tag}`]);
    await writeFile(join(fixture.root, "release", appImageName), "Replacement AppImage bytes\n");
    await writeFile(join(fixture.root, "release", "SHA256SUMS"), "Replacement checksums\n");

    await expect(fixture.publish()).resolves.toBe("published");

    expect(fixture.state.uploaded.get(appImageName)).toBe("Replacement AppImage bytes\n");
    expect(fixture.state.uploaded.get("SHA256SUMS")).toBe("Replacement checksums\n");
    expect(
      fixture.calls.filter(({ command, args }) => command === "gh" && args[1] === "create"),
    ).toHaveLength(1);
    expect(fixture.state.pages[0]![0]!.draft).toBe(false);
    expect(await git(fixture.origin, ["rev-parse", `refs/tags/${tag}`])).toBe(originalTag);
  });

  it("finds an existing draft on a later release page and updates its metadata", async () => {
    const fixture = await createFixture();
    await fixture.createTag();
    await fixture.pushTag();
    fixture.state.pages = [
      [{ id: 1, tag_name: "v0.1.0", draft: false, prerelease: false }],
      [{ id: 2, tag_name: tag, draft: true, prerelease: false }],
    ];

    await expect(fixture.publish()).resolves.toBe("published");

    const releaseCalls = fixture.calls.filter(
      ({ command, args }) => command === "gh" && args[0] === "release",
    );
    expect(releaseCalls.map(({ args }) => args[1])).toEqual(["edit", "upload", "edit"]);
    expect(releaseCalls[0]!.args).toEqual(
      expect.arrayContaining([
        "--title",
        `Bucky ${tag}`,
        "--notes-file",
        join(fixture.root, "release_notes.txt"),
        "--prerelease=true",
      ]),
    );
    expect(fixture.state.pages[1]![0]!.draft).toBe(false);
  });

  it.each([
    { change: "deleted", existingDraft: false },
    { change: "moved", existingDraft: false },
    { change: "deleted", existingDraft: true },
    { change: "moved", existingDraft: true },
  ])(
    "rejects a tag $change before release mutation (existing draft: $existingDraft)",
    async ({ change, existingDraft }) => {
      const fixture = await createFixture();
      await fixture.createTag();
      await fixture.pushTag();
      fixture.state.pages = [
        existingDraft ? [{ id: 1, tag_name: tag, draft: true, prerelease: true }] : [],
      ];
      const originalReleases = structuredClone(fixture.state.pages);
      fixture.state.afterReleaseLookup = async () => {
        await git(
          fixture.origin,
          change === "deleted"
            ? ["update-ref", "-d", `refs/tags/${tag}`]
            : ["update-ref", `refs/tags/${tag}`, fixture.previousCommit],
        );
      };

      await expect(fixture.publish()).rejects.toThrow(/tag|commit/iu);

      expect(fixture.mutations()).toEqual([]);
      expect(fixture.state.pages).toEqual(originalReleases);
      expect(fixture.state.uploaded.size).toBe(0);
    },
  );

  it.each(["deleted", "moved"])(
    "keeps the draft unpublished when its remote tag is %s during upload",
    async (change) => {
      const fixture = await createFixture();
      fixture.state.afterUpload = async () => {
        await git(
          fixture.origin,
          change === "deleted"
            ? ["update-ref", "-d", `refs/tags/${tag}`]
            : ["update-ref", `refs/tags/${tag}`, fixture.previousCommit],
        );
      };

      await expect(fixture.publish()).rejects.toThrow(/tag|commit/iu);

      expect(fixture.state.pages[0]![0]!.draft).toBe(true);
      expect(fixture.calls.some(({ args }) => args.includes("--draft=false"))).toBe(false);
    },
  );

  it("refuses ambiguous duplicate drafts before changing the tag or release", async () => {
    const fixture = await createFixture();
    fixture.state.pages = [
      [
        { id: 1, tag_name: tag, draft: true, prerelease: true },
        { id: 2, tag_name: tag, draft: true, prerelease: true },
      ],
    ];

    await expect(fixture.publish()).rejects.toThrow(/multiple|duplicate|ambiguous/iu);

    expect(fixture.mutations()).toEqual([]);
  });

  it("recognizes a published release without requiring local assets or modifying it", async () => {
    const fixture = await createFixture();
    await fixture.createTag();
    await fixture.pushTag();
    fixture.state.pages = [[{ id: 1, tag_name: tag, draft: false, prerelease: true }]];
    await rm(join(fixture.root, "release"), { recursive: true });
    await rm(join(fixture.root, "release_notes.txt"));

    await expect(fixture.publish()).resolves.toBe("already-published");

    expect(fixture.mutations()).toEqual([]);
  });

  it("refuses a published release whose remote tag is missing", async () => {
    const fixture = await createFixture();
    await fixture.createTag();
    fixture.state.pages = [[{ id: 1, tag_name: tag, draft: false, prerelease: true }]];

    await expect(fixture.publish()).rejects.toThrow(/tag/iu);

    expect(fixture.mutations()).toEqual([]);
  });

  it.each(["failApi", "failRemoteLookup"] as const)(
    "fails closed when %s occurs",
    async (failure) => {
      const fixture = await createFixture();
      fixture.state[failure] = true;

      await expect(fixture.publish()).rejects.toThrow(/failed/iu);

      expect(fixture.mutations()).toEqual([]);
    },
  );

  it.each([appImageName, "SHA256SUMS", "release_notes.txt"])(
    "requires nonempty %s before creating tags or drafts",
    async (file) => {
      const fixture = await createFixture();
      const path =
        file === "release_notes.txt"
          ? join(fixture.root, file)
          : join(fixture.root, "release", file);
      await writeFile(path, "");

      await expect(fixture.publish()).rejects.toThrow(/empty|regular file/iu);

      expect(fixture.mutations()).toEqual([]);
    },
  );

  it("refuses a checkout that no longer points at the intended release commit", async () => {
    const fixture = await createFixture();
    await fixture.createTag();
    await fixture.pushTag();
    await git(fixture.root, ["checkout", "--detach", fixture.previousCommit]);

    await expect(fixture.publish()).rejects.toThrow(/HEAD|checkout|commit/iu);

    expect(fixture.mutations()).toEqual([]);
  });
});

async function loadScript(): Promise<ReleasePublishScript> {
  return (await import(
    new URL("../../../scripts/publish-release.mjs", import.meta.url).href
  )) as ReleasePublishScript;
}
