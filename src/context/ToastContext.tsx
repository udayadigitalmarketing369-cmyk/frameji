"use client";

import React, { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from "lucide-react";
import styles from "./ToastContext.module.css";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastOptions {
  title?: string;
  message: string;
  type?: ToastType;
  duration?: number;
}

export interface ToastItem {
  id: string;
  message: string;
  title?: string;
  type: ToastType;
}

export interface DialogOptions {
  title: string;
  message: string;
  type?: ToastType;
  confirmText?: string;
  cancelText?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface ToastContextType {
  showToast: (
    messageOrOptions: string | ToastOptions,
    type?: ToastType,
    duration?: number
  ) => void;
  showDialog: (options: DialogOptions) => void;
  closeDialog: () => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<DialogOptions | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      messageOrOptions: string | ToastOptions,
      type: ToastType = "info",
      duration = 3500
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      let message = "";
      let toastType = type;
      let toastDuration = duration;
      let title: string | undefined = undefined;

      if (typeof messageOrOptions === "object") {
        message = messageOrOptions.message;
        title = messageOrOptions.title;
        if (messageOrOptions.type) toastType = messageOrOptions.type;
        if (messageOrOptions.duration) toastDuration = messageOrOptions.duration;
      } else {
        message = messageOrOptions;
      }

      const newToast: ToastItem = { id, message, title, type: toastType };

      setToasts((prev) => [...prev.slice(-3), newToast]); // keep at most 4 toasts

      if (toastDuration > 0) {
        setTimeout(() => {
          dismissToast(id);
        }, toastDuration);
      }
    },
    [dismissToast]
  );

  const showDialog = useCallback((options: DialogOptions) => {
    setDialog(options);
  }, []);

  const closeDialog = useCallback(() => {
    setDialog(null);
  }, []);

  const handleConfirm = () => {
    const cb = dialog?.onConfirm;
    setDialog(null);
    if (cb) cb();
  };

  const handleCancel = () => {
    const cb = dialog?.onCancel;
    setDialog(null);
    if (cb) cb();
  };

  const renderToastIcon = (type: ToastType) => {
    switch (type) {
      case "success":
        return <CheckCircle2 size={19} strokeWidth={2.2} />;
      case "error":
        return <AlertCircle size={19} strokeWidth={2.2} />;
      case "warning":
        return <AlertTriangle size={19} strokeWidth={2.2} />;
      case "info":
      default:
        return <Info size={19} strokeWidth={2.2} />;
    }
  };

  const renderDialogIcon = (type: ToastType = "info") => {
    switch (type) {
      case "success":
        return <CheckCircle2 size={32} strokeWidth={2.2} />;
      case "error":
        return <AlertCircle size={32} strokeWidth={2.2} />;
      case "warning":
        return <AlertTriangle size={32} strokeWidth={2.2} />;
      case "info":
      default:
        return <Info size={32} strokeWidth={2.2} />;
    }
  };

  const getToastTypeClass = (type: ToastType) => {
    switch (type) {
      case "success":
        return styles.toastSuccess;
      case "error":
        return styles.toastError;
      case "warning":
        return styles.toastWarning;
      case "info":
      default:
        return styles.toastInfo;
    }
  };

  const getDialogIconClass = (type: ToastType = "info") => {
    switch (type) {
      case "success":
        return styles.dialogIconSuccess;
      case "error":
        return styles.dialogIconError;
      case "warning":
        return styles.dialogIconWarning;
      case "info":
      default:
        return styles.dialogIconInfo;
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, showDialog, closeDialog, dismissToast }}>
      {children}

      {/* Floating Toast notifications */}
      {toasts.length > 0 && (
        <div className={styles.toastContainer} aria-live="polite">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`${styles.toastItem} ${getToastTypeClass(toast.type)}`}
              role="status"
            >
              <div className={styles.toastIconWrapper}>{renderToastIcon(toast.type)}</div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                {toast.title && <strong style={{ fontSize: "13px", marginBottom: "2px" }}>{toast.title}</strong>}
                <div className={styles.toastMessage}>{toast.message}</div>
              </div>
              <button
                className={styles.toastCloseBtn}
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Dialog Modal */}
      {dialog && (
        <div className={styles.dialogOverlay} onClick={handleCancel}>
          <div className={styles.dialogCard} onClick={(e) => e.stopPropagation()}>
            <div className={`${styles.dialogIconContainer} ${getDialogIconClass(dialog.type)}`}>
              {renderDialogIcon(dialog.type)}
            </div>
            <h3 className={styles.dialogTitle}>{dialog.title}</h3>
            <p className={styles.dialogMessage}>{dialog.message}</p>
            <div className={styles.dialogActions}>
              {(dialog.cancelText || dialog.cancelLabel) && (
                <button
                  type="button"
                  className={styles.dialogButtonSecondary}
                  onClick={handleCancel}
                >
                  {dialog.cancelLabel || dialog.cancelText}
                </button>
              )}
              <button
                type="button"
                className={styles.dialogButtonPrimary}
                onClick={handleConfirm}
                style={dialog.isDestructive ? { backgroundColor: "#dc2626", color: "#ffffff" } : undefined}
              >
                {dialog.confirmLabel || dialog.confirmText || "OK"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextType {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
