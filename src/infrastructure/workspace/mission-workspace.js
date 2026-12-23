import { readFileSync, statSync, rmSync, existsSync, lstatSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { copy, manifest, merge, changes } from './file-snapshot.js';

const MAX_PREVIEW_BYTES = 20_000;

function readPreview(root, file, hash) {
  if (!hash) return null;
  const path = join(root, file);
  if (statSync(path).size > MAX_PREVIEW_BYTES) return null;

  const buffer = readFileSync(path);
  if (buffer.includes(0)) return null;
  return buffer.toString('utf8');
}

function getChangeType(beforeHash, afterHash) {
  if (!beforeHash) return 'Added';
  if (!afterHash) return 'Deleted';
  return 'Modified';
}

export class MissionWorkspace {
  constructor(directory) {
    this.directory = directory;
  }

  original(mission) {
    return join(this.directory, mission.id, 'original');
  }

  integrated(mission) {
    return join(this.directory, mission.id, 'integrated');
  }

  initialize(mission) {
    try {
      if (mission.snapshotPending) {
        // Only the two application-owned snapshot directories are rebuilt.
        const root = resolve(this.directory);
        const missionRoot = resolve(root, mission.id);
        if (
          dirname(missionRoot) !== root ||
          (existsSync(missionRoot) && lstatSync(missionRoot).isSymbolicLink())
        ) {
          throw new Error('Invalid mission snapshot directory');
        }
        rmSync(this.original(mission), { recursive: true, force: true });
        rmSync(this.integrated(mission), { recursive: true, force: true });
      }
      copy(mission.project, this.original(mission));
      mission.base = manifest(this.original(mission));
      copy(this.original(mission), this.integrated(mission));
    } catch (error) {
      throw new Error('Unable to snapshot project: ' + error.message);
    }
  }

  createRunWorkspace(mission, runId) {
    const integrated = this.integrated(mission);
    const directory = join(this.directory, mission.id, runId);
    const base = manifest(integrated);

    copy(integrated, directory);
    return { directory, base };
  }

  integrateRun(mission, workspace) {
    return merge(workspace.directory, this.integrated(mission), workspace.base);
  }

  verifyReadOnly(workspace) {
    if (changes(workspace.base, manifest(workspace.directory)).length) {
      throw new Error('Read-only agent changed the reviewed artifact');
    }
  }

  publish(mission) {
    return merge(this.integrated(mission), mission.project, mission.base);
  }

  fingerprint(mission) {
    const files = Object.entries(manifest(this.integrated(mission))).sort(([left], [right]) =>
      left.localeCompare(right)
    );
    return createHash('sha256').update(JSON.stringify(files)).digest('hex');
  }

  report(mission) {
    const original = this.original(mission);
    const integrated = this.integrated(mission);
    const after = manifest(integrated);

    return changes(mission.base, after).map((file) => ({
      file,
      type: getChangeType(mission.base[file], after[file]),
      beforeHash: mission.base[file],
      afterHash: after[file],
      before: readPreview(original, file, mission.base[file]),
      after: readPreview(integrated, file, after[file])
    }));
  }
}
