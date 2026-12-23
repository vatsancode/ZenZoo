import { FlatCompat } from "@eslint/eslintrc";
import baseConfig from "@zenzoo/config/eslint.config.js";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  // next-env.d.ts is written by Next itself on every build, so it is not ours to lint.
  { ignores: ["next-env.d.ts"] },
  ...baseConfig,
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default config;
