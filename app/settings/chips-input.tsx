"use client";

import { useState, type KeyboardEvent } from "react";
import styles from "./page.module.css";

// Editable list of short words. Submits as one comma-separated field, the format parseRules() reads.
export function ChipsInput({ name, id, values, placeholder, max }: { name: string; id: string; values: string[]; placeholder: string; max: number }) {
  const [items, setItems] = useState(values);
  const [draft, setDraft] = useState("");

  const add = (raw: string) => {
    const next = raw.split(",").map((s) => s.trim().slice(0, 40)).filter(Boolean);
    setItems((cur) => {
      const out = [...cur];
      for (const s of next) if (!out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
      return out.slice(0, max);
    });
    setDraft("");
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === "Enter" || e.key === ",") && draft.trim()) { e.preventDefault(); add(draft); }
    else if (e.key === "Enter") e.preventDefault(); // Enter in the chip box never submits the form by accident
    else if (e.key === "Backspace" && !draft && items.length) setItems(items.slice(0, -1));
  };

  return (
    <div className={styles.chips}>
      <input type="hidden" name={name} value={[...items, draft.trim()].filter(Boolean).join(", ")} />
      <ul className={styles.chipList} aria-label="Current items">
        {items.map((s) => (
          <li key={s} className={styles.chip}>
            {s}
            <button type="button" onClick={() => setItems(items.filter((x) => x !== s))} aria-label={`Remove ${s}`}>×</button>
          </li>
        ))}
      </ul>
      <input id={id} className={styles.chipInput} value={draft} maxLength={40} placeholder={items.length >= max ? `Limit of ${max} reached` : placeholder}
        disabled={items.length >= max} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={() => draft.trim() && add(draft)} />
    </div>
  );
}
