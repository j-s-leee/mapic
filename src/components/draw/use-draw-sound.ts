"use client";

import { useCallback, useRef, useState } from "react";

const MUTED_KEY = "mapic:draw-muted";

function readMuted() {
  try {
    return localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * 뽑기 효과음과 진동. 오디오 파일 없이 Web Audio 로 짧은 음을 만든다.
 * 브라우저 정책상 사용자의 클릭 안에서 unlock() 을 먼저 불러야 소리가 난다.
 */
export function useDrawSound() {
  const ctxRef = useRef<AudioContext | null>(null);
  const [muted, setMutedState] = useState(readMuted);

  const setMuted = useCallback((value: boolean) => {
    setMutedState(value);
    try {
      localStorage.setItem(MUTED_KEY, value ? "1" : "0");
    } catch {
      // 저장하지 못해도 이번 세션에는 적용된다.
    }
  }, []);

  const unlock = useCallback(() => {
    if (typeof AudioContext === "undefined") return;
    ctxRef.current ??= new AudioContext();
    void ctxRef.current.resume();
  }, []);

  const tone = useCallback(
    (freq: number, seconds: number, type: OscillatorType, gain: number, delay = 0) => {
      const ctx = ctxRef.current;
      if (!ctx || muted) return;
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(gain, start);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      osc.connect(amp).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + seconds);
    },
    [muted],
  );

  const tick = useCallback(() => {
    tone(1500, 0.035, "square", 0.025);
    navigator.vibrate?.(4);
  }, [tone]);

  const land = useCallback(() => {
    tone(660, 0.18, "triangle", 0.12);
    tone(990, 0.45, "triangle", 0.12, 0.12);
    navigator.vibrate?.([20, 40, 60]);
  }, [tone]);

  return { muted, setMuted, unlock, tick, land };
}
