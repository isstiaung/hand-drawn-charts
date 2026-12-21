import { describe, expect, it } from "vitest";
import { rowOrder } from "./rowOrder";

const rows = [
  { label: "Week 10", values: [5, 1] },
  { label: "Week 2", values: [null, 9] },
  { label: "", values: [7, null] },
  { label: "Week 1", values: [5, 5] },
];

describe("rowOrder", () => {
  it("sorts by a series, blanks last either way, ties as they were", () => {
    expect(rowOrder(rows, 0, true)).toEqual([2, 0, 3, 1]);
    expect(rowOrder(rows, 0, false)).toEqual([0, 3, 2, 1]);
  });

  it("sorts by the row's total", () => {
    expect(rowOrder(rows, "total", true)).toEqual([3, 1, 2, 0]);
  });

  it("sorts labels as people number them", () => {
    expect(rowOrder(rows, "label", false)).toEqual([3, 1, 0, 2]);
  });
});
