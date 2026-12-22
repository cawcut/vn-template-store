import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const localeDir = resolve("web/src/i18n/messages");
const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const verify = args.has("--verify");
const localizeFromPortal = !args.has("--no-local-portal");
const localeArg = process.argv.find((arg) => arg.startsWith("--locale="));
const selectedLocale = localeArg?.slice("--locale=".length);

type JsonValue = string | JsonValue[] | { [key: string]: JsonValue };

function isObject(value: JsonValue): value is { [key: string]: JsonValue } {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function flattenStrings(value: JsonValue, prefix = "", output: Record<string, string> = {}) {
  if (typeof value === "string") {
    output[prefix] = value;
  } else if (Array.isArray(value)) {
    value.forEach((child, index) => flattenStrings(child, `${prefix}.${index}`, output));
  } else if (isObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      flattenStrings(child, prefix ? `${prefix}.${key}` : key, output);
    }
  }
  return output;
}

function reconcile(
  source: JsonValue,
  target: JsonValue | undefined,
  key = "",
  portalTranslations: Record<string, string> = {},
): {
  value: JsonValue;
  added: number;
  removed: number;
} {
  if (typeof source === "string") {
    if (typeof target === "string") {
      if (target === source && localizeFromPortal) {
        const leaf = key.split(".").at(-1) ?? "";
        const portalValue =
          portalTranslations[key] ??
          portalTranslations[leaf] ??
          Object.entries(portalTranslations).find(
            ([portalKey]) => portalKey.split(".").at(-1) === leaf,
          )?.[1];
        if (portalValue) return { value: portalValue, added: 0, removed: 0 };
      }
      return { value: target, added: 0, removed: 0 };
    }
    return { value: source, added: 1, removed: 0 };
  }
  if (Array.isArray(source)) {
    if (!Array.isArray(target)) {
      return { value: source, added: 1, removed: 0 };
    }
    let added = 0;
    let removed = Math.max(0, target.length - source.length);
    const values = source.map((item, index) => {
      const result = reconcile(item, target[index], `${key}.${index}`, portalTranslations);
      added += result.added;
      removed += result.removed;
      return result.value;
    });
    return { value: values, added, removed };
  }
  if (isObject(source)) {
    const targetObject = isObject(target as JsonValue) ? target as { [key: string]: JsonValue } : {};
    let added = 0;
    let removed = 0;
    const value: { [key: string]: JsonValue } = {};
    for (const [childKey, sourceChild] of Object.entries(source)) {
      if (!Object.hasOwn(targetObject, childKey)) added++;
      const fullKey = key ? `${key}.${childKey}` : childKey;
      const result = reconcile(
        sourceChild,
        targetObject[childKey],
        fullKey,
        portalTranslations,
      );
      value[childKey] = result.value;
      added += result.added;
      removed += result.removed;
    }
    for (const key of Object.keys(targetObject)) {
      if (!Object.hasOwn(source, key)) removed++;
    }
    return { value, added, removed };
  }
  return { value: source, added: 0, removed: 0 };
}

if (!existsSync(localeDir)) {
  console.error(`Locale directory not found: ${localeDir}`);
  process.exit(1);
}

const enPath = resolve(localeDir, "en.json");
const source = JSON.parse(readFileSync(enPath, "utf8")) as JsonValue;
// Optional existing translations to reuse for untranslated keys: a folder of
// <locale>.json files, set with I18N_PORTAL_DIR.
const portalCandidates = process.env.I18N_PORTAL_DIR ? [resolve(process.env.I18N_PORTAL_DIR)] : [];
const portalDir = portalCandidates.find((candidate) => existsSync(candidate));
let portalTranslations: Record<string, string> = {};
const locales = readdirSync(localeDir)
  .filter((name) => name.endsWith(".json") && name !== "en.json")
  .map((name) => name.slice(0, -5))
  .filter((locale) => !selectedLocale || locale === selectedLocale)
  .sort();

if (locales.length === 0) {
  console.error(selectedLocale ? `Unknown locale: ${selectedLocale}` : "No locale files found.");
  process.exit(1);
}

for (const locale of locales) {
  if (portalDir && localizeFromPortal) {
    const portalPath = resolve(portalDir, `${locale}.json`);
    if (existsSync(portalPath)) {
      portalTranslations = flattenStrings(
        JSON.parse(readFileSync(portalPath, "utf8")) as JsonValue,
      );
    } else {
      portalTranslations = {};
    }
  } else {
    portalTranslations = {};
  }
  const path = resolve(localeDir, `${locale}.json`);
  const target = JSON.parse(readFileSync(path, "utf8")) as JsonValue;
  const result = reconcile(source, target, "", portalTranslations);
  if (result.added || result.removed) {
    console.log(
      `${locale}: added ${result.added}, removed ${result.removed}${dryRun ? " (dry run)" : ""}`,
    );
  } else {
    console.log(`${locale}: already aligned`);
  }
  if (!dryRun) {
    writeFileSync(path, JSON.stringify(result.value, null, 2) + "\n");
  }
}

if (verify && !dryRun) {
  const auditArgs = ["--import", "tsx", "scripts/audit-i18n.ts", "--strict"];
  if (selectedLocale) auditArgs.push(`--locale=${selectedLocale}`);
  const audit = spawnSync(process.execPath, auditArgs, { stdio: "inherit" });
  if (audit.status !== 0) process.exit(audit.status ?? 1);
}
