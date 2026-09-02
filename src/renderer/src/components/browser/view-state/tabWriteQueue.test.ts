import { describe, expect, it } from "vitest";
import { createTabWriteQueue } from "./tabWriteQueue.js";

describe("tab write queue", () => {
  it("starts each write only after the previous one settled", async () => {
    const queue = createTabWriteQueue();
    const first = Promise.withResolvers<string>();
    const order: string[] = [];

    const firstResult = queue.enqueue(async () => {
      order.push("first:start");
      const value = await first.promise;
      order.push("first:end");
      return value;
    });
    const secondResult = queue.enqueue(async () => {
      order.push("second:start");
      return "second";
    });
    await Promise.resolve();

    expect(order).toEqual(["first:start"]);
    first.resolve("first");
    await expect(firstResult).resolves.toBe("first");
    await expect(secondResult).resolves.toBe("second");
    expect(order).toEqual(["first:start", "first:end", "second:start"]);
  });

  it("keeps draining after a write rejects", async () => {
    const queue = createTabWriteQueue();

    const failed = queue.enqueue(async () => {
      throw new Error("write failed");
    });
    const next = queue.enqueue(async () => "next");

    await expect(failed).rejects.toThrow("write failed");
    await expect(next).resolves.toBe("next");
  });
});
