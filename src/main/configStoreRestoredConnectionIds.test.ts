import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { ConfigStore } from "./configStore.js";
import { makePaths } from "./configStoreTestHarness.js";

describe("ConfigStore restored connection id normalization", () => {
  it("repairs malformed restored connection ids", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
id = 123
displayName = "Numeric"

[[connections]]
id = " "
displayName = "Blank"

[[connections]]
id = " conn_spaced "
displayName = "Spaced"

[[connections]]
id = "conn_valid"
displayName = "Valid"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const [numeric, blank, spaced, valid] = loaded.connections;

      expect(loaded.connections).toHaveLength(4);
      expect(numeric?.displayName).toBe("Numeric");
      expect(blank?.displayName).toBe("Blank");
      expect(spaced?.displayName).toBe("Spaced");
      expect(valid?.displayName).toBe("Valid");
      expect(numeric?.id).toEqual(expect.any(String));
      expect(blank?.id).toEqual(expect.any(String));
      expect(numeric?.id).not.toBe("123");
      expect(blank?.id).not.toBe(" ");
      expect(spaced?.id).toBe("conn_spaced");
      expect(valid?.id).toBe("conn_valid");
      expect(new Set(loaded.connections.map((connection) => connection.id)).size).toBe(4);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("deduplicates restored connection ids while preserving the first connection", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
id = "conn_duplicate"
displayName = "Primary"
endpoint = "https://primary.example.test"

[[connections]]
id = " conn_duplicate "
displayName = "Secondary"
endpoint = "https://secondary.example.test"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();
      const [primary, secondary] = loaded.connections;

      expect(loaded.connections).toHaveLength(2);
      expect(primary).toEqual(
        expect.objectContaining({
          id: "conn_duplicate",
          displayName: "Primary",
          endpoint: "https://primary.example.test",
        }),
      );
      expect(secondary).toEqual(
        expect.objectContaining({
          displayName: "Secondary",
          endpoint: "https://secondary.example.test",
        }),
      );
      expect(secondary?.id).toEqual(expect.any(String));
      expect(secondary?.id).not.toBe("conn_duplicate");
      expect(new Set(loaded.connections.map((connection) => connection.id)).size).toBe(2);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries generated connection ids when deduplicating restored collisions", async () => {
    const duplicateUuid =
      "00000000-0000-4000-8000-000000000011" satisfies `${string}-${string}-${string}-${string}-${string}`;
    const generatedUuid =
      "00000000-0000-4000-8000-000000000012" satisfies `${string}-${string}-${string}-${string}-${string}`;
    const randomUUID = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(duplicateUuid)
      .mockReturnValueOnce(generatedUuid);
    const { root, paths } = await makePaths();
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1

[[connections]]
id = "${duplicateUuid}"
displayName = "Primary"
endpoint = "https://primary.example.test"

[[connections]]
id = "${duplicateUuid}"
displayName = "Secondary"
endpoint = "https://secondary.example.test"
`,
      );

      const store = new ConfigStore(paths);
      const loaded = await store.load();

      expect(loaded.connections.map((connection) => connection.id)).toEqual([
        duplicateUuid,
        generatedUuid,
      ]);
      expect(loaded.connections[1]).toEqual(
        expect.objectContaining({
          displayName: "Secondary",
          endpoint: "https://secondary.example.test",
        }),
      );
      expect(randomUUID).toHaveBeenCalledTimes(2);
    } finally {
      randomUUID.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });
});
