// @vitest-environment jsdom
import { afterEach, describe, it, expect } from "vitest";
import { chartStorage, useStorageStatus } from "./storage";

const realLocalStorage = Object.getOwnPropertyDescriptor(
  window,
  "localStorage"
)!;

function blockLocalStorage() {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("The operation is insecure.", "SecurityError");
    },
  });
}

afterEach(() => {
  Object.defineProperty(window, "localStorage", realLocalStorage);
  useStorageStatus.setState({ status: "saving" });
  localStorage.clear();
});

describe("chart storage", () => {
  it("saves to localStorage when the browser allows it", () => {
    const storage = chartStorage();
    storage.setItem("k", "v");
    expect(localStorage.getItem("k")).toBe("v");
    expect(useStorageStatus.getState().status).toBe("saving");
  });

  it("falls back to memory, and says so, when site data is blocked", () => {
    blockLocalStorage();
    const storage = chartStorage();
    expect(useStorageStatus.getState().status).toBe("unsaved");
    storage.setItem("k", "v");
    expect(storage.getItem("k")).toBe("v");
  });

  it("goes unsaved when a write fails, and back when one succeeds", () => {
    const storage = chartStorage();
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    try {
      expect(() => storage.setItem("k", "big")).not.toThrow();
      expect(useStorageStatus.getState().status).toBe("unsaved");
    } finally {
      Storage.prototype.setItem = setItem;
    }
    storage.setItem("k", "small");
    expect(useStorageStatus.getState().status).toBe("saving");
  });
});
