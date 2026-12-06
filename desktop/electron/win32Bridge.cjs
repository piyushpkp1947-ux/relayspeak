const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const TERMINAL_PROCESSES = new Set([
  'windowsterminal',
  'cmd',
  'powershell',
  'pwsh',
  'warp',
  'mintty',
  'wezterm-gui',
  'terminal',
  'iterm2',
  'alacritty',
  'kitty',
  'gnome-terminal',
  'konsole',
]);

const FOREGROUND_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Diagnostics;

public static class Win32Focus {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("advapi32.dll", SetLastError = true)] public static extern bool OpenProcessToken(IntPtr ProcessHandle, uint DesiredAccess, out IntPtr TokenHandle);
    [DllImport("advapi32.dll", SetLastError = true)] public static extern bool GetTokenInformation(IntPtr TokenHandle, int TokenInformationClass, out int TokenInformation, int TokenInformationLength, out int ReturnLength);
    [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr hObject);

    public static string Inspect() {
        IntPtr hwnd = GetForegroundWindow();
        if (hwnd == IntPtr.Zero) return "{\\"processName\\":\\"\\",\\"windowTitle\\":\\"\\",\\"isElevated\\":false}";
        StringBuilder sb = new StringBuilder(512);
        GetWindowText(hwnd, sb, sb.Capacity);
        uint pid = 0;
        GetWindowThreadProcessId(hwnd, out pid);
        string procName = "";
        bool elevated = false;
        try {
            Process proc = Process.GetProcessById((int)pid);
            procName = proc.ProcessName;
            IntPtr token;
            if (OpenProcessToken(proc.Handle, 0x0008, out token)) {
                int val = 0, ret = 0;
                if (GetTokenInformation(token, 20, out val, 4, out ret)) {
                    elevated = val != 0;
                }
                CloseHandle(token);
            }
        } catch {
            elevated = true;
        }
        string safeTitle = sb.ToString().Replace("\\\\", "\\\\\\\\").Replace("\\"", "\\\\\\"");
        string safeProc = procName.Replace("\\\\", "\\\\\\\\").Replace("\\"", "\\\\\\"");
        return string.Format("{{\\"processName\\":\\"{0}.exe\\",\\"windowTitle\\":\\"{1}\\",\\"isElevated\\":{2}}}", safeProc, safeTitle, elevated ? "true" : "false");
    }
}
"@
[Win32Focus]::Inspect()
`;

async function runPowerShell(script) {
  if (process.platform !== 'win32') return '';
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { windowsHide: true, timeout: 4000 }
  );
  return stdout.trim();
}

async function getForegroundWindowInfo() {
  if (process.platform === 'win32') {
    try {
      const raw = await runPowerShell(FOREGROUND_SCRIPT);
      return JSON.parse(raw);
    } catch {
      return { processName: 'Unknown', windowTitle: '', isElevated: false };
    }
  }

  if (process.platform === 'darwin') {
    try {
      const script =
        'tell application "System Events" to get {name of first application process whose frontmost is true, name of front window of (first application process whose frontmost is true)}';
      const { stdout } = await execFileAsync('osascript', ['-e', script], { timeout: 3000 });
      const [procName = 'Unknown', windowTitle = ''] = stdout.trim().split(', ');
      return { processName: procName, windowTitle, isElevated: false };
    } catch {
      try {
        const { stdout } = await execFileAsync(
          'osascript',
          ['-e', 'tell application "System Events" to get name of first application process whose frontmost is true'],
          { timeout: 3000 }
        );
        return { processName: stdout.trim() || 'Unknown', windowTitle: '', isElevated: false };
      } catch {
        return { processName: 'Unknown', windowTitle: '', isElevated: false };
      }
    }
  }

  if (process.platform === 'linux') {
    try {
      const { stdout: winId } = await execFileAsync('xdotool', ['getactivewindow'], { timeout: 2000 });
      const { stdout: title } = await execFileAsync('xdotool', ['getwindowname', winId.trim()], { timeout: 2000 });
      const { stdout: pid } = await execFileAsync('xdotool', ['getwindowpid', winId.trim()], { timeout: 2000 });
      const { stdout: procName } = await execFileAsync('ps', ['-p', pid.trim(), '-o', 'comm='], { timeout: 2000 });
      return { processName: procName.trim() || 'Unknown', windowTitle: title.trim(), isElevated: false };
    } catch {
      return { processName: 'Unknown', windowTitle: '', isElevated: false };
    }
  }

  return { processName: 'Unknown', windowTitle: '', isElevated: false };
}

async function sendShortcutKeys(keysExpression) {
  if (process.platform === 'win32') {
    const escaped = keysExpression.replace(/'/g, "''");
    const script = `
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.SendKeys]::SendWait('${escaped}')
`;
    await runPowerShell(script);
    return;
  }

  if (process.platform === 'darwin') {
    const isCopy = keysExpression === '^c';
    const keyChar = isCopy ? 'c' : 'v';
    await execFileAsync(
      'osascript',
      ['-e', `tell application "System Events" to keystroke "${keyChar}" using command down`],
      { timeout: 3000 }
    );
    return;
  }

  if (process.platform === 'linux') {
    const xKey =
      keysExpression === '+{INSERT}'
        ? 'shift+Insert'
        : keysExpression === '^c'
        ? 'ctrl+c'
        : 'ctrl+v';
    await execFileAsync('xdotool', ['key', '--clearmodifiers', xKey], { timeout: 3000 });
  }
}

async function insertTextIntoActiveWindow({ clipboard, text, restoreClipboard = true, terminalSafe = true }) {
  const fg = await getForegroundWindowInfo();
  const baseProc = (fg.processName || '').replace(/\.exe$|\.app$/i, '').toLowerCase();
  const isTerminal = TERMINAL_PROCESSES.has(baseProc);
  const safeText = terminalSafe && isTerminal ? text.replace(/[\r\n]+$/g, '') : text;

  const previousClipboard = restoreClipboard ? clipboard.readText() : '';
  clipboard.writeText(safeText);

  if (fg.isElevated) {
    return { inserted: false, method: 'clipboard-fallback-elevated', target: fg };
  }

  try {
    await sendShortcutKeys(isTerminal && process.platform !== 'darwin' ? '+{INSERT}' : '^v');
    if (restoreClipboard) {
      setTimeout(() => {
        try {
          clipboard.writeText(previousClipboard);
        } catch {
          // ignore transient clipboard lock
        }
      }, 180);
    }
    const method =
      process.platform === 'darwin'
        ? 'cmd-v'
        : isTerminal
        ? 'shift-insert'
        : 'ctrl-v';
    return { inserted: true, method, target: fg };
  } catch {
    return { inserted: false, method: 'clipboard-fallback-error', target: fg };
  }
}

async function captureSelection({ clipboard }) {
  const previousClipboard = clipboard.readText();
  clipboard.writeText('');
  try {
    await sendShortcutKeys('^c');
    await new Promise((r) => setTimeout(r, 90));
    const selectedText = clipboard.readText();
    clipboard.writeText(previousClipboard);
    return { selectedText };
  } catch {
    clipboard.writeText(previousClipboard);
    return { selectedText: '' };
  }
}

module.exports = {
  getForegroundWindowInfo,
  insertTextIntoActiveWindow,
  captureSelection,
};
