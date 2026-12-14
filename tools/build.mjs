import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = 'src/main.js';
const moduleSources = new Map();

function normalizeModuleId(fromId, specifier) {
  if (!specifier.startsWith('.')) throw new Error(`External runtime import is not allowed: ${specifier}`);
  let resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromId), specifier));
  if (!path.posix.extname(resolved)) resolved += '.js';
  if (!resolved.startsWith('src/')) throw new Error(`Import escapes source directory: ${specifier}`);
  return resolved;
}

async function collectModule(id) {
  if (moduleSources.has(id)) return;
  const absolute = path.join(root, id);
  let source = await fs.readFile(absolute, 'utf8');
  const dependencies = [];
  const importPattern = /^\s*import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];?\s*$/gm;
  source = source.replace(importPattern, (_match, bindings, specifier) => {
    const dependency = normalizeModuleId(id, specifier);
    dependencies.push(dependency);
    const destructuring = bindings.trim().replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)\b/g, '$1: $2');
    return `const { ${destructuring} } = require(${JSON.stringify(dependency)});`;
  });

  const exported = [];
  source = source.replace(/^export\s+(?=(?:function|const|let|class)\s+([A-Za-z_$][\w$]*))/gm, (_match, name) => {
    exported.push(name);
    return '';
  });
  if (/^\s*import\s/m.test(source) || /^\s*export\s/m.test(source)) {
    throw new Error(`Unsupported import/export syntax in ${id}; extend the deterministic bundler rather than shipping an incomplete bundle.`);
  }

  moduleSources.set(id, { source, exported });
  for (const dependency of dependencies) await collectModule(dependency);
}

await collectModule(entry);

const moduleEntries = [...moduleSources.entries()].map(([id, item]) => {
  const exports = item.exported.length
    ? `\nObject.assign(exports, { ${item.exported.map((name) => `${name}: ${name}`).join(', ')} });\n`
    : '\n';
  return `${JSON.stringify(id)}: function(module, exports, require) {\n${item.source}\n${exports}}`;
}).join(',\n');

const bundle = `(function(){\n'use strict';\nconst __modules = {\n${moduleEntries}\n};\nconst __cache = Object.create(null);\nfunction __require(id){\n  if(__cache[id]) return __cache[id].exports;\n  const factory=__modules[id];\n  if(!factory) throw new Error('Unknown bundled module: '+id);\n  const module={exports:{}};\n  __cache[id]=module;\n  factory(module,module.exports,__require);\n  return module.exports;\n}\n__require(${JSON.stringify(entry)});\n})();`;

const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
const css = await fs.readFile(path.join(root, 'src/styles.css'), 'utf8');
let output = html.replace(/<link\s+rel=["']stylesheet["']\s+href=["']\.\/src\/styles\.css["']\s*\/?\s*>/i, `<style>\n${css}\n</style>`);
output = output.replace(/<script\s+type=["']module["']\s+src=["']\.\/src\/main\.js["']\s*>\s*<\/script>/i, `<script>\n${bundle.replace(/<\/script/gi, '<\\/script')}\n</script>`);

if (/<script\b[^>]*\bsrc=/i.test(output)) throw new Error('Production HTML still references an external script.');
if (/<link\b[^>]*\bhref=/i.test(output)) throw new Error('Production HTML still references an external stylesheet or asset.');
if (!output.includes('function startGame')) throw new Error('Game entry point was not bundled.');

const outDir = path.join(root, 'dist');
await fs.mkdir(outDir, { recursive: true });
const outPath = path.join(outDir, 'bear-cub-rampage.html');
await fs.writeFile(outPath, output, 'utf8');
// GitHub Pages resolves the project root to index.html. Publish the exact same standalone build.
await fs.copyFile(outPath, path.join(outDir, 'index.html'));
console.log(`Built ${path.relative(root, outPath)} (${Buffer.byteLength(output).toLocaleString()} bytes; ${moduleSources.size} modules).`);
