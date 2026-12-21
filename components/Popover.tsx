"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * A button that opens a panel below it. The panel stays mounted while
 * closed (hidden), so a flow inside it, like restoring a backup, keeps
 * its state. Escape, or a press outside, closes it.
 */
export default function Popover({
  label,
  buttonClassName,
  panelClassName,
  disabled,
  children,
}: {
  label: React.ReactNode;
  buttonClassName: string;
  panelClassName: string;
  disabled?: boolean;
  /** Given a close function, for choices that are done with the panel */
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className={buttonClassName}
      >
        {label}
      </button>
      <div id={panelId} hidden={!open} className={panelClassName}>
        {children(() => setOpen(false))}
      </div>
    </div>
  );
}
