const fs = require('node:fs');
const path = require('node:path');

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'dist-electron',
  'release',
  '.next',
  'build',
  'out',
  'coverage',
  'test-results',
  'playwright-report',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  '.cache',
]);

const CODE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.go',
  '.rs',
  '.cs',
  '.java',
  '.css',
  '.html',
  '.json',
  '.md',
]);

const SYMBOL_EXTRACT_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.go', '.rs', '.cs']);

function extractSymbolsFromSource(content) {
  const symbols = [];
  const patterns = [
    /\bexport\s+(?:async\s+)?(?:function|class|const|type|interface|enum)\s+([A-Za-z_][A-Za-z0-9_]{2,50})/g,
    /\b(?:class|def|func|struct)\s+([A-Za-z_][A-Za-z0-9_]{2,50})/g,
  ];
  for (const rx of patterns) {
    let m;
    while ((m = rx.exec(content)) !== null) {
      symbols.push(m[1]);
      if (symbols.length >= 25) return symbols;
    }
  }
  return symbols;
}

/**
 * Recursively indexes workspace filenames and exported code symbols inside a local repo folder
 * without ever capturing screenshots or sending source contents off-device.
 */
function indexWorkspaceFolder(rootDir, opts = {}) {
  const maxFiles = opts.maxFiles ?? 1500;
  const maxSymbols = opts.maxSymbols ?? 400;
  const cleanRoot = path.resolve(String(rootDir || ''));
  if (!cleanRoot || !fs.existsSync(cleanRoot)) {
    throw new Error('Workspace folder does not exist.');
  }

  const files = [];
  const filePathsSet = new Set();
  const symbolsSet = new Set();

  function walk(dir, depth = 0) {
    if (depth > 8 || files.length >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= maxFiles) break;
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
          walk(path.join(dir, entry.name), depth + 1);
        }
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (!CODE_EXTENSIONS.has(ext) && entry.name !== 'package.json') continue;

      const full = path.join(dir, entry.name);
      const rel = path.relative(cleanRoot, full).replace(/\\/g, '/');
      if (!filePathsSet.has(entry.name)) {
        filePathsSet.add(entry.name);
        files.push({ name: entry.name, relativePath: rel });
      }

      if (SYMBOL_EXTRACT_EXTS.has(ext) && symbolsSet.size < maxSymbols) {
        try {
          const stat = fs.statSync(full);
          if (stat.size <= 128_000) {
            const src = fs.readFileSync(full, 'utf8');
            for (const sym of extractSymbolsFromSource(src)) {
              if (symbolsSet.size >= maxSymbols) break;
              symbolsSet.add(sym);
            }
          }
        } catch {
          // skip unreadable file
        }
      }
    }
  }

  walk(cleanRoot, 0);

  return {
    rootPath: cleanRoot,
    files: files.map((f) => f.name),
    relativePaths: files.map((f) => f.relativePath),
    symbols: Array.from(symbolsSet),
    indexedAt: new Date().toISOString(),
  };
}

module.exports = {
  indexWorkspaceFolder,
  extractSymbolsFromSource,
};
