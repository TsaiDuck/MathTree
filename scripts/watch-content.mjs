import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const contentRoot = path.join(projectRoot, "content");
const pollIntervalMs = Number.parseInt(
  process.env.CONTENT_POLL_INTERVAL_MS ?? "1500",
  10,
);
const debounceMs = Number.parseInt(process.env.CONTENT_DEBOUNCE_MS ?? "1200", 10);

async function walk(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }

    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(absolutePath)));
    } else if (entry.isFile()) {
      const stat = await fs.stat(absolutePath);
      files.push({
        path: path.relative(contentRoot, absolutePath),
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      });
    }
  }

  return files.sort((left, right) => left.path.localeCompare(right.path));
}

async function snapshot() {
  try {
    return JSON.stringify(await walk(contentRoot));
  } catch (error) {
    if (error.code === "ENOENT") {
      return "content-directory-missing";
    }
    throw error;
  }
}

function runPublish() {
  const result = spawnSync(process.execPath, ["scripts/publish.mjs"], {
    cwd: projectRoot,
    env: process.env,
    stdio: "inherit",
  });

  if (result.status !== 0) {
    console.error("[watch] 本次构建失败，继续等待下一次资料变化。");
  }
}

let knownSnapshot = await snapshot();
let lastObservedSnapshot = knownSnapshot;
let changedSince = 0;
let running = false;

console.log(
  `[watch] 正在监听 ${contentRoot}，轮询间隔 ${pollIntervalMs} ms。`,
);
runPublish();
knownSnapshot = await snapshot();
lastObservedSnapshot = knownSnapshot;

setInterval(async () => {
  if (running) {
    return;
  }

  try {
    const nextSnapshot = await snapshot();
    if (nextSnapshot !== lastObservedSnapshot) {
      lastObservedSnapshot = nextSnapshot;
      changedSince = Date.now();
      return;
    }

    if (nextSnapshot === knownSnapshot || Date.now() - changedSince < debounceMs) {
      return;
    }

    running = true;
    knownSnapshot = nextSnapshot;
    console.log("[watch] 检测到资料更新，开始自动发布。");
    runPublish();
    running = false;
  } catch (error) {
    running = false;
    console.error(`[watch] 检查资料目录失败：${error.message}`);
  }
}, pollIntervalMs);
