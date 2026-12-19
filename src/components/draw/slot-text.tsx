"use client";

import { Heading } from "@astryxdesign/core/Heading";
import type { CSSProperties } from "react";

const POOL =
  "가강경고광구군금남대동로마목무부북산서성수시안양영완울원의인장전정제주진창천청충태통평포하해화";
const REEL_LENGTH = 7;

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 슬롯 머신처럼 글자마다 릴이 굴러가다 왼쪽부터 차례로 멈춘다.
 * 릴 내용은 텍스트로부터 결정적으로 만들어 렌더가 순수하게 유지된다.
 */
export function SlotText({ text }: { text: string }) {
  const seed = hash(text);
  return (
    <Heading level={2} type="display-3">
      <span className="sr-only">{text}</span>
      {[...text].map((ch, i) => {
        if (ch === " ") return <span key={i}>&nbsp;</span>;
        const reel = Array.from(
          { length: REEL_LENGTH },
          (_, k) => POOL[(seed + i * 31 + k * 17) % POOL.length],
        );
        const style = {
          "--slot-steps": REEL_LENGTH,
          "--slot-delay": `${i * 110}ms`,
          "--slot-duration": `${650 + i * 60}ms`,
        } as CSSProperties;
        return (
          <span key={i} className="slot-char" aria-hidden>
            <span className="slot-reel" style={style}>
              {reel.map((c, k) => (
                <span key={k}>{c}</span>
              ))}
              <span>{ch}</span>
            </span>
          </span>
        );
      })}
    </Heading>
  );
}
