import { useEffect } from "preact/hooks";

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

interface ConfirmDialogProps {
  dialog: ConfirmDialogState;
  onClose: () => void;
}

export function ConfirmDialog({ dialog, onClose }: ConfirmDialogProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      class="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmDialogTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="sheet-card confirm-card">
        <div class="sheet-header">
          <h3 id="confirmDialogTitle">{dialog.title}</h3>
          <button type="button" class="icon-circle-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <p class="settings-sub" style={{ fontSize: "13.5px", color: "var(--text)" }}>
          {dialog.message}
        </p>

        <div class="sheet-footer">
          <button type="button" class="btn btn-outline btn-sm" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            class={`btn ${dialog.danger ? "btn-danger" : "btn-primary"} btn-sm`}
            onClick={() => {
              const action = dialog.onConfirm;
              onClose();
              action();
            }}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
