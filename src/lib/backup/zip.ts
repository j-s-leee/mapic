/**
 * 압축하지 않는(stored) ZIP 파일 쓰기·읽기.
 * 백업 안의 사진은 이미 WebP 로 압축되어 있어 다시 압축할 이득이 없다.
 * 사진 파일은 복사하지 않고 Blob 조각으로 이어 붙이므로 메모리를 적게 쓴다.
 * 4GB 를 넘는 ZIP64 는 지원하지 않는다.
 */

export interface ZipEntry {
  /** 폴더 구분은 "/" */
  name: string;
  data: Blob;
}

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const END_SIG = 0x06054b50;
const UTF8_FLAG = 1 << 11;
const MAX_SIZE = 0xffffffff;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++)
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** MS-DOS 날짜·시각 (ZIP 형식) */
function dosDateTime(date: Date) {
  const time =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    (date.getSeconds() >> 1);
  const day =
    ((Math.max(date.getFullYear(), 1980) - 1980) << 9) |
    ((date.getMonth() + 1) << 5) |
    date.getDate();
  return { time, day };
}

async function bytesOf(blob: Blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

export async function createZip(
  entries: ZipEntry[],
  now = new Date(),
): Promise<Blob> {
  const encoder = new TextEncoder();
  const { time, day } = dosDateTime(now);
  const parts: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = new Uint8Array(encoder.encode(entry.name));
    const size = entry.data.size;
    if (size > MAX_SIZE || offset > MAX_SIZE)
      throw new Error("백업 파일이 너무 커요 (4GB 초과)");
    const crc = crc32(await bytesOf(entry.data));

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, LOCAL_SIG, true);
    local.setUint16(4, 20, true); // 필요한 버전 2.0
    local.setUint16(6, UTF8_FLAG, true);
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(local.buffer, name, entry.data);

    const cd = new DataView(new ArrayBuffer(46 + name.length));
    cd.setUint32(0, CENTRAL_SIG, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, UTF8_FLAG, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, time, true);
    cd.setUint16(14, day, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, size, true);
    cd.setUint32(24, size, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    new Uint8Array(cd.buffer).set(name, 46);
    central.push(new Uint8Array(cd.buffer));

    offset += 30 + name.length + size;
  }

  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, END_SIG, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], {
    type: "application/zip",
  });
}

/** createZip 이 만든 (압축하지 않은) ZIP 을 읽는다. 파일 내용은 Blob 조각으로 돌려준다. */
export async function readZip(zip: Blob): Promise<ZipEntry[]> {
  const tailSize = Math.min(zip.size, 22 + 0xffff);
  const tail = new DataView(await zip.slice(zip.size - tailSize).arrayBuffer());
  let endAt = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--)
    if (tail.getUint32(i, true) === END_SIG) {
      endAt = i;
      break;
    }
  if (endAt < 0) throw new Error("ZIP 파일이 아니에요");
  const count = tail.getUint16(endAt + 10, true);
  const cdSize = tail.getUint32(endAt + 12, true);
  const cdOffset = tail.getUint32(endAt + 16, true);

  const cd = new DataView(
    await zip.slice(cdOffset, cdOffset + cdSize).arrayBuffer(),
  );
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (cd.getUint32(at, true) !== CENTRAL_SIG)
      throw new Error("ZIP 목록이 손상됐어요");
    const method = cd.getUint16(at + 10, true);
    const size = cd.getUint32(at + 20, true);
    const nameLength = cd.getUint16(at + 28, true);
    const extraLength = cd.getUint16(at + 30, true);
    const commentLength = cd.getUint16(at + 32, true);
    const localOffset = cd.getUint32(at + 42, true);
    const name = decoder.decode(
      new Uint8Array(cd.buffer, cd.byteOffset + at + 46, nameLength),
    );
    if (method !== 0)
      throw new Error(
        "압축된 ZIP 은 읽을 수 없어요. mapic 에서 만든 백업 파일을 골라 주세요",
      );

    const local = new DataView(
      await zip.slice(localOffset, localOffset + 30).arrayBuffer(),
    );
    const dataStart =
      localOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
    entries.push({ name, data: zip.slice(dataStart, dataStart + size) });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}
