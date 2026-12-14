import { NextResponse } from "next/server";

/**
 * 仅代理 GitHub 头像地址，避免变成开放代理：
 * 域名与路径形态双重白名单（2026-12-14 收紧，原先 github.com 任意路径可代理）。
 */
const ALLOWED_PATHS: Record<string, RegExp> = {
  // https://avatars.githubusercontent.com/u/<数字 id>
  "avatars.githubusercontent.com": /^\/u\/\d+$/,
  // https://github.com/<login>.png
  "github.com": /^\/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\.png$/,
  // https://camo.githubusercontent.com/<hex>/<hex>
  "camo.githubusercontent.com": /^\/[0-9a-f]+\/[0-9a-f]+$/i,
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("u");
  const size = Math.min(Math.max(Number(url.searchParams.get("s")) || 160, 24), 460);

  if (!raw) return NextResponse.json({ error: "缺少头像地址" }, { status: 400 });

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: "头像地址无效" }, { status: 400 });
  }
  const pathPattern = ALLOWED_PATHS[target.hostname];
  if (target.protocol !== "https:" || !pathPattern?.test(target.pathname)) {
    return NextResponse.json({ error: "不允许的头像来源" }, { status: 403 });
  }

  target.searchParams.set("s", String(size));

  try {
    const response = await fetch(target, {
      headers: { "User-Agent": "smartisan-blog" },
      next: { revalidate: 86400 },
    });
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !response.body || !contentType.startsWith("image/")) {
      return NextResponse.json({ error: "头像读取失败" }, { status: 502 });
    }
    return new Response(response.body, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "头像读取失败" }, { status: 502 });
  }
}
