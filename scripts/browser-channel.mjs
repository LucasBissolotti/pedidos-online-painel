// Qual navegador o Playwright usa: na CI, o Chromium baixado por ele; fora dela,
// o Google Chrome instalado ou, num Windows sem Chrome, o Microsoft Edge.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function browserChannel() {
  if (process.env.CI) return undefined;
  if (process.env.PW_CHANNEL) return process.env.PW_CHANNEL;
  if (process.platform !== 'win32') return 'chrome';
  const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA];
  const hasChrome = roots.some(
    (root) => root && existsSync(join(root, 'Google', 'Chrome', 'Application', 'chrome.exe')),
  );
  return hasChrome ? 'chrome' : 'msedge';
}
