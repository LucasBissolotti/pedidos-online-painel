import { addSimpleProduct, expect, expectNoAxeViolations, fillContact, test } from './fixtures';
import type { Locator, Page } from '@playwright/test';

/** Aperta Tab até o foco chegar no elemento, como faria quem só usa teclado. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`o foco não chegou em ${target}`);
}

test('faz um pedido inteiro só com o teclado', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Pular para o conteúdo' })).toBeFocused();
  await page.keyboard.press('Enter');

  const product = page.getByRole('button', { name: 'Bolo de cenoura' });
  await tabTo(page, product);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(product).toBeFocused();

  await page.keyboard.press('Enter');
  await tabTo(page, dialog.getByLabel('1 kg'));
  await page.keyboard.press('ArrowDown');
  await expect(dialog.getByLabel('1,5 kg')).toBeChecked();
  await tabTo(page, dialog.getByRole('button', { name: /^Adicionar/ }));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(page.getByText('1x Bolo de cenoura adicionado ao carrinho.')).toBeVisible();

  await tabTo(page, page.getByRole('link', { name: /Ver carrinho/ }));
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByLabel('Nome'));
  await page.keyboard.type('Cliente Teclado');
  await page.keyboard.press('Tab');
  await page.keyboard.type('00 90000 0000');
  await tabTo(page, page.getByRole('button', { name: 'Enviar pedido' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /enviado/ })).toBeVisible();
});

test('o foco é visível', async ({ page }) => {
  await page.goto('./');
  const button = page.getByRole('button', { name: 'Tudo' });
  await expect(button).toBeVisible();
  await tabTo(page, button);
  await expect(button).toHaveCSS('outline-style', 'solid');
});

for (const shop of ['doce-exemplo', 'lanches-modelo']) {
  test(`axe: vitrine e produto (${shop})`, async ({ page }) => {
    await page.goto(`./?loja=${shop}`);
    await expect(page.locator('.product-card').first()).toBeVisible();
    await expectNoAxeViolations(page);
    await page.locator('.product-card button').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

test('axe: carrinho, erro e confirmação', async ({ page }) => {
  await page.goto('./carrinho/');
  await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Ir para a vitrine' }).click();
  await addSimpleProduct(page, 'Torta de limão');
  await page.getByRole('link', { name: /Ver carrinho/ }).click();
  await page.getByText('Entrega', { exact: true }).click();
  await page.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'nome' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByText('Retirada', { exact: true }).click();
  await fillContact(page);
  await page.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(page.getByRole('heading', { name: /enviado/ })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('axe: painel de pedidos, produtos e relatório', async ({ page }) => {
  await page.goto('./painel/');
  await expect(page.locator('.order-card').first()).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Produtos' }).click();
  await expect(page.locator('[data-product]').first()).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Novo produto' }).click();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Relatório' }).click();
  await expect(page.locator('.top-products li').first()).toBeVisible();
  await page.getByText('Ver como tabela').click();
  await expectNoAxeViolations(page);
});

test('axe: segurança', async ({ page }) => {
  await page.goto('./seguranca/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const summary of await page.locator('summary').all()) await summary.click();
  await expectNoAxeViolations(page);
});
