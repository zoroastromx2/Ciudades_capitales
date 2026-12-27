import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const rootPadre = path.resolve(process.cwd(), "..");
const usaBunRaiz = existsSync(path.join(rootPadre, "node_modules", ".bun"));

const nextConfig: NextConfig = {
  output: "standalone",
  trailingSlash: true,
  images: { unoptimized: true },
  basePath: basePath || undefined,
  ...(usaBunRaiz ? { turbopack: { root: rootPadre } } : {}),
};

export default nextConfig;
