// Gera os ícones PNG do PWA a partir de um SVG, usando o navegador instalado.
import { chromium } from '@playwright/test';
import { browserChannel } from './browser-channel.mjs';

const glyph = `
  <path d="M148 196h216l22 228H126Z" fill="#fff"/>
  <path d="M200 228v-60a56 56 0 0 1 112 0v60" fill="none" stroke="#fff" stroke-width="28" stroke-linecap="round"/>
  <path d="m206 312 38 38 68-72" fill="none" stroke="#9d1f55" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>`;

const svg = (maskable) => `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
    <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="#9d1f55"/>
    <g transform="${maskable ? 'translate(51.2 51.2) scale(0.8)' : ''}">${glyph}</g>
  </svg>`;

const browser = await chromium.launch({ channel: browserChannel() });
const page = await browser.newPage();
for (const [name, size, maskable] of [
  ['icon-192', 192, false],
  ['icon-512', 512, false],
  ['icon-maskable-512', 512, true],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;height:100%}svg{display:block}</style>${svg(maskable)}`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
}
await browser.close();
