import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Topology } from "topojson-specification";
import { DEFAULT_COUNTRY } from "./countries";
import { buildCountryMap } from "./load";
import type { CountryMap } from "./types";

let cached: Promise<CountryMap> | null = null;

/** 서버(링크 공유 페이지·미리보기 이미지)에서 쓰는 지도. 정적 파일을 한 번만 읽는다. */
export function serverCountryMap() {
  cached ??= readFile(
    join(process.cwd(), "public", DEFAULT_COUNTRY.topoUrl),
    "utf8",
  ).then((text) =>
    buildCountryMap(DEFAULT_COUNTRY, JSON.parse(text) as Topology),
  );
  return cached;
}

export async function findRegion(id: string) {
  const map = await serverCountryMap();
  const region = map.regions.find((r) => r.id === id) ?? null;
  return { map, region };
}
