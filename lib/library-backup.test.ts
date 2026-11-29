// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  BACKED_UP_STORAGE_KEY,
  BACKUP_STALE_MS,
  markBackedUp,
  needsBackup,
  syncBackedUp,
  useBackedUp,
  type SavedChart,
} from "./library";
import { defaultSnapshot } from "./store";

const chart = (updatedAt: number, title = "Mine"): SavedChart => ({
  id: title,
  updatedAt,
  chart: { ...defaultSnapshot, title },
});
const sample: SavedChart = { id: "s", updatedAt: 5, chart: defaultSnapshot };
const DAY = 24 * 60 * 60 * 1000;

describe("the backup reminder", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useBackedUp.setState({ at: null });
  });

  it("asks for a first backup once a chart is the person's own", () => {
    expect(needsBackup([], null)).toBe(false);
    // The untouched sample isn't worth a reminder
    expect(needsBackup([sample], null)).toBe(false);
    expect(needsBackup([sample, chart(10)], null)).toBe(true);
  });

  it("stays quiet for a week after a backup, then asks again if anything changed", () => {
    const at = 1_000 * DAY;
    const changed = [chart(at + DAY)];
    expect(needsBackup(changed, at, at + 2 * DAY)).toBe(false);
    expect(needsBackup(changed, at, at + BACKUP_STALE_MS)).toBe(true);
    // Nothing changed since: nothing to back up
    expect(needsBackup([chart(at - DAY)], at, at + 30 * DAY)).toBe(false);
  });

  it("remembers the backup in this browser, and reads another tab's", () => {
    markBackedUp(1234);
    expect(useBackedUp.getState().at).toBe(1234);
    expect(window.localStorage.getItem(BACKED_UP_STORAGE_KEY)).toBe("1234");
    window.localStorage.setItem(BACKED_UP_STORAGE_KEY, "5678");
    syncBackedUp();
    expect(useBackedUp.getState().at).toBe(5678);
    window.localStorage.setItem(BACKED_UP_STORAGE_KEY, "nonsense");
    syncBackedUp();
    expect(useBackedUp.getState().at).toBe(null);
  });
});
