"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";

export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  notify: (message: string, type?: ToastType) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  notify: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
  warning: () => {},
});

const TOAST_STYLES: Record<
  ToastType,
  { bg: string; border: string; text: string; icon: React.ReactNode }
> = {
  success: {
    bg: "bg-[var(--color-foret-light)]",
    border: "border-[var(--color-foret)]/30",
    text: "text-[var(--color-foret-dark)]",
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-foret)]" />,
  },
  error: {
    bg: "bg-red-50",
    border: "border-red-300",
    text: "text-red-900",
    icon: <XCircle className="h-4 w-4 shrink-0 text-red-600" />,
  },
  warning: {
    bg: "bg-[var(--color-ambre-light)]",
    border: "border-[var(--color-ambre)]/40",
    text: "text-[#8A4F10]",
    icon: (
      <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--color-ambre)]" />
    ),
  },
  info: {
    bg: "bg-[var(--color-eau-light)]",
    border: "border-[var(--color-eau)]/35",
    text: "text-[#145D73]",
    icon: <Info className="h-4 w-4 shrink-0 text-[var(--color-eau)]" />,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, type: ToastType = "info") => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      notify,
      success: (message) => notify(message, "success"),
      error: (message) => notify(message, "error"),
      info: (message) => notify(message, "info"),
      warning: (message) => notify(message, "warning"),
    }),
    [notify],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-3 bottom-20 left-3 z-[60] flex flex-col items-end gap-2 sm:right-5 sm:bottom-5 sm:left-auto sm:max-w-sm"
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.type];
          return (
            <div
              key={toast.id}
              role={toast.type === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-md ${style.bg} ${style.border} ${style.text}`}
            >
              <span className="mt-0.5">{style.icon}</span>
              <p className="flex-1 leading-snug font-medium">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Fermer la notification"
                className="rounded-lg p-0.5 opacity-70 transition-opacity hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

export function ToastBanner({
  type = "info",
  message,
  onClose,
  className = "",
}: {
  type?: ToastType;
  message: string;
  onClose?: () => void;
  className?: string;
}) {
  const style = TOAST_STYLES[type];
  return (
    <div
      role={type === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${style.bg} ${style.border} ${style.text} ${className}`}
    >
      <span className="mt-0.5">{style.icon}</span>
      <p className="flex-1 leading-snug font-medium">{message}</p>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le message"
          className="rounded-lg p-0.5 opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
