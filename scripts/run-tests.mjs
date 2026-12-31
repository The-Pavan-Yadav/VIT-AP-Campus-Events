import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

function collectTestFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTestFiles(full));
    } else if (entry.isFile() && /\.(?:test)\.(?:ts|mts|js|mjs|cjs)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

const testsDir = path.resolve(process.cwd(), 'tests');
const files = collectTestFiles(testsDir);
if (files.length === 0) {
  console.error('No test files found under tests/.');
  process.exit(1);
}

const relFiles = files.map((f) => path.relative(process.cwd(), f));
console.log(`Discovered ${relFiles.length} test files.`);

const res = spawnSync(
  process.execPath,
  ['--experimental-strip-types', '--test', ...relFiles],
  { stdio: 'inherit' },
);
process.exit(res.status ?? 1);
