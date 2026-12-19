/**
 * UUID v4.
 * `crypto.randomUUID` 는 보안 컨텍스트(HTTPS·localhost)에서만 제공된다.
 * 같은 네트워크의 휴대폰에서 `http://192.168.x.x:3000` 으로 개발 서버에 접속하면
 * 없을 수 있으므로, 어디서나 쓰이는 `crypto.getRandomValues` 로 대신 만든다.
 */
export function uuid(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex
    .slice(6, 8)
    .join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}
