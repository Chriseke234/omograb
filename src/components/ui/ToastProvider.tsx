"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckIcon, CloseIcon, InfoIcon } from "@/components/icons/Icons";

type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  pushToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => {
        dismiss(id);
      }, 3600);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-5 right-4 left-4 md:left-auto z-50 flex flex-col gap-2 max-w-sm md:w-[340px] pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={[
              "animate-toast pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 border-2 border-[var(--border-color)] shadow-[4px_4px_0_#111111] rounded-[4px] text-sm font-semibold",
              toast.tone === "success"
                ? "bg-[var(--accent-lime)] text-[var(--ink-primary)]"
                : toast.tone === "error"
                  ? "bg-[var(--accent-vermilion)] text-white"
                  : "bg-[var(--bg-surface)] text-[var(--ink-primary)]",
            ].join(" ")}
          >
            <span className="flex items-center gap-2 min-w-0">
              {toast.tone === "success" ? (
                <CheckIcon size={16} className="shrink-0" />
              ) : (
                <InfoIcon size={16} className="shrink-0" />
              )}
              <span className="truncate">{toast.message}</span>
            </span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 shrink-0 cursor-pointer hover:opacity-75"
            >
              <CloseIcon size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
