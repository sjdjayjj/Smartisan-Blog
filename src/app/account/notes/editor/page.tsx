import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import AccountHeader from "@/components/account/AccountHeader";
import NoteEditor from "@/components/account/NoteEditor";
import Toast from "@/components/Toast";
import SoundEffects from "@/components/SoundEffects";
import { getSession, isAdmin } from "@/lib/auth";
import { loadNoteDraft } from "@/lib/notes";

export const instant = false;

export default async function NoteEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string; draft?: string }>;
}) {
  // 会话过期判断依赖当前时间，声明为请求时渲染，避免预渲染阶段的 Date.now() 告警
  await connection();

  const user = await getSession();
  if (!user) redirect("/login");
  if (!isAdmin(user)) redirect("/login?error=not_allowed");

  const { slug, draft: draftText } = await searchParams;
  const draft = slug ? await loadNoteDraft(slug) : null;
  if (slug && !draft) notFound();

  return (
    <main className="min-h-screen flex flex-col">
      <AccountHeader user={user} />
      <SoundEffects />
      <div className="flex-1">
        {/* 同一路由只改 query 时 React 会复用组件实例，useState 不会重置，
            导致点另一条便签仍显示上一条的内容；用 slug 作为 key 强制重新挂载。 */}
        <NoteEditor key={slug ?? "new"} initial={draft} initialDraft={draftText ?? null} />
      </div>
      <footer className="border-t border-smartisan-hairline bg-smartisan-sunken py-6 text-center font-mono text-[10px] text-smartisan-faint">
        SMARTISAN STUDIO · INSTANT NOTES
      </footer>
      <Toast />
    </main>
  );
}
