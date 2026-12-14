import { test } from "node:test";
import assert from "node:assert/strict";

import {
  encodeRepoPath,
  isPostFileName,
  isValidSlug,
  postFileNames,
  postSlugFromFileName,
} from "../src/lib/post-source.ts";
import { parseProofreadResult, parseTagsResult } from "../src/lib/ai-parse.ts";
import { diffText } from "../src/lib/text-diff.ts";

// 纯逻辑回归测试（2026-12-14 补）：只覆盖无副作用的解析/校验函数，
// 用 Node 内置 test runner + 类型剥离运行，不引入新依赖。

test("isValidSlug: 合法与非法形态", () => {
  assert.equal(isValidSlug("hello-world_2"), true);
  assert.equal(isValidSlug("_example"), true);
  assert.equal(isValidSlug(""), false);
  assert.equal(isValidSlug("../etc/passwd"), false);
  assert.equal(isValidSlug("a/b"), false);
  assert.equal(isValidSlug("中文 slug"), false);
  assert.equal(isValidSlug("a".repeat(82)), false);
});

test("postFileNames / isPostFileName / postSlugFromFileName", () => {
  assert.deepEqual(postFileNames("x"), ["x.mdoc", "x.md"]);
  assert.equal(isPostFileName("a.mdoc"), true);
  assert.equal(isPostFileName("a.MD"), true);
  assert.equal(isPostFileName("a.txt"), false);
  assert.equal(postSlugFromFileName("a.mdoc"), "a");
  assert.equal(postSlugFromFileName("a.md"), "a");
});

test("encodeRepoPath: 逐段编码并去掉空段", () => {
  assert.equal(encodeRepoPath("src/content/posts"), "src/content/posts");
  assert.equal(encodeRepoPath("/a b//c/"), "a%20b/c");
});

test("parseProofreadResult: 代码块包裹与偏移反查", () => {
  const source = "今天天气很好，我们去公园玩。";
  const raw =
    "```json\n" +
    JSON.stringify([
      {
        quote: "公园",
        start: 999,
        end: 1001,
        type: "错别字",
        suggestion: "花园",
        reason: "示例",
      },
    ]) +
    "\n```";
  const result = parseProofreadResult(raw, source);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.issues.length, 1);
    assert.equal(result.issues[0].located, true);
    assert.equal(source.slice(result.issues[0].start, result.issues[0].end), "公园");
  }
});

test("parseProofreadResult: 非 JSON 明确失败，空数组是合法的无问题", () => {
  assert.deepEqual(parseProofreadResult("没有问题", "原文"), { ok: false });
  assert.deepEqual(parseProofreadResult("[]", "原文"), { ok: true, issues: [] });
});

test("parseTagsResult: 去重、截断与失败降级", () => {
  const ok = parseTagsResult(
    '{"tags":[" 设计 ","设计","排版"],"description":" 一段描述 "}'
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.result.tags, ["设计", "排版"]);
    assert.equal(ok.result.description, "一段描述");
  }
  assert.deepEqual(parseTagsResult("不是 JSON"), { ok: false });
  assert.deepEqual(parseTagsResult('{"tags":[],"description":""}'), { ok: false });
});

test("diffText: 相同文本全 same，改动可还原", () => {
  assert.deepEqual(diffText("你好世界", "你好世界"), [
    { type: "same", text: "你好世界" },
  ]);
  const segments = diffText("今天去公园玩", "今天去花园玩耍");
  const before = segments
    .filter((s) => s.type !== "add")
    .map((s) => s.text)
    .join("");
  const after = segments
    .filter((s) => s.type !== "remove")
    .map((s) => s.text)
    .join("");
  assert.equal(before, "今天去公园玩");
  assert.equal(after, "今天去花园玩耍");
});
