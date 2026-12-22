// Gera as imagens e o GIF do README a partir do build (rode `npm run build` antes).
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import gifenc from 'gifenc';
import { PNG } from 'pngjs';
import { browserChannel } from './browser-channel.mjs';

const { GIFEncoder, quantize, applyPalette } = gifenc;
const BASE = 'http://localhost:4313/pedidos-online-painel/';
// horário em que as duas lojas estão abertas, para as imagens saírem sempre iguais
const TIME = new Date('2026-12-23T19:00:00-03:00');

const server = spawn(process.execPath, ['scripts/serve.mjs'], { stdio: 'ignore' });
const browser = await chromium.launch({ channel: browserChannel() });

async function open(options) {
  const context = await browser.newContext({
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    serviceWorkers: 'block',
    ...options,
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(TIME);
  return page;
}

async function ready(page, path, selector) {
  await page.goto(BASE + path);
  await page.locator(selector).first().waitFor();
  await loaded(page);
}

// fontes e fotos da primeira dobra prontas antes de fotografar a tela
async function loaded(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].filter((i) => i.loading !== 'lazy').map((i) => i.decode().catch(() => {})),
    );
  });
}

try {
  await new Promise((resolve) => setTimeout(resolve, 600));

  const desktop = await open({ viewport: { width: 1280, height: 800 } });
  await ready(desktop, '', '.product-card');
  await desktop.screenshot({ path: 'docs/vitrine.png' });
  await ready(desktop, 'painel/', '.order-card');
  await desktop.screenshot({ path: 'docs/painel.png' });

  const phone = await open({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1.5 });
  await ready(phone, '?loja=lanches-modelo', '.product-card');
  await phone.getByRole('button', { name: 'Burger clássico' }).click();
  await phone.getByRole('dialog').getByLabel('Bacon').check();
  // mostra o fim da foto, o preço e as escolhas na mesma imagem
  await phone.locator('.dialog-body').evaluate((body) => body.scrollTo(0, 40));
  await loaded(phone);
  await phone.screenshot({ path: 'docs/celular.png' });

  // GIF do fluxo: pedido na vitrine até o painel
  const page = await open({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.625 });
  const frames = [];
  const toast = page.locator('.toast');
  // cada quadro sai do topo da tela e sem o aviso flutuante de um passo anterior
  const frame = async (delay, { keepToast = false } = {}) => {
    if (!keepToast) await toast.waitFor({ state: 'detached' });
    await page.evaluate(() => window.scrollTo(0, 0));
    await loaded(page);
    await page.waitForTimeout(350);
    frames.push({ png: PNG.sync.read(await page.screenshot()), delay });
  };
  const dialog = page.getByRole('dialog');

  // fora de cena: adianta os pedidos de exemplo em aberto, para o pedido do GIF
  // aparecer no alto das colunas "Novo" e "Em preparo"
  await ready(page, 'painel/', '.order-card');
  for (const label of [/Iniciar preparo/, /Marcar pronto/]) {
    const buttons = page.getByRole('button', { name: label });
    for (let left = await buttons.count(); left > 0; left--) {
      await buttons.first().click();
      await page.waitForFunction(
        ([pattern, expected]) =>
          [...document.querySelectorAll('.order-card button')].filter((b) =>
            b.textContent.startsWith(pattern),
          ).length === expected,
        [label.source, left - 1],
      );
    }
  }

  await ready(page, '', '.product-card');
  await frame(1600);
  await page.getByRole('button', { name: 'Bolo de chocolate' }).click();
  await dialog.getByLabel('2 kg').check();
  await dialog.getByLabel('Morangos').check();
  await frame(1800);
  await dialog.getByRole('button', { name: /^Adicionar/ }).click();
  await toast.waitFor();
  await frame(1500, { keepToast: true });
  await page.getByRole('link', { name: /Ver carrinho/ }).click();
  await page.getByLabel('Nome').fill('Cliente Exemplo');
  await page.getByLabel('Telefone').fill('(00) 90000-0000');
  await frame(2000);
  await page.getByRole('button', { name: 'Enviar pedido' }).click();
  await page.getByRole('heading', { name: /enviado/ }).waitFor();
  await frame(2000);
  await page.getByRole('link', { name: 'Ver no painel' }).click();
  await page.locator('.order-card').first().waitFor();
  await frame(2000);
  const card = page.locator('.order-card', { hasText: 'Cliente Exemplo' });
  await card.getByRole('button', { name: /Iniciar preparo/ }).click();
  await toast.waitFor();
  await frame(2200);
  await page.getByRole('link', { name: 'Relatório' }).click();
  await page.locator('.top-products li').first().waitFor();
  await frame(2400);

  const gif = GIFEncoder();
  for (const { png, delay } of frames) {
    const palette = quantize(png.data, 256);
    gif.writeFrame(applyPalette(png.data, palette), png.width, png.height, { palette, delay });
  }
  gif.finish();
  writeFileSync('docs/fluxo.gif', gif.bytes());
  console.log('Imagens salvas em docs/.');
} finally {
  await browser.close();
  server.kill();
}
