"use client";

import { useEffect, useRef } from "react";

// Native <dialog>: focus trap, Esc-to-close and backdrop come for free.
export function Modal({
  open,
  onClose,
  children,
  className = "",
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return <dialog
    ref={ref}
    className={`aura-modal ${className}`.trim()}
    aria-labelledby={labelledBy}
    onCancel={(event) => {
      event.preventDefault();
      onClose();
    }}
    onClick={(event) => {
      if (event.target === ref.current) onClose();
    }}
  >
    <div className="aura-modal-body">{children}</div>
  </dialog>;
}
