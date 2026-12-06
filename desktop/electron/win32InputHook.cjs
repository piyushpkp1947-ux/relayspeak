const { spawn } = require('node:child_process');

const VK_MAP = {
  Ctrl: [0x11], // VK_CONTROL
  Control: [0x11],
  Win: [0x5b, 0x5c], // VK_LWIN or VK_RWIN
  Super: [0x5b, 0x5c],
  Alt: [0x12], // VK_MENU
  Shift: [0x10], // VK_SHIFT
  Space: [0x20],
  Mouse3: [0x04],
  Mouse4: [0x05],
  Mouse5: [0x06],
  F1: [0x70],
  F2: [0x71],
  F3: [0x72],
  F4: [0x73],
  F5: [0x74],
  F6: [0x75],
  F7: [0x76],
  F8: [0x77],
  F9: [0x78],
  F10: [0x79],
  F11: [0x7a],
  F12: [0x7b],
  Pause: [0x13],
  Insert: [0x2d],
  ScrollLock: [0x91],
};

function parseHotkeyToVirtualKeys(combo) {
  const clean = String(combo || '').trim();
  if (!clean) return [];
  const parts = clean.split('+').map((p) => p.trim()).filter(Boolean);
  const groups = [];
  for (const part of parts) {
    if (VK_MAP[part]) {
      groups.push(VK_MAP[part]);
    } else if (/^[a-zA-Z0-9]$/.test(part)) {
      groups.push([part.toUpperCase().charCodeAt(0)]);
    } else {
      return [];
    }
  }
  return groups;
}

/**
 * Lightweight Windows virtual-key hold/release listener supporting both modifier chords
 * (e.g. Ctrl+Win) and single-key / mouse triggers (F1-F12, Mouse4/XButton1, Mouse5/XButton2).
 */
class Win32InputHook {
  constructor(onEvent) {
    this.onEvent = onEvent;
    this.child = null;
  }

  start(bindingCombo) {
    this.stop();
    if (process.platform !== 'win32') return { active: false };
    const clean = String(bindingCombo || '').trim();
    const groups = parseHotkeyToVirtualKeys(clean);
    if (groups.length === 0) {
      return { active: false };
    }

    const expr = groups
      .map((codes) => `(${codes.map((vk) => `(([VkWatcher]::GetAsyncKeyState(${vk}) -band 0x8000) -ne 0)`).join(' -or ')})`)
      .join(' -and ');

    const ps = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class VkWatcher {
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
}
"@
$down = $false
while ($true) {
  $pressed = ${expr}
  if ($pressed -and -not $down) { $down = $true; Write-Output "DOWN" }
  elseif (-not $pressed -and $down) { $down = $false; Write-Output "UP" }
  Start-Sleep -Milliseconds 35
}
`;
    this.child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk) => {
      for (const line of String(chunk).split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed === 'DOWN' || trimmed === 'UP') {
          this.onEvent?.({ action: 'pushToTalk', state: trimmed.toLowerCase(), combo: clean });
        }
      }
    });
    return { active: true, combo: clean };
  }

  stop() {
    if (this.child && !this.child.killed) {
      this.child.kill();
    }
    this.child = null;
  }
}

module.exports = { Win32InputHook, VK_MAP, parseHotkeyToVirtualKeys };
