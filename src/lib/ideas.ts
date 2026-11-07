import { promises as fs } from "node:fs";
import path from "node:path";
import { KvError, isKvConfigured, readKvValue, writeKvValue } from "@/lib/kv";

/**
 * 灵感胶囊存储：作者侧快速捕获，按登录账号隔离。
 *
 * 设计约束：
 * - 纯数据层，不做权限判断；鉴权由 /api/ideas 负责。
 * - 只能在服务端使用，禁止被客户端组件 import。
 * - 与歌单/AI 配置共用 Cloudflare KV REST 客户端，不引入新依赖。
 * - 本地开发未配置 KV 时回退到 `.ideas.local.json`（已 gitignore），
 *   生产环境未配置 KV 则明确返回 store_not_ready，绝不静默丢数据。
 */

if (typeof window !== "undefined") {
  throw new Error("ideas 只能在服务端使用");
}

export type IdeaTone = "gold" | "red" | "muted";

export interface Idea {
  id: string;
  text: string;
  tone: IdeaTone;
  createdAt: string;
}

/** 与前端常量保持一致：前端提前拦截，服务端进行最终校验。 */
export const IDEA_LIMITS = {
  items: 60,
  text: 280,
  id: 64,
} as const;

const IDEA_KEY_PREFIX = "ideas:v1:";
const LOCAL_FILE = ".ideas.local.json";
const IDEA_ID_RE = /^[A-Za-z0-9._:-]{1,64}$/;
const LOGIN_RE = /^[a-z0-9][a-z0-9-]*$/;

export type IdeaStorageMode = "kv" | "local" | "none";

export type IdeaErrorCode =
  | "store_not_ready"
  | "kv_read_failed"
  | "kv_write_failed"
  | "local_io_failed"
  | "data_corrupt";

export class IdeaError extends Error {
  readonly code: IdeaErrorCode;

  constructor(code: IdeaErrorCode, message: string) {
    super(message);
    this.name = "IdeaError";
    this.code = code;
  }
}

/** KV 就绪即 kv；本地开发允许文件兜底；生产环境缺少 KV 视为不可用。 */
export function ideaStorageMode(): IdeaStorageMode {
  if (isKvConfigured()) return "kv";
  if (process.env.NODE_ENV !== "production") return "local";
  return "none";
}

/* ------------------------------ 校验 ------------------------------ */

function readTone(value: unknown): IdeaTone {
  return value === "red" || value === "muted" ? value : "gold";
}

export type IdeaValidationResult =
  | { ok: true; ideas: Idea[] }
  | { ok: false; message: string };

/** 校验并归一化提交数据；返回带详细下标的中文错误，供接口直接回传。 */
export function validateIdeaInput(input: unknown): IdeaValidationResult {
  if (!Array.isArray(input)) {
    return { ok: false, message: "ideas 必须是数组" };
  }
  if (input.length === 0) {
    return { ok: false, message: "ideas 不能为空" };
  }
  if (input.length > IDEA_LIMITS.items) {
    return { ok: false, message: `单次最多提交 ${IDEA_LIMITS.items} 条胶囊` };
  }

  const ideas: Idea[] = [];
  const seen = new Set<string>();

  for (const [index, raw] of input.entries()) {
    const label = `第 ${index + 1} 条胶囊`;
    if (!raw || typeof raw !== "object") {
      return { ok: false, message: `${label}格式不正确` };
    }
    const item = raw as Record<string, unknown>;

    const id = typeof item.id === "string" ? item.id.trim() : "";
    if (!IDEA_ID_RE.test(id)) {
      return { ok: false, message: `${label}的 ID 不合法` };
    }

    const text = typeof item.text === "string" ? item.text.trim() : "";
    if (!text) return { ok: false, message: `${label}内容为空` };
    if (text.length > IDEA_LIMITS.text) {
      return { ok: false, message: `${label}超过 ${IDEA_LIMITS.text} 字上限` };
    }

    const createdAt = typeof item.createdAt === "string" ? item.createdAt : "";
    const time = new Date(createdAt);
    if (Number.isNaN(time.getTime())) {
      return { ok: false, message: `${label}的时间格式不正确` };
    }

    // 同一次提交里出现重复 ID 时只保留第一条，保证迁移幂等
    if (seen.has(id)) continue;
    seen.add(id);
    ideas.push({ id, text, tone: readTone(item.tone), createdAt: time.toISOString() });
  }

  return { ok: true, ideas };
}

/* ------------------------------ 内部工具 ------------------------------ */

function ideaStorageKey(login: string): string {
  const value = login.trim().toLowerCase();
  if (!LOGIN_RE.test(value)) {
    throw new IdeaError("data_corrupt", "登录名不合法，无法定位胶囊数据");
  }
  return `${IDEA_KEY_PREFIX}${value}`;
}

function sortIdeas(ideas: Idea[]): Idea[] {
  return [...ideas].sort((a, b) => {
    const byTime = b.createdAt.localeCompare(a.createdAt);
    return byTime !== 0 ? byTime : a.id.localeCompare(b.id);
  });
}

/** 读取时逐条容错：坏数据只丢弃单条，不让整份胶囊变成空列表。 */
function normalizeIdea(raw: unknown): Idea | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === "string" ? item.id.trim() : "";
  if (!IDEA_ID_RE.test(id)) return null;
  const text = typeof item.text === "string" ? item.text.trim() : "";
  if (!text || text.length > IDEA_LIMITS.text) return null;
  const createdAt = typeof item.createdAt === "string" ? item.createdAt : "";
  const time = new Date(createdAt);
  if (Number.isNaN(time.getTime())) return null;
  return { id, text, tone: readTone(item.tone), createdAt: time.toISOString() };
}

function normalizeList(input: unknown): Idea[] {
  if (!Array.isArray(input)) return [];
  const ideas: Idea[] = [];
  const seen = new Set<string>();
  for (const raw of input.slice(0, IDEA_LIMITS.items)) {
    const idea = normalizeIdea(raw);
    if (!idea || seen.has(idea.id)) continue;
    seen.add(idea.id);
    ideas.push(idea);
  }
  return sortIdeas(ideas);
}

/** 把通用 KV 层错误码映射为胶囊错误码，保持路由层契约统一。 */
function mapKvError(error: unknown, fallback: IdeaErrorCode): never {
  if (error instanceof KvError) throw new IdeaError(error.code, error.message);
  if (error instanceof IdeaError) throw error;
  throw new IdeaError(fallback, "胶囊存储访问失败");
}

interface StoredPayload {
  version: 1;
  login: string;
  updatedAt: string;
  ideas: Idea[];
}

function parsePayload(raw: string): Idea[] {
  let parsed: StoredPayload;
  try {
    parsed = JSON.parse(raw) as StoredPayload;
  } catch {
    throw new IdeaError("data_corrupt", "胶囊数据无法解析");
  }
  if (!parsed || !Array.isArray(parsed.ideas)) {
    throw new IdeaError("data_corrupt", "胶囊数据格式不正确");
  }
  return normalizeList(parsed.ideas);
}

interface LocalFile {
  version: 1;
  users: Record<string, Idea[]>;
}

function localFilePath(): string {
  return path.join(process.cwd(), LOCAL_FILE);
}

async function readLocalFile(): Promise<LocalFile> {
  try {
    const raw = await fs.readFile(localFilePath(), "utf8");
    const parsed = JSON.parse(raw) as LocalFile;
    if (!parsed || typeof parsed !== "object" || !parsed.users) {
      throw new IdeaError("data_corrupt", "本地胶囊文件格式不正确");
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return { version: 1, users: {} };
    }
    if (error instanceof IdeaError) throw error;
    throw new IdeaError("local_io_failed", "本地胶囊文件读取失败");
  }
}

async function writeLocalFile(file: LocalFile): Promise<void> {
  try {
    await fs.writeFile(localFilePath(), JSON.stringify(file), {
      encoding: "utf8",
      mode: 0o600,
    });
  } catch {
    throw new IdeaError("local_io_failed", "本地胶囊文件写入失败");
  }
}

/* ------------------------------ 对外读写 ------------------------------ */

export async function loadIdeas(login: string): Promise<Idea[]> {
  const mode = ideaStorageMode();

  if (mode === "kv") {
    try {
      const raw = await readKvValue(ideaStorageKey(login));
      return raw ? parsePayload(raw) : [];
    } catch (error) {
      mapKvError(error, "kv_read_failed");
    }
  }

  if (mode === "local") {
    const file = await readLocalFile();
    return normalizeList(file.users[login.trim().toLowerCase()] ?? []);
  }

  throw new IdeaError("store_not_ready", "胶囊存储未配置");
}

async function writeIdeas(login: string, ideas: Idea[]): Promise<void> {
  const mode = ideaStorageMode();

  if (mode === "kv") {
    const payload: StoredPayload = {
      version: 1,
      login: login.trim().toLowerCase(),
      updatedAt: new Date().toISOString(),
      ideas,
    };
    try {
      await writeKvValue(ideaStorageKey(login), JSON.stringify(payload));
      return;
    } catch (error) {
      mapKvError(error, "kv_write_failed");
    }
  }

  if (mode === "local") {
    const file = await readLocalFile();
    file.users[login.trim().toLowerCase()] = ideas;
    await writeLocalFile(file);
    return;
  }

  throw new IdeaError("store_not_ready", "胶囊存储未配置");
}

/**
 * 按 ID 合并写入（幂等）：本地旧数据迁移与新增条目共用同一入口。
 * 同 ID 以本次提交为准；按创建时间倒序后截断到上限。
 */
export async function mergeIdeas(login: string, incoming: Idea[]): Promise<Idea[]> {
  const existing = await loadIdeas(login);
  const incomingIds = new Set(incoming.map((idea) => idea.id));
  const merged = sortIdeas([
    ...incoming,
    ...existing.filter((idea) => !incomingIds.has(idea.id)),
  ]).slice(0, IDEA_LIMITS.items);
  await writeIdeas(login, merged);
  return merged;
}

/** 删除指定胶囊；ID 不存在时视为已删除，保持幂等。 */
export async function removeIdea(login: string, id: string): Promise<Idea[]> {
  const existing = await loadIdeas(login);
  const next = existing.filter((idea) => idea.id !== id);
  if (next.length === existing.length) return existing;
  await writeIdeas(login, next);
  return next;
}
