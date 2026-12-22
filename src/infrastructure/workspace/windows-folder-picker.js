import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { join, resolve } from 'node:path';

// A browser directory handle does not expose the absolute local path required by
// the workspace service. The local Windows process opens the native dialog.
const PICK_FOLDER_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.Opacity = 0
$owner.Width = 1
$owner.Height = 1
$owner.StartPosition = 'CenterScreen'
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = 'Select project folder - Agent Company'
$dialog.RootFolder = [Environment+SpecialFolder]::Desktop
$dialog.ShowNewFolderButton = $true
try {
  if ($env:AGENT_COMPANY_PICKER_INITIAL) {
    $dialog.SelectedPath = $env:AGENT_COMPANY_PICKER_INITIAL
  }
  $owner.Show()
  $owner.Activate()
  if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::WriteLine((ConvertTo-Json -InputObject $dialog.SelectedPath -Compress))
  } else {
    [Console]::WriteLine('null')
  }
} finally {
  $dialog.Dispose()
  $owner.Dispose()
}
`;

function getExistingDirectory(input) {
  if (typeof input !== 'string' || !input) return '';
  try {
    return statSync(input).isDirectory() ? resolve(input) : '';
  } catch {
    return '';
  }
}

export class WindowsFolderPicker {
  constructor() {
    this.active = false;
  }

  async choose(initialPath) {
    if (process.platform !== 'win32') {
      throw new Error('The native folder picker is available on Windows.');
    }
    if (this.active) throw new Error('A folder selection dialog is already open.');

    this.active = true;
    try {
      const path = await this.openDialog(getExistingDirectory(initialPath));
      if (path === null) return null;
      const directory = getExistingDirectory(path);
      if (!directory) throw new Error('The selected folder is no longer accessible.');
      return directory;
    } finally {
      this.active = false;
    }
  }

  openDialog(initialPath) {
    const executable = join(
      process.env.WINDIR || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe'
    );

    return new Promise((resolve, reject) => {
      const child = spawn(executable, ['-NoProfile', '-STA', '-Command', PICK_FOLDER_SCRIPT], {
        windowsHide: true,
        env: { ...process.env, AGENT_COMPANY_PICKER_INITIAL: initialPath },
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let stdout = '';
      let stderr = '';
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        stdout += chunk;
      });
      child.stderr.on('data', (chunk) => {
        stderr += chunk;
      });
      child.once('error', reject);
      child.once('close', (code) => {
        if (code !== 0) {
          reject(new Error('Unable to open the folder picker: ' + stderr.trim()));
          return;
        }
        try {
          const selected = JSON.parse(stdout.trim());
          if (selected !== null && typeof selected !== 'string')
            throw new Error('Unexpected folder selection');
          resolve(selected);
        } catch {
          reject(new Error('Unable to read the selected folder.'));
        }
      });
    });
  }
}
