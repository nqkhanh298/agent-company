import {
  mkdirSync,
  readdirSync,
  copyFileSync,
  readFileSync,
  rmSync,
  existsSync,
  lstatSync
} from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';

const EXCLUDED_NAMES = new Set([
  '.git',
  '.codex',
  '.agents',
  '.aws',
  'node_modules',
  'data',
  '.env',
  '.ssh'
]);

function isExcluded(name) {
  return EXCLUDED_NAMES.has(name) || name.startsWith('.env.') || /\.(pem|key|pfx)$/i.test(name);
}

export function manifest(root, folder = root, result = {}) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (isExcluded(entry.name) || entry.isSymbolicLink()) continue;

    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      manifest(root, path, result);
    } else if (entry.isFile()) {
      const hash = createHash('sha256').update(readFileSync(path)).digest('hex');
      result[relative(root, path)] = hash;
    }
  }

  return result;
}

function copyFile(source, destination) {
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
}

export function copy(source, target) {
  mkdirSync(target, { recursive: true });

  for (const file of Object.keys(manifest(source))) {
    copyFile(join(source, file), join(target, file));
  }
}

export function changes(before, after) {
  const files = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...files].filter((file) => before[file] !== after[file]);
}

function validateTargetPath(target, file) {
  const root = resolve(target);
  const destination = resolve(target, file);
  let path = destination;

  while (path !== root) {
    if (existsSync(path)) {
      const metadata = lstatSync(path);

      if (metadata.isSymbolicLink()) throw new Error('Symbolic link: ' + file);

      const validType = path === destination ? metadata.isFile() : metadata.isDirectory();
      if (!validType) throw new Error('Path type conflict: ' + file);
    }

    path = dirname(path);
  }
}

export function merge(source, target, before) {
  const after = manifest(source);
  const current = manifest(target);
  const files = changes(before, after);

  // Check every changed path before applying any changes to the destination.
  for (const file of files) {
    if (current[file] !== before[file] && current[file] !== after[file]) {
      throw new Error('File conflict: ' + file);
    }

    validateTargetPath(target, file);
  }

  for (const file of files) {
    const destination = join(target, file);

    if (after[file]) {
      copyFile(join(source, file), destination);
    } else if (existsSync(destination)) {
      rmSync(destination);
    }
  }

  return files;
}
