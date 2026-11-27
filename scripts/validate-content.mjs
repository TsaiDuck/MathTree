import { promises as fs } from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const contentRoot = path.join(projectRoot, "content");
const markdownLinkPattern =
  /(!?)\[[^\]]*\]\(\s*<?([^)>\s]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;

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
      files.push(absolutePath);
    }
  }

  return files;
}

function isExternalTarget(target) {
  return /^(?:[a-z]+:|\/|#)/i.test(target);
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const files = await walk(contentRoot);
  const markdownFiles = files.filter(
    (file) => path.extname(file).toLowerCase() === ".md",
  );
  const failures = [];

  for (const markdownFile of markdownFiles) {
    const markdown = await fs.readFile(markdownFile, "utf8");
    for (const match of markdown.matchAll(markdownLinkPattern)) {
      const isImage = match[1] === "!";
      const rawTarget = match[2];
      if (isExternalTarget(rawTarget)) {
        continue;
      }

      const cleanTarget = decodeURI(rawTarget.split(/[?#]/, 1)[0]);
      const isMarkdownLink = /\.md$/i.test(cleanTarget);
      const isDownloadLink = /\.(?:pdf|docx?|xlsx?|zip)$/i.test(cleanTarget);
      if (!isImage && !isMarkdownLink && !isDownloadLink) {
        continue;
      }

      const resolvedTarget = path.resolve(path.dirname(markdownFile), cleanTarget);
      if (!(await exists(resolvedTarget))) {
        failures.push(
          `${path.relative(contentRoot, markdownFile)} -> ${rawTarget}`,
        );
      }
    }
  }

  if (failures.length > 0) {
    throw new Error(`发现 ${failures.length} 个失效引用：\n${failures.join("\n")}`);
  }

  console.log(
    `[validate] 已检查 ${markdownFiles.length} 篇 Markdown 的图片和内部链接。`,
  );
}

main().catch((error) => {
  console.error(`[validate] 内容校验失败：${error.message}`);
  process.exitCode = 1;
});
