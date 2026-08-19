import { describe, expect, it } from "vitest";
import { isTextual } from "./s3PreviewTextClassification.js";

describe("preview text document classification", () => {
  it.each([
    ["application/x-yaml", "settings"],
    ["application/toml", "settings"],
    ["application/octet-stream", "README.md"],
    ["application/octet-stream", "content/post.mdx"],
    ["application/octet-stream", "profile.ini"],
    ["application/octet-stream", "configs/.env"],
    [undefined, ".gitignore"],
    ["application/octet-stream", "settings.cfg"],
    ["application/octet-stream", "application.properties"],
    ["application/octet-stream", "scripts/bootstrap.sh"],
    ["application/octet-stream", "queries/list.sql"],
    [undefined, "Makefile"],
    [undefined, "containers/Dockerfile"],
    [undefined, "LICENSE"],
  ])("treats %s content at %s as textual", (contentType, key) => {
    expect(isTextual(contentType, key)).toBe(true);
  });
});
