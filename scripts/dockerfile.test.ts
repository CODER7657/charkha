import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

/* ------------------------------------------------------------------ *
 * The image has to get pnpm without corepack.
 *
 * Node 25 stopped bundling corepack, so on node:26-slim `corepack enable`
 * exits 127 and the image never builds (Dependabot #116). The Dockerfile now
 * installs pnpm with npm, at the version package.json's packageManager names.
 * These tests run that exact expression, so a typo in it fails here rather
 * than in the compose job.
 *
 * It lives in scripts/ rather than next to the Dockerfile because
 * vitest.config.ts only collects tests under packages/, agents/, apps/ and
 * scripts/.
 * ------------------------------------------------------------------ */

/** True if any instruction (comments ignored, continuations included) runs corepack. */
const callsCorepack = (text: string): boolean =>
  text
    .split(/\r?\n/)
    .filter((l) => !/^\s*#/.test(l))
    .some((l) => /\bcorepack\b/.test(l));

const root = path.resolve(import.meta.dirname, "..");
const dockerfile = readFileSync(path.join(root, "Dockerfile"), "utf8");
const pkg = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8"),
) as {
  packageManager: string;
  engines: { node: string };
};

const versionExpr = (): string => {
  const m = /npm install -g "pnpm@\$\(node -p '([^']+)'\)"/.exec(dockerfile);
  if (!m)
    throw new Error(
      "Dockerfile no longer installs pnpm with npm from packageManager",
    );
  return m[1]!;
};

const runIn = (dir: string): string =>
  execFileSync(process.execPath, ["-p", versionExpr()], {
    cwd: dir,
    encoding: "utf8",
    stdio: "pipe",
    timeout: 10_000,
  }).trim();

const dirs: string[] = [];
const fakeRepo = (manifest: object): string => {
  const dir = mkdtempSync(path.join(tmpdir(), "charkha-dockerfile-"));
  dirs.push(dir);
  writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest));
  return dir;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("Dockerfile", () => {
  it("never calls corepack, which Node 25+ no longer ships", () => {
    expect(callsCorepack(dockerfile)).toBe(false);
  });

  it("the corepack check sees a call on a RUN continuation line", () => {
    expect(
      callsCorepack("FROM node:26-slim\nRUN set -eux; \\\n  corepack enable\n"),
    ).toBe(true);
    expect(
      callsCorepack("# corepack is gone since Node 25\nRUN npm i -g pnpm\n"),
    ).toBe(false);
  });

  it("uses a slim Debian node image no older than engines.node", () => {
    const m = /^FROM node:(\d+)-slim\s*$/m.exec(dockerfile);
    expect(
      m,
      "base image should be node:<major>-slim (glibc, for onnxruntime-node)",
    ).not.toBeNull();
    const min = Number(/\d+/.exec(pkg.engines.node)![0]);
    expect(Number(m![1])).toBeGreaterThanOrEqual(min);
  });

  it("copies package.json in before it reads packageManager from it", () => {
    const copy = dockerfile.indexOf("COPY pnpm-workspace.yaml package.json ./");
    const install = dockerfile.indexOf("npm install -g");
    expect(copy).toBeGreaterThan(-1);
    expect(copy).toBeLessThan(install);
  });

  it("installs the pnpm that package.json pins", () => {
    expect(pkg.packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+/);
    expect(runIn(root)).toBe(
      pkg.packageManager.slice("pnpm@".length).split("+")[0],
    );
  });

  it("drops a corepack integrity hash from the version", () => {
    expect(
      runIn(fakeRepo({ packageManager: "pnpm@11.22.0+sha512.abc123" })),
    ).toBe("11.22.0");
  });

  it("fails the build, instead of installing latest pnpm, when packageManager is missing", () => {
    expect(() => runIn(fakeRepo({ name: "x" }))).toThrow();
  });
});
