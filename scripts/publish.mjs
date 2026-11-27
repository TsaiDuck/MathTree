import { spawnSync } from "node:child_process";
import { constants } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const projectRoot = process.cwd();
const distDirectory = path.join(projectRoot, "dist");
const publishRoot = path.resolve(
  process.env.PUBLISH_DIR ?? path.join(projectRoot, "publish"),
);
const releasesDirectory = path.join(publishRoot, "releases");
const currentLink = path.join(publishRoot, "current");
const maxReleases = 5;

function runNpmScript(scriptName) {
  const npmEntry = process.env.npm_execpath;
  const command = npmEntry ? process.execPath : process.platform === "win32" ? "npm.cmd" : "npm";
  const args = npmEntry
    ? [npmEntry, "run", scriptName]
    : ["run", scriptName];

  const result = spawnSync(command, args, {
    cwd: projectRoot,
    env: process.env,
    stdio: "inherit",
  });

  if (result.status !== 0) {
    throw new Error(`npm run ${scriptName} 执行失败。`);
  }
}

function releaseName() {
  return new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "-")
    .replace(/\..+$/, "Z");
}

async function replaceCurrentLink(releaseDirectoryName) {
  const temporaryLink = path.join(
    publishRoot,
    `.current-${process.pid}-${Date.now()}`,
  );
  const previousLink = path.join(publishRoot, ".current-previous");

  await fs.rm(temporaryLink, { force: true, recursive: true });
  await fs.rm(previousLink, { force: true, recursive: true });

  const target =
    process.platform === "win32"
      ? path.join(releasesDirectory, releaseDirectoryName)
      : path.join("releases", releaseDirectoryName);
  const linkType = process.platform === "win32" ? "junction" : "dir";
  await fs.symlink(target, temporaryLink, linkType);

  let previousExists = false;
  try {
    await fs.lstat(currentLink);
    previousExists = true;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }

  if (previousExists) {
    await fs.rename(currentLink, previousLink);
  }

  try {
    await fs.rename(temporaryLink, currentLink);
  } catch (error) {
    if (previousExists) {
      await fs.rename(previousLink, currentLink);
    }
    throw error;
  }

  await fs.rm(previousLink, { force: true, recursive: true });
}

async function trimReleases() {
  const entries = (await fs.readdir(releasesDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .reverse();

  for (const oldRelease of entries.slice(maxReleases)) {
    const absoluteOldRelease = path.join(releasesDirectory, oldRelease);
    if (!path.resolve(absoluteOldRelease).startsWith(`${releasesDirectory}${path.sep}`)) {
      throw new Error("拒绝清理发布目录之外的版本。");
    }
    await fs.rm(absoluteOldRelease, { recursive: true, force: true });
  }
}

export async function publishSite() {
  const startedAt = Date.now();
  console.log("[publish] 开始构建站点。");

  runNpmScript("build");

  await fs.access(distDirectory, constants.R_OK);
  await fs.mkdir(releasesDirectory, { recursive: true });

  const name = releaseName();
  const releasePath = path.join(releasesDirectory, name);
  await fs.cp(distDirectory, releasePath, {
    recursive: true,
    errorOnExist: true,
    force: false,
  });

  await replaceCurrentLink(name);
  await trimReleases();

  const elapsedSeconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `[publish] 发布成功：${name}，耗时 ${elapsedSeconds} 秒。Nginx 已切换到新版本。`,
  );
}

const isMain =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  publishSite().catch((error) => {
    console.error(`[publish] 发布失败，当前线上版本保持不变：${error.message}`);
    process.exitCode = 1;
  });
}
