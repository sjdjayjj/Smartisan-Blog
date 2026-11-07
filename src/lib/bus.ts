"use client";

/** 极简事件总线：让服务端组件里的按钮也能触发全局弹窗 / Toast。 */

export const OPEN_NOTE_EVENT = "smartisan:open-note";
export const TOAST_EVENT = "smartisan:toast";
export const TOAST_ERROR_EVENT = "smartisan:toast:error";

export function openNoteModal(slug?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<string | undefined>(OPEN_NOTE_EVENT, { detail: slug })
  );
}

export function showToast(message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(TOAST_EVENT, { detail: message }));
}

/** 失败提示：与成功 Toast 共用堆叠动画，但使用红色图标与描边。 */
export function showToastError(message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(TOAST_ERROR_EVENT, { detail: message }));
}
