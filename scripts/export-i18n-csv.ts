import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { LOCALE_MENU } from "../web/src/i18n/locales.js";

const localeDir = resolve("web/src/i18n/messages");
const defaultOutput = resolve("i18n-translations.csv");
const outputArg = process.argv.find((arg) => arg.startsWith("--output="));
const outputPath = outputArg
  ? resolve(outputArg.slice("--output=".length))
  : defaultOutput;

type JsonValue = string | JsonValue[] | { [key: string]: JsonValue };

function flatten(value: JsonValue, prefix = "", output: Record<string, string> = {}) {
  if (typeof value === "string") {
    output[prefix] = value;
  } else if (Array.isArray(value)) {
    value.forEach((child, index) => flatten(child, prefix ? `${prefix}.${index}` : `${index}`, output));
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, output);
    }
  }
  return output;
}

function csvCell(value: string) {
  if (/^[=+\-@]/.test(value)) {
    return `"${("'" + value).replaceAll('"', '""')}"`;
  }
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

if (!existsSync(localeDir)) {
  console.error(`Locale directory not found: ${localeDir}`);
  process.exit(1);
}

const catalogs = new Map<string, Record<string, string>>();
for (const locale of LOCALE_MENU) {
  const path = resolve(localeDir, `${locale.code}.json`);
  if (!existsSync(path)) {
    console.error(`Locale file not found: ${path}`);
    process.exit(1);
  }
  catalogs.set(locale.code, flatten(JSON.parse(readFileSync(path, "utf8")) as JsonValue));
}

const enCatalog = catalogs.get("en");
if (!enCatalog) {
  console.error("English locale catalog was not found.");
  process.exit(1);
}

const headers = ["key", ...LOCALE_MENU.map(({ label, code }) => `${label} (${code})`)];
const keys = Object.keys(enCatalog);
const rows = [headers.map(csvCell).join(",")];

for (const key of keys) {
  const values = [key, ...LOCALE_MENU.map(({ code }) => catalogs.get(code)?.[key] ?? "")];
  rows.push(values.map(csvCell).join(","));
}

writeFileSync(outputPath, "\uFEFF" + rows.join("\r\n") + "\r\n", "utf8");
console.log(`Exported ${keys.length} keys to ${outputPath}`);
