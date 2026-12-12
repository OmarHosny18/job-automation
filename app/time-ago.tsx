"use client";

import { useEffect, useState } from "react";
import { ago } from "./format";

// Relative time that keeps itself current ("3 minutes ago" → "4 minutes ago").
export function TimeAgo({ iso }: { iso: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const date = new Date(iso);
  return (
    <time dateTime={iso} title={date.toLocaleString("en-GB")} suppressHydrationWarning>
      {ago(date, now)}
    </time>
  );
}
