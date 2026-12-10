#!/usr/bin/env node
/**
 * Executa os testes de integração do banco em um PostgreSQL local descartável.
 *
 * Uso:
 *   DB_TEST_URL=postgres://postgres@localhost:54329/postgres PSQL=psql node tests/db/run-db-tests.mjs
 *
 * O script cria o banco `gc_test` (apagando o anterior), aplica o shim do
 * Supabase (somente teste), todas as migrations em ordem e, por fim,
 * tests/db/integration.sql. Nunca aponte DB_TEST_URL para um banco real.
 */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const psql = process.env.PSQL ?? "psql";
const adminUrl = process.env.DB_TEST_URL ?? "postgres://postgres@localhost:54329/postgres";
const url = new URL(adminUrl);

if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
  console.error("Recusado: DB_TEST_URL deve apontar para localhost (banco descartável).");
  process.exit(1);
}

const testUrl = new URL(adminUrl);
testUrl.pathname = "/gc_test";

function run(args, dbUrl = testUrl.toString()) {
  return execFileSync(psql, [dbUrl, "-q", "-v", "ON_ERROR_STOP=1", ...args], {
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
  });
}

try {
  run(["-c", "drop database if exists gc_test with (force)", "-c", "create database gc_test"], adminUrl);
  run(["-f", path.join(root, "tests/db/supabase-shim.sql")]);
  const dir = path.join(root, "supabase/migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    run(["-f", path.join(dir, file)]);
    console.log(`✓ migration ${file}`);
  }
  const out = run(["-f", path.join(root, "tests/db/integration.sql")]);
  console.log(out.trim().split("\n").filter((l) => l.includes("PASSED")).join("\n"));
} catch (error) {
  console.error(error.stderr?.toString() || error.message);
  process.exit(1);
}
