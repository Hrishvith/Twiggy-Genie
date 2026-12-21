/**
 * Starts and stops a real Postgres without Docker or an installer. The `embedded-postgres` package
 * brings the binaries; we drive them with Postgres' own pg_ctl, because the package's stop()
 * force-kills the server and hangs on Windows.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

async function loadBinaries(): Promise<{ initdb: string; pg_ctl: string }> {
  const os = process.platform === "win32" ? "windows" : process.platform;
  // The binaries are a dependency of embedded-postgres, so look them up from there.
  const packagePath = createRequire(import.meta.url).resolve("embedded-postgres");
  const entry = createRequire(packagePath).resolve(`@embedded-postgres/${os}-${process.arch}`);
  return import(pathToFileURL(entry).href);
}

export const localDatabaseUrl = (port: number) => `postgres://postgres@127.0.0.1:${port}/postgres`;

/** Creates the data folder on first use. No password: it only listens on this machine. */
export async function startPostgres(dataDir: string, port: number) {
  const { initdb, pg_ctl } = await loadBinaries();
  if (!existsSync(join(dataDir, "PG_VERSION"))) {
    const options = ["--username=postgres", "--auth=trust", "--encoding=UTF8", "--locale=C"];
    execFileSync(initdb, ["-D", dataDir, ...options], { stdio: "ignore" });
  }
  const start = ["start", "-w", "-D", dataDir, "-l", join(dataDir, "server.log")];
  // stdio "ignore": the server outlives this script and must not hold on to our terminal.
  execFileSync(pg_ctl, [...start, "-o", `-p ${port} -h 127.0.0.1`], { stdio: "ignore" });
}

export async function stopPostgres(dataDir: string) {
  const { pg_ctl } = await loadBinaries();
  execFileSync(pg_ctl, ["stop", "-w", "-m", "fast", "-D", dataDir], { stdio: "ignore" });
}
