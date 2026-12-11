import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const MKCERT_VERSION = "v1.4.4";

function getLanIpv4Addresses() {
  const ips = new Set();
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal && entry.address) {
        ips.add(entry.address);
      }
    }
  }
  return Array.from(ips);
}

function getMkcertBinaryName() {
  const platform = process.platform;
  const arch = process.arch === "x64" ? "amd64" : process.arch;
  if (platform === "win32") return `mkcert-${MKCERT_VERSION}-windows-${arch}.exe`;
  if (platform === "darwin") return `mkcert-${MKCERT_VERSION}-darwin-${arch}`;
  if (platform === "linux") return `mkcert-${MKCERT_VERSION}-linux-${arch}`;
  throw new Error(`Unsupported platform: ${platform}`);
}

async function ensureMkcertBinary() {
  const { getCacheDirectory } = require("next/dist/lib/helpers/get-cache-directory");
  const cacheDir = getCacheDirectory("mkcert");
  const binaryName = getMkcertBinaryName();
  const binaryPath = path.join(cacheDir, binaryName);

  if (fs.existsSync(binaryPath)) {
    return binaryPath;
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const downloadUrl = `https://github.com/FiloSottile/mkcert/releases/download/${MKCERT_VERSION}/${binaryName}`;
  console.log("  Downloading mkcert package...");
  const response = await fetch(downloadUrl);
  if (!response.ok) {
    throw new Error(`mkcert download failed (${response.status})`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(binaryPath, buffer);
  if (process.platform !== "win32") {
    fs.chmodSync(binaryPath, 0o755);
  }
  return binaryPath;
}

function certCoversHosts(certPath, keyPath, requiredHosts) {
  if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) return false;
  try {
    const cert = new crypto.X509Certificate(fs.readFileSync(certPath));
    const key = crypto.createPrivateKey(fs.readFileSync(keyPath));
    if (!cert.checkPrivateKey(key)) return false;
    return requiredHosts.every((host) => cert.checkHost(host));
  } catch {
    return false;
  }
}

async function ensureLanCertificate(lanIps) {
  const certDir = path.resolve(process.cwd(), "certificates");
  const keyPath = path.join(certDir, "lan-key.pem");
  const certPath = path.join(certDir, "lan-cert.pem");
  const hosts = ["localhost", "127.0.0.1", "::1", ...lanIps];

  if (certCoversHosts(certPath, keyPath, hosts)) {
    return { keyPath, certPath };
  }

  const mkcertBin = await ensureMkcertBinary();
  fs.mkdirSync(certDir, { recursive: true });

  // Generate leaf cert without `-install` so it never blocks on a Windows GUI trust prompt.
  execFileSync(
    mkcertBin,
    ["-key-file", keyPath, "-cert-file", certPath, ...hosts],
    { stdio: "inherit" },
  );

  if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    return { keyPath, certPath };
  }

  return null;
}

async function main() {
  const port = process.env.PORT || "3000";
  const lanIps = getLanIpv4Addresses();
  const extraArgs = process.argv.slice(2);

  console.log("\nStarting EduTrack HTTPS server for all devices...");
  console.log(`  Laptop (this PC): https://localhost:${port}`);
  if (lanIps.length > 0) {
    console.log("  Mobile / Other devices on same Wi-Fi:");
    for (const ip of lanIps) {
      console.log(`    https://${ip}:${port}`);
    }
  }
  console.log("");

  const cert = await ensureLanCertificate(lanIps).catch((err) => {
    console.warn("Could not pre-generate LAN certificate:", err.message);
    return null;
  });

  const nextBin = require.resolve("next/dist/bin/next");
  const args = [nextBin, "dev", "-H", "0.0.0.0", "-p", port, "--experimental-https"];

  if (cert) {
    args.push(
      "--experimental-https-key",
      cert.keyPath,
      "--experimental-https-cert",
      cert.certPath,
    );
  }

  args.push(...extraArgs);

  const child = spawn(process.execPath, args, {
    stdio: "inherit",
    env: process.env,
  });

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error("Failed to start HTTPS dev server:", err);
  process.exit(1);
});
