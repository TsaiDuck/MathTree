import { promises as fs } from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const sourceRoot = path.join(projectRoot, "content");
const docsRoot = path.join(projectRoot, "src", "content", "docs", "study");
const downloadsRoot = path.join(projectRoot, "public", "downloads");
const basePath = (process.env.PUBLIC_BASE_PATH ?? "/mathtree").replace(
  /\/+$/,
  "",
);
const downloadExtensions = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".zip",
]);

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

function extractFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return { frontmatter: "", body: markdown };
  }

  return {
    frontmatter: match[1],
    body: markdown.slice(match[0].length),
  };
}

function extractTitle(frontmatter, body, filename) {
  const frontmatterTitle = frontmatter.match(/^title:\s*(.+)$/m)?.[1]?.trim();
  const headingTitle = body.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const fallbackTitle = filename
    .replace(/\.md$/i, "")
    .replace(/^\d+[-_.\s]*/, "")
    .replace(/^附录[A-Z]?[-_.\s]*/i, "附录 ");

  return (frontmatterTitle ?? headingTitle ?? fallbackTitle).replace(
    /^["']|["']$/g,
    "",
  );
}

function extractOrder(filename, title) {
  const numericPrefix = filename.match(/^(\d+)/)?.[1];
  if (numericPrefix) {
    return Number.parseInt(numericPrefix, 10);
  }

  if (/^index\.md$/i.test(filename) || /^00[-_.\s]/.test(filename)) {
    return 0;
  }

  if (/^附录/i.test(title)) {
    return 900;
  }

  return 500;
}

function rewriteMarkdownLinks(markdown, sourceRelativePath) {
  const withPageLinks = markdown.replace(
    /(\]\(\s*)([^)#?\s]+)\.md(#[^)\s]*)?(\s*\))/gi,
    (match, prefix, target, hash = "", suffix) => {
      if (/^[a-z]+:/i.test(target)) {
        return match;
      }

      const lastSegment = target.split("/").at(-1);
      const routeTarget = /^00[-_.\s]/.test(lastSegment)
        ? target.slice(0, target.length - lastSegment.length) || "./"
        : `${target}/`;
      return `${prefix}${routeTarget}${hash}${suffix}`;
    },
  );

  return withPageLinks.replace(
    /(\]\(\s*)([^)#?\s]+\.(?:pdf|docx?|xlsx?|zip))(#[^)\s]*)?(\s*\))/gi,
    (match, prefix, target, hash = "", suffix) => {
      if (/^(?:[a-z]+:|\/)/i.test(target)) {
        return match;
      }

      const sourceDirectory = path.posix.dirname(
        sourceRelativePath.replaceAll("\\", "/"),
      );
      const resolvedTarget = path.posix.normalize(
        path.posix.join(sourceDirectory, target),
      );
      const downloadUrl = resolvedTarget
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/");
      return `${prefix}${basePath}/downloads/${downloadUrl}${hash}${suffix}`;
    },
  );
}

async function transformMarkdown(sourceFile, targetFile, relativePath) {
  const markdown = (await fs.readFile(sourceFile, "utf8")).replace(/^\uFEFF/, "");
  const { frontmatter, body } = extractFrontmatter(markdown);
  const filename = path.basename(sourceFile);
  const title = extractTitle(frontmatter, body, filename).replaceAll('"', '\\"');
  const order = extractOrder(filename, title);
  const content = rewriteMarkdownLinks(
    body.replace(/^\s*#\s+.+(?:\r?\n)+/, ""),
    relativePath,
  );
  const frontmatterLines = frontmatter ? frontmatter.split(/\r?\n/) : [];

  if (!frontmatterLines.some((line) => /^title:\s*/.test(line))) {
    frontmatterLines.unshift(`title: "${title}"`);
  }

  if (!frontmatterLines.some((line) => /^description:\s*/.test(line))) {
    frontmatterLines.push(`description: "${title} · 数林"`);
  }

  if (!frontmatterLines.some((line) => /^sidebar:\s*/.test(line))) {
    frontmatterLines.push("sidebar:", `  order: ${order}`);
  }

  await fs.mkdir(path.dirname(targetFile), { recursive: true });
  await fs.writeFile(
    targetFile,
    `---\n${frontmatterLines.join("\n")}\n---\n\n${content.trimStart()}`,
    "utf8",
  );

  return { relativePath, title };
}

function targetRelativePath(relativePath) {
  const parsed = path.parse(relativePath);
  if (parsed.ext.toLowerCase() !== ".md") {
    return relativePath;
  }

  const shouldBecomeIndex =
    /^index$/i.test(parsed.name) || /^00[-_.\s]/.test(parsed.name);

  return path.join(
    parsed.dir,
    shouldBecomeIndex ? "index.md" : `${parsed.name}.md`,
  );
}

async function main() {
  try {
    await fs.access(sourceRoot);
  } catch {
    throw new Error(`资料目录不存在：${sourceRoot}`);
  }

  const resolvedDocsRoot = path.resolve(docsRoot);
  const resolvedDownloadsRoot = path.resolve(downloadsRoot);
  if (
    !resolvedDocsRoot.startsWith(`${path.resolve(projectRoot)}${path.sep}`) ||
    !resolvedDownloadsRoot.startsWith(`${path.resolve(projectRoot)}${path.sep}`)
  ) {
    throw new Error("拒绝清理项目目录之外的生成内容。");
  }

  await fs.rm(resolvedDocsRoot, { recursive: true, force: true });
  await fs.rm(resolvedDownloadsRoot, { recursive: true, force: true });
  await fs.mkdir(resolvedDocsRoot, { recursive: true });
  await fs.mkdir(resolvedDownloadsRoot, { recursive: true });

  const sourceFiles = await walk(sourceRoot);
  const pages = [];
  let assetCount = 0;
  let downloadCount = 0;

  for (const sourceFile of sourceFiles) {
    const relativePath = path.relative(sourceRoot, sourceFile);
    const outputRelativePath = targetRelativePath(relativePath);
    const targetFile = path.join(resolvedDocsRoot, outputRelativePath);

    if (path.extname(sourceFile).toLowerCase() === ".md") {
      pages.push(await transformMarkdown(sourceFile, targetFile, relativePath));
      continue;
    }

    const extension = path.extname(sourceFile).toLowerCase();
    if (downloadExtensions.has(extension)) {
      const downloadFile = path.join(resolvedDownloadsRoot, relativePath);
      await fs.mkdir(path.dirname(downloadFile), { recursive: true });
      await fs.copyFile(sourceFile, downloadFile);
      downloadCount += 1;
      continue;
    }

    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    await fs.copyFile(sourceFile, targetFile);
    assetCount += 1;
  }

  pages.sort((left, right) =>
    left.relativePath.localeCompare(right.relativePath, "zh-CN"),
  );

  console.log(
    `[content] 已同步 ${pages.length} 篇 Markdown、${assetCount} 个图片资源、${downloadCount} 个下载文件。`,
  );
}

main().catch((error) => {
  console.error(`[content] 同步失败：${error.message}`);
  process.exitCode = 1;
});
