#!/usr/bin/env node
/**
 * Point d'entrée Docker pour « Serre Aquaponique MyFarm Passion ».
 *
 * Étapes au démarrage :
 * 1. Crée le dossier de la base SQLite ($DATABASE_PATH, par défaut /app/data/serre.db).
 * 2. Applique les migrations Drizzle SQLite.
 * 3. Exécute le seed idempotent du kit MyFarm Passion (optionnellement `--demo` si SEED_DEMO=true).
 * 4. Lance le serveur Next.js standalone (`server.js`) en relayant les signaux SIGTERM/SIGINT.
 */

import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const cwd = process.cwd();
const dbPath = path.resolve(
  cwd,
  process.env.DATABASE_PATH || "/app/data/serre.db",
);
const dbDir = path.dirname(dbPath);
fs.mkdirSync(dbDir, { recursive: true });

function runStep(label, command, args) {
  console.log(`[entrypoint] ${label}...`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, DATABASE_PATH: dbPath },
  });
  if (result.error) {
    console.error(`[entrypoint] Échec (${label}) :`, result.error.message);
    process.exit(1);
  }
  if (typeof result.status === "number" && result.status !== 0) {
    console.error(
      `[entrypoint] Échec (${label}) avec le code de sortie ${result.status}.`,
    );
    process.exit(result.status);
  }
}

const compiledMigrate = path.join(cwd, "dist", "migrate.mjs");
const compiledSeed = path.join(cwd, "dist", "seed.mjs");
const tsxBin = path.join(
  cwd,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "tsx.cmd" : "tsx",
);

const seedArgs = [];
const wantDemo =
  process.env.SEED_DEMO === "true" || process.env.SEED_DEMO === "1";
if (wantDemo) {
  seedArgs.push("--demo");
}

if (fs.existsSync(compiledMigrate) && fs.existsSync(compiledSeed)) {
  runStep("Application des migrations SQLite", process.execPath, [
    compiledMigrate,
  ]);
  runStep(
    wantDemo
      ? "Initialisation idempotente MyFarm Passion (avec données démo)"
      : "Initialisation idempotente MyFarm Passion",
    process.execPath,
    [compiledSeed, ...seedArgs],
  );
} else if (fs.existsSync(tsxBin)) {
  runStep("Application des migrations SQLite (tsx)", tsxBin, [
    path.join(cwd, "src", "db", "migrate.ts"),
  ]);
  runStep(
    "Initialisation idempotente MyFarm Passion (tsx)",
    tsxBin,
    [path.join(cwd, "src", "db", "seed.ts"), ...seedArgs],
  );
} else {
  console.error(
    "[entrypoint] Impossible de trouver les scripts de migration/seed compilés (dist/migrate.mjs) ni tsx.",
  );
  process.exit(1);
}

console.log("[entrypoint] Démarrage du serveur Next.js standalone...");
const server = spawn(process.execPath, [path.join(cwd, "server.js")], {
  cwd,
  stdio: "inherit",
  env: { ...process.env, DATABASE_PATH: dbPath },
});

const forwardSignal = (signal) => {
  if (!server.killed) {
    server.kill(signal);
  }
};

process.on("SIGTERM", () => forwardSignal("SIGTERM"));
process.on("SIGINT", () => forwardSignal("SIGINT"));

server.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
