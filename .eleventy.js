const Image = require("@11ty/eleventy-img");
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");

async function imageShortcode(src, alt, sizes = "100vw", widths = [400, 800, 1200], classes = "") {
  let metadata = await Image(src, {
    widths: widths,
    // Keep transparency for PNG logos; JPEG fallback would flatten the alpha channel.
    formats: /\.png$/i.test(src) ? ["webp", "png"] : ["webp", "jpeg"],
    outputDir: "./_site/img/",
    urlPath: "/img/"
  });

  let imageAttributes = {
    alt,
    sizes,
    class: classes,
    loading: "lazy",
    decoding: "async",
  };

  return Image.generateHTML(metadata, imageAttributes);
}

// Article figure: responsive image with alt, width and height, and an optional caption.
async function figureShortcode(src, alt, caption = "", loading = "lazy") {
  if (!alt) throw new Error(`figure: alt text missing for ${src}`);
  const metadata = await Image(src, {
    widths: [700, 1400],
    formats: /\.png$/i.test(src) ? ["webp", "png"] : ["webp", "jpeg"],
    outputDir: "./_site/img/",
    urlPath: "/img/"
  });
  const img = Image.generateHTML(metadata, {
    alt,
    sizes: "(min-width: 46rem) 42rem, 100vw",
    loading,
    decoding: loading === "eager" ? "sync" : "async",
    ...(loading === "eager" ? { fetchpriority: "high" } : {}),
  });
  const cap = caption ? `<figcaption>${caption}</figcaption>` : "";
  return `<figure class="article-figure">${img}${cap}</figure>`;
}

// Last commit date of a file (sitemap lastmod). Falls back when git history is missing (shallow CI clone).
function gitLastModified(inputPath, fallback) {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cs", "--", inputPath], { encoding: "utf8" }).trim();
    if (out) return out;
  } catch (e) {}
  return fallback;
}

module.exports = function (eleventyConfig) {
  // Never publish locally archived blog material.
  eleventyConfig.ignores.add("blog/**");
  // Agent instructions and the GitHub profile README are not site pages (2026-11-24).
  eleventyConfig.ignores.add("AGENTS.md");
  eleventyConfig.ignores.add("CLAUDE.md");
  eleventyConfig.ignores.add("ReadME.MD");
  eleventyConfig.addNunjucksAsyncShortcode("image", imageShortcode);
  eleventyConfig.addNunjucksAsyncShortcode("figure", figureShortcode);

  // Custom markdown-it plugin to transform markdown images to optimized images
  eleventyConfig.amendLibrary("md", (mdLib) => {
    const defaultImageRender = mdLib.renderer.rules.image || function(tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };

    mdLib.renderer.rules.image = function(tokens, idx, options, env, self) {
      const token = tokens[idx];
      const src = token.attrGet("src");
      const alt = token.content || "";

      // Skip external URLs
      if (src && (src.startsWith("http://") || src.startsWith("https://"))) {
        return defaultImageRender(tokens, idx, options, env, self);
      }

      // Resolve the image path relative to the current page
      if (src && env && env.page && env.page.inputPath) {
        const pageDir = path.dirname(env.page.inputPath);
        // Decode URL-encoded characters (e.g., %20 -> space)
        const decodedSrc = decodeURIComponent(src);
        const imagePath = path.join(pageDir, decodedSrc);
        
        // Check if the image exists
        if (fs.existsSync(imagePath)) {
          try {
            // Use synchronous image processing
            const metadata = Image.statsSync(imagePath, {
              widths: [600, 900, 1200],
              formats: ["webp", "jpeg"],
              outputDir: "./_site/img/",
              urlPath: "/img/"
            });
            
            // Queue the image for processing (async but we don't wait)
            Image(imagePath, {
              widths: [600, 900, 1200],
              formats: ["webp", "jpeg"],
              outputDir: "./_site/img/",
              urlPath: "/img/"
            });

            const imageAttributes = {
              alt,
              sizes: "(min-width: 40em) 720px, 100vw",
              loading: "lazy",
              decoding: "async",
            };

            return Image.generateHTML(metadata, imageAttributes);
          } catch (e) {
            console.warn(`Warning: Could not process image ${imagePath}:`, e.message);
          }
        }
      }

      // Fallback to default rendering
      return defaultImageRender(tokens, idx, options, env, self);
    };
  });
  eleventyConfig.addPassthroughCopy("css");
  eleventyConfig.addPassthroughCopy("js");
  eleventyConfig.addPassthroughCopy("img");
  eleventyConfig.addPassthroughCopy("fonts");
  eleventyConfig.addPassthroughCopy("files");
  eleventyConfig.addPassthroughCopy("_redirects"); // Cloudflare Pages redirects
  eleventyConfig.addPassthroughCopy("favicon.svg");
  eleventyConfig.addPassthroughCopy("robots.txt");
  // Article covers keep a stable URL for og:image.
  eleventyConfig.addPassthroughCopy("writing/*/cover.jpg");

  // Dates are calendar days (LinkedIn shows the day only): format in UTC.
  eleventyConfig.addFilter("isoDay", (d) => new Date(d).toISOString().slice(0, 10));
  eleventyConfig.addFilter("longDate", (d) =>
    new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }));
  // Atom wants a full timestamp: noon UTC keeps the same calendar day in US and EU time zones.
  eleventyConfig.addFilter("atomDate", (d) => new Date(d).toISOString().slice(0, 10) + "T12:00:00Z");
  eleventyConfig.addFilter("lastmod", (item) =>
    item.data.lastmod || (item.data.tags || []).includes("writing")
      ? new Date(item.data.lastmod || item.date).toISOString().slice(0, 10)
      : gitLastModified(item.inputPath, new Date().toISOString().slice(0, 10)));
  // Feed readers need absolute links and image sources.
  eleventyConfig.addFilter("absoluteUrls", (html, base) =>
    String(html)
      .replace(/(\s(?:href|src))="\/(?!\/)/g, `$1="${base}/`)
      .replace(/(\ssrcset)="([^"]*)"/g, (m, attr, v) =>
        `${attr}="${v.replace(/(^|,\s*)\/(?!\/)/g, `$1${base}/`)}"`));

  eleventyConfig.addFilter("readableDate", (dateObj) => {
    if (!dateObj) return "";
    const date = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (Number.isNaN(date.getTime())) return "";
    return date.toISOString().slice(0, 10);
  });

  eleventyConfig.addFilter("decodeEntities", (str) => {
    if (!str) return "";
    return String(str)
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
  });

  eleventyConfig.addFilter("firstImageSrc", (content) => {
    if (!content) return "";
    // Look for img tags within picture elements first, then regular img tags
    const match = String(content).match(/<picture[^>]*>.*?<img[^>]+src=\"([^\"]+)\"/i) || 
                String(content).match(/<img[^>]+src=\"([^\"]+)\"/i);
    return match ? match[1] : "";
});

  return {
    dir: {
      input: ".",
      output: "_site"
    },
    templateFormats: ["njk", "md", "html"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: false,
    // Enable directory-based data files for post folders
    dataTemplateEngine: "njk"
  };
};
