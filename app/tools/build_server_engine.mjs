/**
 * Сборка движка из TypeScript в один ESM-модуль для сервера.
 *
 * Движок (src/engine) не зависит от React и браузера, но написан на TS и
 * использует импорты без расширений — Node так их не разрешает. Поэтому
 * склеиваем модули в один файл: типы вырезает сам Node
 * (stripTypeScriptTypes), импорты удаляются, ключевое слово export остаётся
 * только у итогового списка. Порядок важен: geometry → board → border →
 * capture → game (по зависимостям).
 *
 * Запуск: node tools/build_server_engine.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MODULES = ["geometry", "board", "border", "capture", "game"];
const OUT = resolve(root, "server/engine.bundle.mjs");
/** Итоговый список экспортов собранного модуля. */
const exported = [];

/** Удаляет импорты (в том числе многострочные) и экспортные ключевые слова. */
function flatten(source) {
  return source
    .replace(/^import\b[\s\S]*?from\s+["'][^"']+["'];?[ \t]*\r?\n/gm, "")
    .replace(/^export\s+(?=(const|let|function|class)\b)/gm, "");
}

const parts = MODULES.map((name) => {
  const file = resolve(root, `src/engine/${name}.ts`);
  const code = stripTypeScriptTypes(readFileSync(file, "utf8"));
  // Имена, которые модуль отдаёт наружу: собираем до удаления export.
  for (const match of code.matchAll(/^export\s+(?:const|let|function|class)\s+(\w+)/gm)) {
    exported.push(match[1]);
  }
  return `\n// ---- ${name}.ts ----\n${flatten(code)}`;
});

const header = `/* Сгенерировано tools/build_server_engine.mjs — не редактировать вручную. */\n`;
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${header}${parts.join("\n")}\nexport { ${exported.join(", ")} };\n`, "utf8");
console.log(`engine bundle: ${OUT} (${exported.length} экспортов)`);