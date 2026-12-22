// Manual Windows smoke test. Opens the same native dialog as the mission form.
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { WindowsFolderPicker } from '../src/infrastructure/workspace/windows-folder-picker.js';

const path = await new WindowsFolderPicker().choose(process.cwd());
if (path !== null) assert.ok(statSync(path).isDirectory());
console.log(JSON.stringify({ path }));
