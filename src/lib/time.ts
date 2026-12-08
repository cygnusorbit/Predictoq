/** ISO 8601 (any offset) -> MySQL DATETIME text in UTC, "YYYY-MM-DD HH:MM:SS". */
export function toDbTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid time: ${iso}`);
  return d.toISOString().slice(0, 19).replace("T", " ");
}

/** MySQL DATETIME text (UTC) -> ISO 8601 with Z. */
export function fromDbTime(db: string): string {
  return new Date(`${db.replace(" ", "T")}Z`).toISOString();
}
