import os from "node:os";
import type { NextConfig } from "next";

const DEV_TUNNEL_ORIGINS = [
  "*.ngrok-free.app",
  "*.ngrok-free.dev",
  "*.ngrok.io",
  "*.trycloudflare.com",
  "*.loca.lt",
];

function getLocalDevOrigins(): string[] {
  const origins = new Set<string>([
    "127.0.0.1",
    "100.127.255.253",
    ...DEV_TUNNEL_ORIGINS,
  ]);
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && entry.address) {
        origins.add(entry.address);
      }
    }
  }
  return Array.from(origins);
}

function getDevServerActionOrigins(): string[] {
  const port = process.env.PORT || "3000";
  const origins = new Set<string>([
    `localhost:${port}`,
    `127.0.0.1:${port}`,
    ...DEV_TUNNEL_ORIGINS,
  ]);
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && entry.address) {
        origins.add(entry.address);
        origins.add(`${entry.address}:${port}`);
      }
    }
  }
  return Array.from(origins);
}

const nextConfig: NextConfig = {
  allowedDevOrigins: getLocalDevOrigins(),
  ...(process.env.NODE_ENV !== "production"
    ? {
        experimental: {
          serverActions: {
            allowedOrigins: getDevServerActionOrigins(),
          },
        },
      }
    : {}),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
