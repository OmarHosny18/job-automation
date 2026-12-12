// Mirrors the CHECK constraint on jobs.status in db/schema.sql.
export const STATUSES = ["new", "saved", "applied", "replied", "rejected"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  new: "New",
  saved: "Saved",
  applied: "Applied",
  replied: "Replied",
  rejected: "Rejected",
};
