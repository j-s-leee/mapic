import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // `astryx theme build` 가 만든 파일
    "src/themes/*/*.d.ts",
    "src/themes/*/*.js",
    // theme add 는 이름 없는 default export 객체만 읽는다
    "src/themes/*/*.doc.mjs",
  ]),
]);

export default eslintConfig;
