import type { NextConfig } from "next";

// 安全响应头（2026-12-14 补齐）：站点资源基本自托管，CSP 按实际用法收紧——
// script/style 需要 unsafe-inline（主题初始化脚本 + Next 内联运行时）；
// 文章图片与音乐音频允许任意 https 外链；connect 仅放行天气逆地理编码。
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://api.bigdatacloud.net",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)",
  },
  { key: "X-Frame-Options", value: "DENY" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  partialPrefetching: true,
  // 逐篇分享图在运行时读取自托管 OG 字体（assets/，不在 public/），必须纳入文件追踪，
  // 否则 Vercel 的 serverless 函数里没有该文件，会静默回退到根分享图。
  //
  // 键用 glob 而非字面量 /post/[slug]/opengraph-image：Next 用 picomatch(contains:true)
  // 匹配路由，字面量里的 [slug] 会被当成「字符类」，永远匹配不到含方括号的真实路由。
  outputFileTracingIncludes: {
    "/post/**/opengraph-image": ["./assets/fonts/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
