import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import {
  IdeaError,
  IDEA_LIMITS,
  ideaStorageMode,
  loadIdeas,
  mergeIdeas,
  removeIdea,
  validateIdeaInput,
} from "@/lib/ideas";

/**
 * 灵感胶囊接口：按会话账号读写服务端存储（Cloudflare KV）。
 * GET 读取整份列表；POST 按 ID 合并写入（迁移与新增共用）；DELETE 按 ID 删除。
 * 鉴权在每个 method 的第一行，未登录或非白名单一律 401。
 */

function storageError(scope: string, error: unknown) {
  if (error instanceof IdeaError) {
    const status = error.code === "store_not_ready" ? 503 : 502;
    return NextResponse.json({ error: error.message, code: error.code }, { status });
  }
  // 不向客户端透出内部细节，完整信息留在服务端日志供排查
  const requestId = randomUUID();
  console.error(`[api/ideas] ${scope} requestId=${requestId}`, error);
  return NextResponse.json(
    { error: "胶囊存储暂时不可用，请稍后重试", requestId },
    { status: 500 }
  );
}

const NOT_READY_MESSAGE =
  "胶囊需要服务端存储，请先配置 CF_KV_NAMESPACE_ID 与 CF_API_TOKEN";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const mode = ideaStorageMode();
  if (mode === "none") {
    return NextResponse.json({ ready: false, mode, ideas: [] });
  }

  try {
    const ideas = await loadIdeas(guard.user.login);
    return NextResponse.json({ ready: true, mode, ideas });
  } catch (error) {
    return storageError("read", error);
  }
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  if (ideaStorageMode() === "none") {
    return NextResponse.json(
      { error: NOT_READY_MESSAGE, code: "store_not_ready" },
      { status: 503 }
    );
  }

  let payload: { ideas?: unknown } | null;
  try {
    payload = (await request.json()) as { ideas?: unknown } | null;
  } catch {
    return NextResponse.json({ error: "请求格式错误", code: "invalid_body" }, { status: 400 });
  }

  const result = validateIdeaInput(payload?.ideas);
  if (!result.ok) {
    return NextResponse.json({ error: result.message, code: "invalid_ideas" }, { status: 400 });
  }

  try {
    const ideas = await mergeIdeas(guard.user.login, result.ideas);
    return NextResponse.json({ ok: true, ideas });
  } catch (error) {
    return storageError("save", error);
  }
}

export async function DELETE(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  if (ideaStorageMode() === "none") {
    return NextResponse.json(
      { error: NOT_READY_MESSAGE, code: "store_not_ready" },
      { status: 503 }
    );
  }

  const id = (new URL(request.url).searchParams.get("id") ?? "").trim();
  if (!id || id.length > IDEA_LIMITS.id) {
    return NextResponse.json({ error: "胶囊 ID 不合法", code: "invalid_ideas" }, { status: 400 });
  }

  try {
    const ideas = await removeIdea(guard.user.login, id);
    return NextResponse.json({ ok: true, ideas });
  } catch (error) {
    return storageError("delete", error);
  }
}
