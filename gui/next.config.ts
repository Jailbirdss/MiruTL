import type { NextConfig } from "next";
import { version } from "./src-tauri/tauri.conf.json";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_MIRUTL_VERSION: version },
  output: process.env.TAURI_ENV_PLATFORM ? "export" : undefined,
};

export default nextConfig;
