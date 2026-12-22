import {
  addSimpleProduct,
  column,
  expect,
  expectNoHorizontalScroll,
  fillContact,
  test,
} from './fixtures';

// nome de produto e observação sem nenhum espaço, no tamanho máximo que os campos aceitam
const LONG_NAME = 'Supercalifragilistico'.repeat(4).slice(0, 80);
const LONG_NOTE = 'x'.repeat(200);

for (const viewport of [
  { width: 375, height: 740 },
  { width: 1280, height: 800 },
]) {
  test(`texto longo sem espaços não empurra a página para o lado (${viewport.width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('./painel/produtos/');
    await page.getByRole('button', { name: 'Novo produto' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome').fill(LONG_NAME);
    await dialog.getByLabel('Descrição').fill('d'.repeat(240));
    await dialog.getByLabel('Preço base').fill('10');
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.locator(`[data-product="${LONG_NAME}"]`)).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.getByRole('link', { name: 'Vitrine' }).click();
    await expect(page.getByRole('searchbox')).toBeVisible();
    await page.getByRole('button', { name: LONG_NAME }).click();
    await dialog.getByLabel('Observação').fill(LONG_NOTE);
    const inside = await dialog
      .locator('.dialog-body')
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(inside, 'rolagem horizontal dentro do diálogo').toBe(0);
    for (let i = 1; i < 40; i++) {
      await dialog.getByRole('button', { name: 'Aumentar quantidade' }).click();
    }
    await dialog.getByRole('button', { name: /^Adicionar/ }).click();
    const toast = await page.locator('.toast').boundingBox();
    expect(toast!.x).toBeGreaterThanOrEqual(0);
    expect(toast!.x + toast!.width).toBeLessThanOrEqual(viewport.width);
    await expectNoHorizontalScroll(page);

    await page.getByRole('link', { name: /Ver carrinho/ }).click();
    await expect(page.getByRole('heading', { name: 'Seus itens' })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expect(page.getByRole('button', { name: `Remover ${LONG_NAME}` })).toBeInViewport();

    await page.getByLabel('Nome').fill('N'.repeat(80));
    await page.getByLabel('Telefone').fill('(00) 90000-1234');
    await page.getByText('Entrega', { exact: true }).click();
    await page.getByLabel('Bairro').selectOption({ index: 1 });
    await page.getByLabel('Endereço').fill('R'.repeat(160));
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page.getByRole('heading', { name: /enviado/ })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.getByRole('link', { name: 'Ver no painel' }).click();
    await expect(page.locator('.order-card', { hasText: LONG_NOTE })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.getByRole('link', { name: 'Relatório' }).click();
    await expect(page.locator('.top-products li', { hasText: LONG_NAME })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
}

test('o foco não se perde ao voltar do cancelamento', async ({ page }) => {
  await page.goto('./painel/');
  const card = column(page, 'Novo').locator('.order-card').first();
  const cancel = card.getByRole('button', { name: /^Cancelar/ });
  await cancel.focus();
  await page.keyboard.press('Enter');
  await expect(card.getByRole('button', { name: 'Voltar' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cancel).toBeFocused();
});

test('o foco não se perde no carrinho nem no envio', async ({ page }) => {
  await page.goto('./');
  await addSimpleProduct(page, 'Cupcake de baunilha');
  await addSimpleProduct(page, 'Torta de limão');
  await page.getByRole('link', { name: /Ver carrinho/ }).click();
  // o link que foi ativado sumiu junto com a vitrine
  await expect(page.locator('main')).toBeFocused();

  const stepper = page.getByRole('group', { name: 'Quantidade de Torta de limão' });
  await stepper.getByRole('button', { name: 'Aumentar quantidade' }).click();
  const decrease = stepper.getByRole('button', { name: 'Diminuir quantidade' });
  await decrease.focus();
  await page.keyboard.press('Enter');
  await expect(decrease).toBeDisabled();
  await expect(decrease).toBeFocused();

  await page.getByRole('button', { name: 'Remover Torta de limão' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Seus itens' })).toBeFocused();
  await page.getByRole('button', { name: 'Remover Cupcake de baunilha' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeFocused();

  await page.getByRole('link', { name: 'Ir para a vitrine' }).click();
  await addSimpleProduct(page, 'Torta de limão');
  await page.getByRole('link', { name: /Ver carrinho/ }).click();
  await fillContact(page);
  await page.getByRole('button', { name: 'Enviar pedido' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /enviado/ })).toBeFocused();
});

test('o foco não se perde quando o botão usado desaparece', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('searchbox').fill('pizza');
  await page.getByRole('button', { name: 'Ver o cardápio completo' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('searchbox')).toBeFocused();

  await page.getByRole('link', { name: 'Painel' }).click();
  await page.getByText('Atendente', { exact: true }).click();
  await page.getByRole('link', { name: 'Relatório' }).click();
  await page.getByRole('button', { name: /Entrar como dono/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Relatório de vendas' })).toBeFocused();

  await page.clock.setFixedTime(new Date('2026-12-23T23:30:00-03:00'));
  await page.goto('./');
  await addSimpleProduct(page, 'Suco de laranja');
  await page.getByRole('link', { name: /Carrinho/ }).click();
  // a vitrine tem um botão de mesmo nome: esperar o carrinho aparecer
  await expect(page.getByRole('heading', { name: 'Carrinho e fechamento' })).toBeVisible();
  await page.getByRole('button', { name: 'Simular loja aberta' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Nome')).toBeFocused();
});

test('?loja= escolhe a loja uma vez e não desfaz a troca ao recarregar', async ({ page }) => {
  await page.goto('./?loja=lanches-modelo');
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Lanches Modelo');
  await expect(page).not.toHaveURL(/loja=/);
  await page.getByLabel('Loja de demonstração').selectOption({ label: 'Confeitaria Doce Exemplo' });
  await expect(title).toHaveText('Confeitaria Doce Exemplo');
  await page.reload();
  await expect(title).toHaveText('Confeitaria Doce Exemplo');
});

test('a capa da loja não sugere que a retirada é cobrada', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.shop-meta')).toContainText(
    'Retirada sem taxa · Entrega a partir de R$ 6,00',
  );
});

// o evento "close" do <dialog> chega depois: fechar e reabrir em seguida não pode perder a reabertura
for (const [path, trigger] of [
  ['./', 'Bolo de cenoura'],
  ['./painel/produtos/', 'Novo produto'],
] as const) {
  test(`reabrir o diálogo logo depois de fechar mantém ele aberto (${trigger})`, async ({ page }) => {
    await page.goto(path);
    const button = page.getByRole('button', { name: trigger, exact: true });
    await button.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // fecha e clica de novo na mesma tarefa, antes de o "close" ser entregue
    const closed = await button.evaluate((el) => {
      const open = document.querySelector('dialog')!;
      const delivered = new Promise((resolve) => open.addEventListener('close', resolve, { once: true }));
      open.close();
      (el as HTMLButtonElement).click();
      return delivered.then(() => true);
    });
    expect(closed).toBe(true);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
}
