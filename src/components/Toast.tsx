"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck } from "lucide-react";
import { TOAST_ERROR_EVENT, TOAST_EVENT } from "@/lib/bus";

export default function Toast() {
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const show = (detail: string, error: boolean) => {
      setMessage(detail);
      setIsError(error);
      setVisible(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setVisible(false), error ? 3600 : 2400);
    };
    const onToast = (event: Event) => show((event as CustomEvent<string>).detail, false);
    const onToastError = (event: Event) => show((event as CustomEvent<string>).detail, true);
    window.addEventListener(TOAST_EVENT, onToast);
    window.addEventListener(TOAST_ERROR_EVENT, onToastError);
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      window.removeEventListener(TOAST_ERROR_EVENT, onToastError);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <div
      aria-live={isError ? "assertive" : "polite"}
      className={`fixed safe-toast z-[60] max-w-[calc(100vw-2rem)] bg-smartisan-surface border text-smartisan-ink px-4 py-3 rounded-xl shadow-2xl font-mono text-xs flex items-center gap-2 transition-all duration-300 ${
        isError ? "border-smartisan-red/50" : "border-smartisan-gold/40"
      } ${visible ? "translate-y-0 opacity-100" : "translate-y-24 opacity-0 pointer-events-none"}`}
    >
      {isError ? (
        <span className="w-2 h-2 rounded-full bg-smartisan-red shrink-0" aria-hidden="true" />
      ) : (
        <CircleCheck size={14} className="text-smartisan-gold shrink-0" />
      )}
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}
