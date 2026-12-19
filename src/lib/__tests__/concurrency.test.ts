import { describe, expect, it } from "vitest";
import { mapLimit } from "../concurrency";

describe("mapLimit", () => {
  it("동시에 limit 개까지만 처리하고 순서대로 돌려준다", async () => {
    let running = 0;
    let peak = 0;
    const result = await mapLimit([5, 1, 4, 2, 3], 2, async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, n));
      running--;
      return n * 10;
    });
    expect(result).toEqual([50, 10, 40, 20, 30]);
    expect(peak).toBe(2);
  });

  it("빈 목록은 바로 끝난다", async () => {
    expect(await mapLimit([], 3, async () => 1)).toEqual([]);
  });
});
