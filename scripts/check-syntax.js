const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const roots = ['main.js', 'main-utils.js', 'preload.js', 'content-parser.js', 'vendor-cr-data.js', 'vendor-cr-filler.js', 'renderer/js', 'test', 'scripts'];
const files = roots.flatMap((entry) => {
  const absolute = path.resolve(entry);
  if (fs.statSync(absolute).isFile()) return [absolute];
  return fs.readdirSync(absolute)
    .filter((name) => name.endsWith('.js'))
    .map((name) => path.join(absolute, name));
});

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}

process.stdout.write(`Syntax checked ${files.length} JavaScript files.\n`);
