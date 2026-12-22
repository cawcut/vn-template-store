import { readFileSync, existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const localeDir = resolve("web/src/i18n/messages");
const locales = readdirSync(localeDir)
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.slice(0, -5))
  .sort();

const args = new Set(process.argv.slice(2));
const strict = args.has("--strict");
const localeArg = process.argv.find((arg) => arg.startsWith("--locale="));
const selectedLocale = localeArg?.slice("--locale=".length);
const fixedTerms = [
  "VN",
  "VNT",
  "Safari",
  "JSON",
  "JPG",
  "PNG",
  "MCP",
  "REST API",
  "OpenAPI",
  "URL",
  "HTTP(S)",
  "SEO",
  "Claude Code",
  "Cursor",
  "CawCut",
  "CawPlan",
];
const placeholderText = [
  "设置信息可用",
  "设置可用",
  "詳細を確認してください",
  "設定情報が利用可能",
];

function flatten(value: unknown, prefix = "", output: Record<string, string> = {}) {
  if (typeof value === "string") {
    output[prefix] = value;
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, output);
    }
  }
  return output;
}

function placeholders(message: string) {
  const names = new Set<string>();
  for (const match of message.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\b/g)) {
    const before = message.slice(0, match.index);
    if (/\b(?:one|other|yes|no)\s*$/.test(before)) continue;
    names.add(match[1]);
  }
  return [...names].sort();
}

function richTags(message: string) {
  return [...message.matchAll(/<\/?[A-Za-z][^>]*>/g)]
    .map((match) => match[0])
    .sort();
}

type Issue = { locale: string; key: string; problem: string; value?: string };
const issues: Issue[] = [];

for (const locale of locales) {
  if (locale === "en" || (selectedLocale && locale !== selectedLocale)) continue;

  const catalogPath = resolve(localeDir, `${locale}.json`);
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8")) as unknown;
  const translated = flatten(catalog);
  const enCatalog = JSON.parse(readFileSync(resolve(localeDir, "en.json"), "utf8")) as unknown;
  const source = flatten(enCatalog);

  for (const [key, english] of Object.entries(source)) {
    const value = translated[key];
    if (typeof value !== "string") {
      issues.push({ locale, key, problem: "missing translation" });
      continue;
    }
    if (!value.trim()) {
      issues.push({ locale, key, problem: "blank translation" });
      continue;
    }
    if (JSON.stringify(placeholders(value)) !== JSON.stringify(placeholders(english))) {
      issues.push({ locale, key, problem: "placeholder mismatch", value });
    }
    if (JSON.stringify(richTags(value)) !== JSON.stringify(richTags(english))) {
      issues.push({ locale, key, problem: "rich-tag mismatch", value });
    }
    for (const term of fixedTerms) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if ((term === "JSON" || term === "MCP") &&
          /(?:[./])(?:json|mcp)/i.test(english)) continue;
      if (new RegExp(`\\b${escaped}\\b`, "i").test(english) &&
          !value.includes(term)) {
        issues.push({ locale, key, problem: `missing fixed term: ${term}`, value });
      }
    }
    const fixedOnly = fixedTerms.some(
      (term) => english.trim() === term || english.trim().startsWith(`${term} `),
    );
    if (english.length >= 20 && value === english &&
        !english.includes("{") &&
        !fixedOnly &&
        !fixedTerms.some((term) => english.includes(term))) {
      issues.push({ locale, key, problem: "possibly untranslated", value });
    }
    for (const text of placeholderText) {
      if (value.toLowerCase().includes(text.toLowerCase())) {
        issues.push({ locale, key, problem: `placeholder text: ${text}`, value });
      }
    }
  }
}

if (!existsSync(localeDir)) {
  console.error(`Locale directory not found: ${localeDir}`);
  process.exit(1);
}

if (issues.length === 0) {
  console.log("i18n audit passed.");
  process.exit(0);
}

for (const issue of issues) {
  console.log(`${issue.locale} | ${issue.key} | ${issue.problem}`);
  if (issue.value) console.log(`  ${issue.value}`);
}

console.error(`\n${issues.length} issue(s) found.`);
process.exit(strict ? 1 : 0);
