import type { NextConfig } from "next";

const config: NextConfig = {
  // The repo root has its own files; keep Next scoped to this folder.
  turbopack: { root: import.meta.dirname },
};

export default config;
