// Gera os ícones PNG do PWA: o nome do app nas letras e cores das duas lojas.
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { browserChannel } from './browser-channel.mjs';

const font = (family, file) =>
  `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${readFileSync(
    `node_modules/@fontsource/${file}`,
  ).toString('base64')}) format('woff2')}`;

const fonts =
  font('Young Serif', 'young-serif/files/young-serif-latin-400-normal.woff2') +
  font('Anton', 'anton/files/anton-latin-400-normal.woff2');

// metade confeitaria, metade lanchonete; no ícone "maskable" o texto fica na área segura
const svg = (maskable) => `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
    <rect width="512" height="512" rx="${maskable ? 0 : 96}" fill="#2e0c26"/>
    <path d="M0 262H512V${maskable ? 512 : 416}${maskable ? 'H0Z' : 'Q512 512 416 512H96Q0 512 0 416Z'}" fill="#f4b81e"/>
    <g transform="${maskable ? 'translate(51.2 51.2) scale(0.8)' : ''}" text-anchor="middle">
      <text x="256" y="196" font-family="Young Serif" font-size="118" fill="#f9d977">Pedidos</text>
      <text x="256" y="426" font-family="Anton" font-size="150" letter-spacing="6" fill="#1a1817">DEMO</text>
    </g>
  </svg>`;

const browser = await chromium.launch({ channel: browserChannel() });
const page = await browser.newPage();
for (const [name, size, maskable] of [
  ['icon-192', 192, false],
  ['icon-512', 512, false],
  ['icon-maskable-512', 512, true],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>${fonts}html,body{margin:0;height:100%}svg{display:block}</style>${svg(maskable)}`);
  await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load())));
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
}
await browser.close();
