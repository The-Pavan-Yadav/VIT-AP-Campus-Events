import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { build } = require('esbuild');

const outDir = path.resolve('server/generated');
const outFile = path.join(outDir, 'emailTemplates.mjs');

fs.mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [path.resolve('src/emails/index.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: ['node20'],
  outfile: outFile,
  external: ['@react-email/components', '@react-email/render', 'react', 'react-dom'],
  banner: {
    js: '// Generated from src/emails/index.ts by scripts/build-email-templates.mjs. Do not edit manually.',
  },
});

console.log(`Built ${path.relative(process.cwd(), outFile)}`);
