import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // These packages load native (.node) bindings or WASM at runtime via
  // dynamic requires rather than static ESM imports. Turbopack can't place
  // that kind of asset into a bundled chunk, so they need to stay external
  // and be resolved normally from node_modules at runtime instead.
  serverExternalPackages: ["@napi-rs/canvas", "tesseract.js", "pdfjs-dist"],
  experimental: {
    // Larger requests are cut off without an error (10 MB by default), and a
    // backup with its PDFs is larger.
    proxyClientMaxBodySize: "500mb",
  },
};

export default nextConfig;
