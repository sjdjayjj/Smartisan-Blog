"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { FileText, Lightbulb, Plus, StickyNote, Trash2, X } from "lucide-react";
import { playMechanicalClick } from "@/lib/audio";
import { showToast, showToastError } from "@/lib/bus";
import { useModalA11y } from "@/lib/useModalA11y";

/**
 * 灵感胶囊：作者侧快速捕获，不进入公开内容流。
 * 数据以服务端为准（/api/ideas + Cloudflare KV），按登录账号隔离；
 * 首次加载会把本机 localStorage 里的旧胶囊一次性合并上去（按 ID 幂等）。
 */

type Tone = "gold" | "red" | "muted";

interface Idea {
  id: string;
  text: string;
  tone: Tone;
  createdAt: string;
}

/** 仅用于迁移旧版本遗留在本机的数据。 */
const STORAGE_KEY = "smartisan:ideas";
const MAX_LENGTH = 280;
const MAX_ITEMS = 60;

const toneMeta: Record<Tone, { label: string; dot: string; ring: string }> = {
  gold: { label: "灵感", dot: "bg-smartisan-gold", ring: "border-smartisan-gold/40" },
  red: { label: "紧急", dot: "bg-smartisan-red", ring: "border-smartisan-red/40" },
  muted: { label: "归档", dot: "bg-smartisan-muted", ring: "border-smartisan-line-strong" },
};

function readTone(value: unknown): Tone {
  return value === "red" || value === "muted" ? value : "gold";
}

function normalizeIdeas(input: unknown): Idea[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (item): item is Idea =>
        Boolean(item) &&
        typeof (item as Idea).id === "string" &&
        typeof (item as Idea).text === "string" &&
        typeof (item as Idea).createdAt === "string"
    )
    .map((item) => ({ ...item, tone: readTone(item.tone) }))
    .slice(0, MAX_ITEMS);
}

/** 读取旧版本留在本机的胶囊，仅用于一次性迁移；不参与日常读取。 */
function readLocalIdeas(): Idea[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return normalizeIdeas(parsed);
  } catch {
    return [];
  }
}

function clearLocalIdeas() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 清理失败不影响服务端数据，下次加载会按 ID 幂等重试
  }
}

function formatStamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--.--";
  const pad = (number: number) => String(number).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

function makeId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/* ------------------------------ 接口封装 ------------------------------ */

function readApiError(data: unknown, status: number): string {
  const error = (data as { error?: unknown } | null)?.error;
  return typeof error === "string" && error.trim()
    ? error
    : `请求失败（HTTP ${status}）`;
}

function errorText(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "网络异常";
}

async function fetchIdeas(): Promise<{ ready: boolean; ideas: Idea[] }> {
  const response = await fetch("/api/ideas", { cache: "no-store" });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // 非 JSON 响应交给下面的 HTTP 错误分支处理
  }
  if (!response.ok) throw new Error(readApiError(data, response.status));
  const payload = data as { ready?: boolean; ideas?: unknown } | null;
  return { ready: payload?.ready === true, ideas: normalizeIdeas(payload?.ideas) };
}

async function saveIdeas(ideas: Idea[]): Promise<Idea[]> {
  const response = await fetch("/api/ideas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ideas }),
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // 同上
  }
  if (!response.ok) throw new Error(readApiError(data, response.status));
  return normalizeIdeas((data as { ideas?: unknown } | null)?.ideas);
}

async function removeIdea(id: string): Promise<Idea[]> {
  const response = await fetch(`/api/ideas?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // 同上
  }
  if (!response.ok) throw new Error(readApiError(data, response.status));
  return normalizeIdeas((data as { ideas?: unknown } | null)?.ideas);
}

export default function IdeaPills() {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [phaseMessage, setPhaseMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [tone, setTone] = useState<Tone>("gold");
  const panelRef = useRef<HTMLElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  /** 以服务端为准读取；本机旧数据存在时先按 ID 合并迁移，成功后才清除本地副本。 */
  const sync = useCallback(async () => {
    // 注意：不要在同步阶段设置 state（首次挂载由 useState 的 loading 兜底），
    // 否则会在 effect 内触发级联渲染；重试按钮负责先切回 loading。
    try {
      const remote = await fetchIdeas();
      if (!remote.ready) {
        // 未配置 KV 时仍展示本机旧数据（只读），明确告知尚未同步
        const local = readLocalIdeas();
        setIdeas(local);
        setPhase("error");
        setPhaseMessage(
          local.length > 0
            ? "服务端存储未配置（Cloudflare KV），下面的胶囊仅存在本机，暂无法跨设备同步"
            : "服务端存储未配置（Cloudflare KV），胶囊暂时无法跨设备同步"
        );
        return;
      }

      const local = readLocalIdeas();
      if (local.length > 0) {
        try {
          const merged = await saveIdeas(local);
          clearLocalIdeas();
          setIdeas(merged);
          setPhase("ready");
          showToast(`已把 ${local.length} 条本机胶囊迁移到云端`);
        } catch (error) {
          // 迁移失败时先把本机数据显示出来，避免用户以为数据丢了
          setIdeas(local);
          setPhase("error");
          const message = `本机胶囊尚未同步：${errorText(error)}`;
          setPhaseMessage(message);
          showToastError(message);
        }
        return;
      }

      setIdeas(remote.ideas);
      setPhase("ready");
    } catch (error) {
      setPhase("error");
      const message = `胶囊同步失败：${errorText(error)}`;
      setPhaseMessage(message);
      showToastError(message);
    }
  }, []);

  useEffect(() => {
    // 首屏拉取服务端初始数据，属于一次性外部同步；sync 内部首次 setState 在 await 之后
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void sync();
  }, [sync]);

  useModalA11y({
    open,
    containerRef: panelRef,
    onClose: () => setOpen(false),
    autofocusSelector: "textarea",
  });

  const add = async () => {
    const value = text.trim();
    if (!value) {
      showToast("先写下一条灵感");
      return;
    }
    if (phase !== "ready") {
      showToastError("胶囊存储未就绪，暂时无法保存");
      return;
    }
    if (saving) return;

    const idea: Idea = {
      id: makeId(),
      text: value,
      tone,
      createdAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      const next = await saveIdeas([idea]);
      setIdeas(next);
      setText("");
      playMechanicalClick(1050, 0.05);
      showToast("已装进胶囊");
    } catch (error) {
      // 保留输入框内容，用户可以直接重试
      showToastError(`保存失败：${errorText(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (removingId) return;
    setRemovingId(id);
    try {
      const next = await removeIdea(id);
      setIdeas(next);
      playMechanicalClick(320, 0.03);
      showToast("胶囊已丢弃");
    } catch (error) {
      showToastError(`删除失败：${errorText(error)}`);
    } finally {
      setRemovingId(null);
    }
  };

  const remaining = MAX_LENGTH - text.length;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          playMechanicalClick(880, 0.04);
          setOpen(true);
        }}
        aria-label="打开灵感胶囊"
        aria-haspopup="dialog"
        title="灵感胶囊"
        className="tap-44-y relative st-btn st-btn-md flex items-center gap-1.5 font-mono text-smartisan-muted hover:text-smartisan-ink transition"
      >
        <Lightbulb size={13} className="text-smartisan-gold" />
        <span className="hidden sm:inline">灵感</span>
        <span className="text-[10px] text-smartisan-gold tabular-nums">
          {phase === "ready" ? String(ideas.length).padStart(2, "0") : "--"}
        </span>
      </button>

      {open
        ? createPortal(
        <>
          <div
            className="fixed inset-0 z-50 bg-smartisan-scrim-soft backdrop-blur-sm animate-fadeIn"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <aside
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="灵感胶囊"
            className="fixed right-0 top-0 z-50 h-[100dvh] w-[min(92vw,380px)] safe-panel bg-smartisan-header border-l border-smartisan-line shadow-2xl flex flex-col animate-capsuleIn"
          >
            <header className="px-5 py-4 border-b border-smartisan-line flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-smartisan-gold shadow-gold-glow" />
                <div>
                  <h2 className="font-serif text-base font-bold text-smartisan-ink tracking-wider">
                    灵感胶囊
                  </h2>
                  <p className="font-mono text-[9px] text-smartisan-muted tracking-[0.18em]">
                    IDEA CAPSULES · AUTHOR ONLY
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭灵感胶囊"
                className="tap-44 relative w-9 h-9 rounded-full bg-smartisan-socket border border-smartisan-line text-smartisan-muted hover:text-smartisan-ink flex items-center justify-center"
              >
                <X size={13} />
              </button>
            </header>

            {phase === "error" ? (
              <div className="mx-5 mt-4 rounded-xl border border-smartisan-red/40 bg-smartisan-red/5 px-3.5 py-3">
                <p className="font-mono text-[9px] tracking-[0.16em] text-smartisan-red">
                  SYNC FAILED
                </p>
                <p className="mt-1 font-serif text-xs text-smartisan-text leading-relaxed break-words">
                  {phaseMessage}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPhase("loading");
                    void sync();
                  }}
                  className="mt-2 font-mono text-[10px] text-smartisan-muted hover:text-smartisan-ink underline underline-offset-4"
                >
                  重试同步
                </button>
              </div>
            ) : null}

            <div className="px-5 py-4 border-b border-smartisan-hairline space-y-3">
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(event) => setText(event.target.value.slice(0, MAX_LENGTH))}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    void add();
                  }
                }}
                rows={3}
                maxLength={MAX_LENGTH}
                placeholder="一句话、一个标题、一段没写完的念头…"
                className="st-well w-full rounded-xl px-3.5 py-3 text-sm font-serif text-smartisan-text placeholder:text-smartisan-muted/60 resize-none outline-none focus:ring-1 focus:ring-smartisan-red/40"
              />

              <div className="flex items-center gap-2">
                {(Object.keys(toneMeta) as Tone[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTone(key)}
                    aria-pressed={tone === key}
                    className={`tap-44-y relative st-btn st-btn-sm flex-1 font-sans flex items-center justify-center gap-1.5 transition ${
                      tone === key
                        ? `text-smartisan-ink ${toneMeta[key].ring}`
                        : "text-smartisan-muted"
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${toneMeta[key].dot}`} />
                    {toneMeta[key].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[10px] text-smartisan-muted tabular-nums">
                  {remaining} CHARS LEFT · ⌘/CTRL + ENTER
                </span>
                <button
                  type="button"
                  onClick={() => void add()}
                  disabled={!text.trim() || saving || phase !== "ready"}
                  className="tap-44-y relative st-btn st-btn-md font-sans text-smartisan-ink flex items-center gap-1.5 disabled:opacity-45"
                >
                  <Plus size={12} className="text-smartisan-red" />
                  {saving ? "保存中…" : "装进胶囊"}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto st-scroll-contain px-5 py-4 space-y-3">
              <div className="flex items-center justify-between border-b border-smartisan-hairline pb-2">
                <span className="font-mono text-[10px] text-smartisan-muted tracking-widest">
                  已存胶囊
                </span>
                <span className="font-mono text-[10px] text-smartisan-muted tabular-nums">
                  {phase === "ready"
                    ? `${String(ideas.length).padStart(2, "0")} ENTRIES`
                    : "SYNCING"}
                </span>
              </div>

              {phase === "loading" ? (
                <div className="st-well rounded-xl px-4 py-8 text-center">
                  <p className="font-serif text-xs text-smartisan-muted">正在同步胶囊…</p>
                </div>
              ) : ideas.length === 0 ? (
                <div className="st-well rounded-xl px-4 py-8 text-center">
                  <Lightbulb size={18} className="mx-auto text-smartisan-muted/60" />
                  <p className="mt-2 font-serif text-xs text-smartisan-muted">
                    {phase === "error"
                      ? "服务端暂时读不到胶囊，修复后点上方「重试同步」。"
                      : "还没有胶囊。灵感来的时候，先把它扣在这里。"}
                  </p>
                </div>
              ) : (
                ideas.map((idea) => {
                  const meta = toneMeta[idea.tone];
                  return (
                    <article
                      key={idea.id}
                      className={`st-card rounded-xl p-3.5 border ${meta.ring}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-smartisan-muted">
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                        <span className="font-mono text-[9px] text-smartisan-muted tabular-nums">
                          {formatStamp(idea.createdAt)}
                        </span>
                      </div>

                      <p className="mt-2 font-serif text-sm text-smartisan-text leading-relaxed whitespace-pre-wrap break-words">
                        {idea.text}
                      </p>

                      <div className="mt-3 pt-2.5 border-t border-smartisan-hairline flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/account/notes/editor?draft=${encodeURIComponent(idea.text)}`}
                          onClick={() => {
                            playMechanicalClick(900, 0.04);
                            setOpen(false);
                          }}
                          className="tap-44-y relative st-btn st-btn-sm font-sans text-smartisan-text hover:text-smartisan-ink flex items-center gap-1.5"
                        >
                          <StickyNote size={10} className="text-smartisan-gold" />
                          转为便签
                        </Link>
                        <Link
                          href={`/account/editor?draft=${encodeURIComponent(idea.text)}`}
                          onClick={() => {
                            playMechanicalClick(900, 0.04);
                            setOpen(false);
                          }}
                          className="tap-44-y relative st-btn st-btn-sm font-sans text-smartisan-muted hover:text-smartisan-ink flex items-center gap-1.5"
                        >
                          <FileText size={10} className="text-smartisan-red" />
                          转为文章
                        </Link>
                        <button
                          type="button"
                          onClick={() => void remove(idea.id)}
                          disabled={removingId === idea.id}
                          aria-label="丢弃这条胶囊"
                          title="丢弃这条胶囊"
                          className="ml-auto w-11 h-11 rounded-md text-smartisan-muted hover:text-smartisan-red flex items-center justify-center transition disabled:opacity-45"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </aside>
        </>,
        document.body
      )
        : null}
    </>
  );
}
