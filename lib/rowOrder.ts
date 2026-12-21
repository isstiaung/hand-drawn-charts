import type { DataRow, SortKey } from "./types";

/**
 * The rows' indexes in sorted order. Rows with no value to sort by go last
 * either way, and equal rows keep their order.
 */
export function rowOrder(
  rows: DataRow[],
  by: SortKey,
  descending: boolean
): number[] {
  const key = (row: DataRow): number | string | null => {
    if (by === "label") return row.label.trim() || null;
    if (by !== "total") return row.values[by] ?? null;
    const present = row.values.filter((v): v is number => v !== null);
    return present.length ? present.reduce((a, b) => a + b, 0) : null;
  };
  const keys = rows.map(key);
  return rows
    .map((_, i) => i)
    .sort((a, b) => {
      const [x, y] = [keys[a], keys[b]];
      if (x === null || y === null)
        return Number(x === null) - Number(y === null);
      const order =
        typeof x === "string" || typeof y === "string"
          ? // "Week 2" before "Week 10"
            String(x).localeCompare(String(y), undefined, { numeric: true })
          : x - y;
      return descending ? -order : order;
    });
}
