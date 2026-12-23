import Papa from "papaparse";
import { LIMITS, clampValue } from "./snapshot";

export interface CsvParseResult {
  labels: string[];
  seriesNames: string[];
  /** null where a cell was blank or not a number */
  data: (number | null)[][];
  /**
   * What the reader had to decide or leave out, a sentence each, so a
   * misreading is seen rather than drawn
   */
  remarks: string[];
}

type Decimal = "." | ",";

const CURRENCY_WORDS = "(?:USD|EUR|GBP|INR|JPY|CNY|AUD|CAD|CHF|Rs\\.?)";
/** "$", "US$", "₹", "INR": before the number or after it */
const CURRENCY_BEFORE = new RegExp(
  `^(?:\\p{Lu}{0,3}\\p{Sc}|${CURRENCY_WORDS}(?!\\p{L}))\\s*`,
  "u"
);
// A word counts only when no letter comes straight before it. Written
// without a lookbehind, which Safari before 16.4 can't parse: the one
// character that may come before is kept ($1)
const CURRENCY_AFTER = new RegExp(
  `(?:\\s*\\p{Sc}|\\s+${CURRENCY_WORDS}|(^|[^\\p{L}\\s])${CURRENCY_WORDS})$`,
  "u"
);

/**
 * Abbreviations, as powers of ten. Only ones that can't mean something
 * else: "5m" could be metres or minutes, so it's left unread.
 */
const MULTIPLIERS: Record<string, number> = {
  k: 3,
  K: 3,
  M: 6,
  mn: 6,
  B: 9,
  bn: 9,
  lakh: 5,
  cr: 7,
  Cr: 7,
  crore: 7,
};

/** Cells that say "nothing here" rather than something unreadable */
const BLANK = /^(?:|#?n\/?a|nan|null|none|[-–—]+|\.{2,3}|…)$/i;

interface Digits {
  negative: boolean;
  /** Digits and separators only, like "1.234,56" */
  body: string;
  exponent: number;
}

/** Strips a cell down to its digits and separators, or null if it has more */
function digitsOf(raw: string): Digits | null {
  let text = raw.trim().replace(/\u2212/g, "-");
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    // An accountant's negative: "(1,200)"
    negative = true;
    text = text.slice(1, -1).trim();
  }
  const sign = () => {
    if (!/^[-+]/.test(text)) return;
    if (text[0] === "-") negative = !negative;
    text = text.slice(1).trim();
  };
  // The sign can come before the currency or after it: "-$5", "$-5"
  const before = text;
  sign();
  const signed = text !== before;
  text = text.replace(CURRENCY_BEFORE, "");
  if (!signed) sign();
  text = text.replace(/\s*%$/, "").replace(CURRENCY_AFTER, "$1");

  let exponent = 0;
  const abbreviated = /^(.*\d)\s*(\p{L}+)$/u.exec(text);
  if (abbreviated && Object.hasOwn(MULTIPLIERS, abbreviated[2])) {
    text = abbreviated[1];
    exponent = MULTIPLIERS[abbreviated[2]];
  }
  const scientific = /^(.*)e([-+]?\d+)$/i.exec(text);
  if (scientific) {
    text = scientific[1];
    exponent += Number(scientific[2]);
  }
  // Spaces and apostrophes only ever group digits: "1 234", "1'234"
  const body = text.replace(/(\d)[\s'’](?=\d)/g, "$1");
  return /^[\d.,]*\d[\d.,]*$/.test(body) ? { negative, body, exponent } : null;
}

const count = (text: string, char: string) => text.split(char).length - 1;
const other = (separator: Decimal): Decimal => (separator === "." ? "," : ".");

/** Whole digits grouped by `separator`: in threes, or India's "12,34,567" */
const grouped = (text: string, separator: Decimal) =>
  separator === ","
    ? /^\d{1,3}(,\d{2,3})*,\d{3}$/.test(text)
    : /^\d{1,3}(\.\d{3})+$/.test(text);

/**
 * Which separator a number's own digits show to be the decimal one: "1,5"
 * can only be 1.5, and "1,234,567" only groups. "unclear" is a lone
 * separator before three digits: "1,234" is 1234 in one country and 1.234
 * in another. Null when there's none.
 */
function decimalIn(body: string): Decimal | "unclear" | null {
  const commas = count(body, ",");
  const dots = count(body, ".");
  if (commas && dots) {
    return body.lastIndexOf(",") > body.lastIndexOf(".") ? "," : ".";
  }
  if (!commas && !dots) return null;
  const used: Decimal = commas ? "," : ".";
  if (commas + dots > 1) {
    // Not groups at all ("01.02.2024"): it shows nothing
    return grouped(body, used) ? other(used) : null;
  }
  return /^[1-9]\d{0,2}[.,]\d{3}$/.test(body) ? "unclear" : used;
}

/**
 * Reads a spreadsheet-style number, tolerating thousands separators, decimal
 * commas, currencies, percent signs, abbreviations like "1.5M", and
 * accounting negatives like "(1,200)". `decimal` settles only what the
 * number leaves unclear. Returns NaN when the cell isn't a number.
 */
export function parseNumber(raw: string, decimal: Decimal = "."): number {
  const digits = digitsOf(raw);
  if (!digits) return NaN;
  const { negative, body, exponent } = digits;
  const shown = decimalIn(body);
  const point = shown === null || shown === "unclear" ? decimal : shown;
  const parts = body.split(point);
  if (parts.length > 2) return NaN;
  const [whole, fraction = ""] = parts;
  const groups = other(point);
  if (fraction.includes(groups)) return NaN;
  if (whole.includes(groups) && !grouped(whole, groups)) return NaN;
  const value = Number(
    `${whole.replaceAll(groups, "") || "0"}.${fraction || "0"}e${exponent}`
  );
  if (!Number.isFinite(value)) return NaN;
  return negative && value !== 0 ? -value : value;
}

/**
 * The decimal separator a whole file uses, from the numbers that make it
 * plain. A file split by semicolons is how spreadsheets save where the
 * comma is the decimal one, so there an unclear "1,234" is 1.234.
 */
function decimalOf(cells: string[], delimiter: string): Decimal {
  let comma = false;
  let unclearComma = false;
  for (const cell of cells) {
    const body = digitsOf(cell)?.body;
    if (!body) continue;
    const shown = decimalIn(body);
    if (shown === ".") return ".";
    if (shown === ",") comma = true;
    if (shown === "unclear" && body.includes(",")) unclearComma = true;
  }
  return comma || (delimiter === ";" && unclearComma) ? "," : ".";
}

function delimiterOf(text: string): string {
  // Papa's guess can pick "," inside "1,234" over real tabs, or inside
  // "1,5" over real semicolons
  if (text.includes("\t")) return "\t";
  const perLine = text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => count(line.replace(/"[^"]*"/g, ""), ";"));
  const semicolons = perLine[0] > 0 && perLine.every((n) => n === perLine[0]);
  return semicolons ? ";" : "";
}

/** 1900 to 2100, as years head columns: "Country,2023,2024" */
const isYear = (cell: string) => /^(19\d\d|20\d\d|2100)$/.test(cell.trim());

/**
 * Parses delimited text (a CSV file, or cells pasted from a spreadsheet,
 * which arrive tab-separated): first column = row labels, remaining columns =
 * data series. A cell that isn't a number is left empty and remarked on.
 */
export function parseCsvText(text: string): CsvParseResult {
  const delimiter = delimiterOf(text);
  const parsed = Papa.parse<string[]>(text, {
    skipEmptyLines: "greedy",
    delimiter,
  });
  const table = parsed.data;
  if (table.length === 0) throw new Error("No data rows found");

  const first = table[0];
  // A first row of numbers is data, not names, unless they're years or
  // the corner's blank, as over a table's labels
  const headless =
    first.length > 1 &&
    first[0].trim() !== "" &&
    first.slice(1).every((cell) => Number.isFinite(parseNumber(cell))) &&
    !first.slice(1).every(isYear);
  const records = headless ? table : table.slice(1);
  if (records.length === 0) throw new Error("No data rows found");
  if (records.length > LIMITS.rows) {
    throw new Error(
      `Too many rows (${records.length}); the limit is ${LIMITS.rows}`
    );
  }

  const columns = headless
    ? records.reduce((most, r) => Math.max(most, r.length), 0)
    : first.length;
  if (columns < 2) {
    throw new Error(
      "Need at least 2 columns: row labels, then one or more series"
    );
  }
  if (columns - 1 > LIMITS.series) {
    throw new Error(
      `Too many columns (${columns - 1} series); the limit is ${LIMITS.series}`
    );
  }

  const cells = records.map((record) =>
    Array.from({ length: columns - 1 }, (_, i) => (record[i + 1] ?? "").trim())
  );
  const flat = cells.flat();
  const decimal = decimalOf(flat, delimiter || parsed.meta.delimiter);
  const unread: string[] = [];
  let numbers = 0;
  const data = cells.map((row) =>
    row.map((cell) => {
      const value = parseNumber(cell, decimal);
      if (Number.isFinite(value)) {
        numbers++;
        return clampValue(value);
      }
      // A blank or non-number cell ("N/A") is a gap, not a zero
      if (!BLANK.test(cell)) unread.push(cell);
      return null;
    })
  );
  if (numbers === 0 && unread.length > 0) {
    throw new Error(
      "No numbers found: the first column is labels, and the rest should be numbers"
    );
  }

  const remarks: string[] = [];
  if (headless) {
    remarks.push("There was no header row, so the series need names.");
  }
  if (decimal === ",") {
    const example = flat.find(
      (cell) =>
        cell.includes(",") && Number.isFinite(parseNumber(cell, decimal))
    );
    if (example) {
      remarks.push(
        `Commas were read as decimal points: ${example} is ${parseNumber(example, decimal)}.`
      );
    }
  }
  if (unread.length > 0) {
    const example =
      unread[0].length > 20 ? `${unread[0].slice(0, 19)}…` : unread[0];
    remarks.push(
      unread.length === 1
        ? `1 cell wasn't a number, so it's empty: "${example}".`
        : `${unread.length} cells weren't numbers, so they're empty, such as "${example}".`
    );
  }

  const name = (cell: string) => cell.trim().slice(0, LIMITS.textLength);
  return {
    labels: records.map((record) =>
      (record[0] ?? "").slice(0, LIMITS.textLength)
    ),
    seriesNames: headless
      ? Array.from({ length: columns - 1 }, (_, i) => `Series ${i + 1}`)
      : first.slice(1).map(name),
    data,
    remarks,
  };
}

export async function parseCsvFile(file: File): Promise<CsvParseResult> {
  return parseCsvText(await file.text());
}
