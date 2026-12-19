import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crc32, createZip, readZip } from "../zip";

const text = (s: string) => new Blob([s]);

describe("crc32", () => {
  it("표준 검사값", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("createZip / readZip", () => {
  const entries = [
    { name: "manifest.json", data: text('{"a":1}') },
    {
      name: "photos/한글/original.webp",
      data: new Blob([new Uint8Array([0, 1, 2, 255])]),
    },
    { name: "empty.txt", data: text("") },
  ];

  it("쓴 그대로 읽는다", async () => {
    const zip = await createZip(entries);
    const read = await readZip(zip);
    expect(read.map((e) => e.name)).toEqual(entries.map((e) => e.name));
    for (let i = 0; i < entries.length; i++)
      expect(new Uint8Array(await read[i].data.arrayBuffer())).toEqual(
        new Uint8Array(await entries[i].data.arrayBuffer()),
      );
  });

  const hasUnzip = spawnSync("unzip", ["-v"]).status === 0;
  // 개발 기기에서 실제 압축 프로그램으로 확인한다. unzip 이 없는 환경에서는 건너뛴다.
  it.skipIf(!hasUnzip)("일반 압축 프로그램이 읽을 수 있다", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mapic-zip-"));
    const file = join(dir, "backup.zip");
    writeFileSync(
      file,
      new Uint8Array(await (await createZip(entries)).arrayBuffer()),
    );
    const out = execFileSync("unzip", ["-t", file], { encoding: "utf8" });
    expect(out).toContain("No errors detected");
  });

  it("ZIP 이 아니면 알려준다", async () => {
    await expect(readZip(text("hello"))).rejects.toThrow("ZIP 파일이 아니에요");
  });
});
