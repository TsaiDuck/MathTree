import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import starlight from "@astrojs/starlight";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";

const basePath = (process.env.PUBLIC_BASE_PATH ?? "/mathtree").replace(
  /\/+$/,
  "",
);

export default defineConfig({
  site: process.env.PUBLIC_SITE_URL ?? "http://localhost:4321",
  base: `${basePath}/`,
  integrations: [
    starlight({
      title: "数林",
      description: "数林 · 初中与高中数学知识手册及学习资料",
      favicon: "/brand/shulin-icon.png",
      defaultLocale: "zh-CN",
      locales: {
        root: {
          label: "简体中文",
          lang: "zh-CN",
        },
      },
      customCss: ["./src/styles/custom.css"],
      components: {
        ThemeProvider: "./src/components/ThemeProvider.astro",
        SiteTitle: "./src/components/SiteTitle.astro",
      },
      sidebar: [
        {
          label: "初中数学",
          items: [
            {
              label: "知识手册",
              items: [
                {
                  autogenerate: {
                    directory: "study/math/junior-high/handbook",
                  },
                },
              ],
            },
            {
              label: "试卷资料",
              items: [
                {
                  autogenerate: {
                    directory: "study/math/junior-high/exam-papers",
                  },
                },
              ],
            },
          ],
        },
        {
          label: "高中数学",
          items: [
            {
              label: "知识手册",
              items: [
                {
                  autogenerate: {
                    directory: "study/math/high-school/handbook",
                  },
                },
              ],
            },
            {
              label: "高考真题",
              items: [
                {
                  autogenerate: {
                    directory: "study/math/high-school/exam-papers",
                  },
                },
              ],
            },
          ],
        },
      ],
      head: [
        {
          tag: "meta",
          attrs: {
            name: "theme-color",
            content: "#e8f6ee",
          },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image",
            content: `${basePath}/brand/shulin-logo.png`,
          },
        },
      ],
    }),
  ],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [
        [
          rehypeKatex,
          {
            throwOnError: false,
            strict: "ignore",
          },
        ],
      ],
    }),
  },
});
