import { describe, it, expect } from "vitest";
import { parseCsvText, parseNumber } from "./csv";

describe("parseCsvText", () => {
  it("parses labels, series names, and numeric data", () => {
    const result = parseCsvText("Name,Plan,Reality\nAlan,10,20\nChris,30,40");
    expect(result.labels).toEqual(["Alan", "Chris"]);
    expect(result.seriesNames).toEqual(["Plan", "Reality"]);
    expect(result.data).toEqual([
      [10, 20],
      [30, 40],
    ]);
  });

  it("parses negative and decimal values", () => {
    const result = parseCsvText("Name,Delta\nQ1,-5.5\nQ2,3.25");
    expect(result.data).toEqual([[-5.5], [3.25]]);
  });

  it("leaves a non-numeric cell empty (no value), not 0", () => {
    const result = parseCsvText("Name,Value\nA,abc\nB,12\nC,N/A");
    expect(result.data).toEqual([[null], [12], [null]]);
  });

  it("leaves missing and blank cells empty, not 0", () => {
    const result = parseCsvText("Name,X,Y\nA,1\nB,2,3\nC,,4");
    expect(result.data).toEqual([
      [1, null],
      [2, 3],
      [null, 4],
    ]);
  });

  it("keeps duplicate row labels", () => {
    const result = parseCsvText("Name,Value\nSame,1\nSame,2");
    expect(result.labels).toEqual(["Same", "Same"]);
    expect(result.data).toEqual([[1], [2]]);
  });

  it("skips empty lines", () => {
    const result = parseCsvText("Name,Value\nA,1\n\nB,2\n");
    expect(result.labels).toEqual(["A", "B"]);
  });

  it("throws on empty input", () => {
    expect(() => parseCsvText("")).toThrow("No data rows found");
    expect(() => parseCsvText("Name,Value")).toThrow("No data rows found");
  });

  it("throws when there are fewer than 2 columns", () => {
    expect(() => parseCsvText("Name\nA\nB")).toThrow("Need at least 2 columns");
  });

  it("reads quoted values with thousands separators and currency", () => {
    const result = parseCsvText(
      'Region,Revenue\nNorth,"1,500,000"\nSouth,"$1,200"'
    );
    expect(result.data).toEqual([[1500000], [1200]]);
  });

  it("parses tab-separated cells pasted from a spreadsheet", () => {
    const result = parseCsvText(
      "Region\tRevenue\tCosts\r\nNorth\t1,500\t900\r\nSouth\t1,200\t1,100\r\n"
    );
    expect(result.seriesNames).toEqual(["Revenue", "Costs"]);
    expect(result.labels).toEqual(["North", "South"]);
    expect(result.data).toEqual([
      [1500, 900],
      [1200, 1100],
    ]);
  });

  it("trims header whitespace", () => {
    expect(parseCsvText("Name , Value \nA,1").seriesNames).toEqual(["Value"]);
  });

  it("reads a European export: semicolons, and commas as decimal points", () => {
    const result = parseCsvText(
      "Month;Sales;Costs\nJan;1,5;1.234,56\nFeb;12,50;1.234\nMar;1,234;-0,5"
    );
    expect(result.data).toEqual([
      [1.5, 1234.56],
      [12.5, 1234],
      [1.234, -0.5],
    ]);
    expect(result.remarks).toEqual([
      "Commas were read as decimal points: 1,5 is 1.5.",
    ]);
  });

  it("splits by semicolons even without a header to show them", () => {
    const result = parseCsvText("Jan;1,5\nFeb;2,25");
    expect(result.labels).toEqual(["Jan", "Feb"]);
    expect(result.data).toEqual([[1.5], [2.25]]);
  });

  it("takes an unclear comma as thousands, unless the file shows otherwise", () => {
    const value = (cells: string) =>
      parseCsvText(`Name\tValue\n${cells}`).data.map(([v]) => v);
    expect(value("A\t1,234\nB\t5,678")).toEqual([1234, 5678]);
    expect(value("A\t1,234\nB\t0,5")).toEqual([1.234, 0.5]);
    // A date's dots say nothing about the commas
    expect(value("A\t1,234\nB\t01.02.2024")).toEqual([1234, null]);
    // Both kinds: each cell is read for what it plainly is
    expect(value("A\t1,234\nB\t0,5\nC\t2.75")).toEqual([1234, 0.5, 2.75]);
  });

  it("keeps the first row when there's no header, and says so", () => {
    const result = parseCsvText("Jan,10\nFeb,20\nMar,30");
    expect(result.labels).toEqual(["Jan", "Feb", "Mar"]);
    expect(result.seriesNames).toEqual(["Series 1"]);
    expect(result.data).toEqual([[10], [20], [30]]);
    expect(result.remarks).toEqual([
      "There was no header row, so the series need names.",
    ]);
  });

  it("knows years, and numbers under a blank corner, for headers", () => {
    const years = parseCsvText("Country,2023,2024\nIndia,1,2");
    expect(years.seriesNames).toEqual(["2023", "2024"]);
    expect(years.labels).toEqual(["India"]);
    expect(parseCsvText(",10,20\nA,1,2").seriesNames).toEqual(["10", "20"]);
  });

  it("says which cells it couldn't read, but not which were blank", () => {
    expect(parseCsvText("Name,A,B\nx,1,\ny,n/a,-\nz,soon,5m").remarks).toEqual([
      "2 cells weren't numbers, so they're empty, such as \"soon\".",
    ]);
    expect(parseCsvText("Name,A\nx,1\ny,tbc").remarks).toEqual([
      "1 cell wasn't a number, so it's empty: \"tbc\".",
    ]);
    expect(parseCsvText("Name,A\nx,1").remarks).toEqual([]);
  });

  it("refuses a table with no numbers rather than drawing nothing", () => {
    expect(() => parseCsvText("Name,City\nBob,Paris")).toThrow(
      "No numbers found"
    );
  });

  it("keeps series that share a name", () => {
    const result = parseCsvText("Name,A,A\nx,1,2");
    expect(result.seriesNames).toEqual(["A", "A"]);
    expect(result.data).toEqual([[1, 2]]);
  });

  it("rejects data beyond the row limit", () => {
    const text = "Name,Value\n" + "A,1\n".repeat(1001);
    expect(() => parseCsvText(text)).toThrow("Too many rows");
  });
});

describe("parseNumber", () => {
  it.each([
    ["42", 42],
    ["-5.5", -5.5],
    [" 7 ", 7],
    ["1,234.5", 1234.5],
    ["$1,200", 1200],
    ["€99", 99],
    ["45%", 45],
    ["(1,200)", -1200],
    ["\u22123", -3],
    ["1e3", 1000],
    [".5", 0.5],
    ["1,5", 1.5],
    ["12,50", 12.5],
    ["1.234,56", 1234.56],
    ["1.234.567", 1234567],
    ["1 234,5", 1234.5],
    ["1'234.50", 1234.5],
    ["12,34,567", 1234567],
    ["\u20b91,200", 1200],
    ["US$5", 5],
    ["Rs. 500", 500],
    ["500 INR", 500],
    ["-$5", -5],
    ["$-5", -5],
    ["10K", 10000],
    ["1.1M", 1100000],
    ["$2.5bn", 2500000000],
    ["3 lakh", 300000],
  ])("reads %j as %d", (raw, expected) => {
    expect(parseNumber(raw)).toBe(expected);
  });

  it.each([
    "",
    "abc",
    "12abc",
    "0x10",
    "1.2.3",
    "Infinity",
    "-",
    "1,2,3",
    "5m",
    "01.02.2024",
    "--5",
    "MAR 5",
    ",",
    "1-2",
  ])("rejects %j", (raw) => {
    expect(parseNumber(raw)).toBeNaN();
  });
});
