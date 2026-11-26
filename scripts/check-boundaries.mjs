import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const featuresDir = path.join(rootDir, 'src', 'features');

const SPACE_GROUPS = {
  health: ['health', 'dashboard', 'planner', 'exercises', 'player', 'stats'],
  home: ['home'],
  work: ['work'],
  worship: ['worship'],
  plans: ['plans'],
};

const FOLDER_TO_SPACE = new Map();
for (const [space, folders] of Object.entries(SPACE_GROUPS)) {
  for (const folder of folders) {
    FOLDER_TO_SPACE.set(folder, space);
  }
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

const importRegex = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

const violations = [];

for (const [folder, sourceSpace] of FOLDER_TO_SPACE.entries()) {
  const folderPath = path.join(featuresDir, folder);
  const files = walkFiles(folderPath);

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    let match;
    while ((match = importRegex.exec(content)) !== null) {
      const specifier = match[1] || match[2];
      if (!specifier || !specifier.startsWith('.')) continue;

      const resolved = path.resolve(path.dirname(file), specifier);
      const relToFeatures = path.relative(featuresDir, resolved);
      if (relToFeatures.startsWith('..') || path.isAbsolute(relToFeatures)) {
        continue;
      }

      const targetTopFolder = relToFeatures.split(path.sep)[0];
      const targetSpace = FOLDER_TO_SPACE.get(targetTopFolder);

      if (targetSpace && targetSpace !== sourceSpace) {
        violations.push({
          file: path.relative(rootDir, file),
          sourceSpace,
          targetSpace,
          specifier,
        });
      }
    }
  }
}

if (violations.length > 0) {
  console.error('❌ Space boundary violations detected:');
  for (const v of violations) {
    console.error(`  - ${v.file} (${v.sourceSpace}) imports from (${v.targetSpace}): "${v.specifier}"`);
  }
  process.exit(1);
} else {
  console.log('✅ Space boundary check passed: 0 cross-space feature imports found.');
}
