"use client";

import { useEffect, useRef, useState } from "react";

const show = (value: number | null) => (value === null ? "" : String(value));

/**
 * An option that's a number, or blank for none. Keeps its raw text while
 * focused, like a data cell. Only leaving it blank clears the option, so
 * clearing it to type a new value keeps what goes with it (a target's
 * label and shape), and a half-typed "-" or "5e" (which a number input
 * reports as blank) changes nothing.
 */
export default function OptionalNumber({
  id,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  value: number | null;
  placeholder: string;
  onChange: (value: number | null) => void;
}) {
  const [text, setText] = useState(show(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(show(value));
  }, [value]);

  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      placeholder={placeholder}
      value={text}
      className="input input-sm w-full"
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={(e) => {
        focused.current = false;
        const input = e.currentTarget;
        if (input.value.trim() === "" && !input.validity.badInput) {
          // Tabbing through an empty field writes nothing
          if (value !== null) onChange(null);
          setText("");
        } else {
          setText(show(value));
        }
      }}
      onChange={(e) => {
        setText(e.target.value);
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed)) onChange(parsed);
      }}
    />
  );
}
