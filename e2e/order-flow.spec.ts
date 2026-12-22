import { readFileSync } from 'node:fs';
import { addSimpleProduct, column, expect, fillContact, OPEN_TIME, test, useStaff } from './fixtures';

test('pede com variação e adicional, vê no painel e muda o status', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Confeitaria Doce Exemplo');
  await expect(page.getByText('Aberto até 20:00')).toBeVisible();

  await page.getByRole('button', { name: 'Bolo de chocolate' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('2 kg').check();
  await dialog.getByLabel('Morangos').check();
  await dialog.getByLabel('Observação').fill('Escrever parabéns');
  await dialog.getByRole('button', { name: 'Adicionar · R$ 132,00' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'adicionado' })).toHaveText(
    '1x Bolo de chocolate adicionado ao carrinho.',
  );

  await page.getByRole('link', { name: /Ver carrinho/ }).click();
  await fillContact(page);
  await page.getByText('Entrega', { exact: true }).click();
  await page.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'bairro' })).toBeFocused();
  await page.getByLabel('Bairro').selectOption({ label: 'Jardim das Flores (R$ 9,00)' });
  await page.getByLabel('Endereço').fill('Rua Exemplo, 42');
  await expect(page.locator('.totals .total dd')).toHaveText('R$ 141,00');
  await page.getByRole('button', { name: 'Enviar pedido' }).click();

  const title = page.getByRole('heading', { name: /Pedido #\w+ enviado/ });
  await expect(title).toBeVisible();
  const code = /#(\w+)/.exec(await title.innerText())![1]!;
  await expect(page).toHaveURL(/\/pedidos-online-painel\/pedido\/\?id=/);

  await page.getByRole('button', { name: 'Copiar resumo' }).click();
  await expect(page.getByText('Resumo copiado.')).toBeVisible();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain('Total: R$ 141,00');
  expect(clipboard).not.toContain('90000-1234');

  await page.getByRole('link', { name: 'Ver no painel' }).click();
  const card = page.locator('.order-card', { hasText: `#${code}` });
  await expect(column(page, 'Novo').locator('.order-card', { hasText: `#${code}` })).toBeVisible();
  await expect(card).toContainText('Escrever parabéns');
  await expect(card).toContainText('R$ 141,00');

  await card.getByRole('button', { name: /Iniciar preparo/ }).click();
  await expect(column(page, 'Em preparo').locator('.order-card', { hasText: `#${code}` })).toBeVisible();
  // o foco acompanha o cartão até a nova coluna
  await expect(card.getByRole('heading', { name: `#${code}` })).toBeFocused();
  await card.getByRole('button', { name: /Marcar pronto/ }).click();
  await card.getByRole('button', { name: /Marcar entregue/ }).click();
  await expect(column(page, 'Entregue').locator('.order-card', { hasText: `#${code}` })).toBeVisible();
  await expect(card.getByRole('button')).toHaveCount(0);

  // continua lá depois de recarregar
  await page.reload();
  await expect(column(page, 'Entregue').locator('.order-card', { hasText: `#${code}` })).toBeVisible();
});

test('cancela um pedido só depois de confirmar', async ({ page }) => {
  await page.goto('./painel/');
  const novo = column(page, 'Novo');
  await expect(novo.locator('.order-card')).toHaveCount(2);
  const first = novo.locator('.order-card').first();
  await first.getByRole('button', { name: /^Cancelar/ }).click();
  await first.getByRole('button', { name: 'Voltar' }).click();
  await expect(novo.locator('.order-card')).toHaveCount(2);
  await first.getByRole('button', { name: /^Cancelar/ }).click();
  await first.getByRole('button', { name: 'Sim, cancelar' }).click();
  await expect(novo.locator('.order-card')).toHaveCount(1);
  await expect(column(page, 'Cancelado').locator('.order-card')).toHaveCount(2);
});

test('pausar, criar e editar produto reflete na vitrine', async ({ page }) => {
  await page.goto('./painel/produtos/');
  await page.getByRole('button', { name: 'Pausar Brownie com nozes' }).click();
  await expect(page.locator('[data-product="Brownie com nozes"]')).toContainText('Pausado');

  await page.getByRole('button', { name: 'Novo produto' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('preço');
  await dialog.getByLabel('Nome').fill('Pudim de leite');
  await dialog.getByLabel('Preço base').fill('15,50');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('[data-product="Pudim de leite"]')).toContainText('R$ 15,50');

  await page.getByRole('button', { name: 'Editar Pudim de leite' }).click();
  await dialog.getByLabel('Preço base').fill('17');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('[data-product="Pudim de leite"]')).toContainText('R$ 17,00');

  await page.getByRole('link', { name: 'Vitrine' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pudim de leite' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Brownie com nozes' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Restaurar dados' }).click();
  await expect(page.getByRole('button', { name: 'Brownie com nozes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pudim de leite' })).toHaveCount(0);
});

test('produto pausado depois de ir ao carrinho bloqueia o envio', async ({ page }) => {
  await page.goto('./');
  await addSimpleProduct(page, 'Cupcake de baunilha');
  await page.getByRole('link', { name: 'Painel' }).click();
  await page.getByRole('link', { name: 'Produtos' }).click();
  await page.getByRole('button', { name: 'Pausar Cupcake de baunilha' }).click();
  await page.getByRole('link', { name: /Carrinho/ }).click();
  await expect(page.getByText('Indisponível no momento')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar pedido' })).toBeDisabled();
});

test('atendente muda status, mas não edita produtos nem vê faturamento', async ({ page }) => {
  await page.goto('./painel/');
  await useStaff(page);
  const before = await column(page, 'Em preparo').locator('.order-card').count();
  await column(page, 'Novo').getByRole('button', { name: /Iniciar preparo/ }).first().click();
  await expect(column(page, 'Em preparo').locator('.order-card')).toHaveCount(before + 1);

  await page.getByRole('link', { name: 'Produtos' }).click();
  await expect(page.getByText('O atendente vê os produtos')).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Novo produto|Editar|Pausar)/ })).toHaveCount(0);

  await page.getByRole('link', { name: 'Relatório' }).click();
  await expect(page.getByRole('heading', { name: 'Relatório restrito' })).toBeVisible();
  await expect(page.getByText('Ticket médio')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Baixar CSV' })).toHaveCount(0);
});

test('cada loja enxerga apenas os próprios pedidos', async ({ page }) => {
  await page.goto('./painel/');
  await expect(page.locator('.order-card').first()).toBeVisible();
  const doce = await page.locator('.order-card h3').allInnerTexts();

  await page.getByLabel('Loja de demonstração').selectOption({ label: 'Lanches Modelo' });
  await expect(page.getByLabel('Loja de demonstração').locator('option:checked')).toHaveText('Lanches Modelo');
  await expect(page.locator('.order-card').first()).toBeVisible();
  const lanches = await page.locator('.order-card h3').allInnerTexts();
  expect(lanches.filter((code) => doce.includes(code))).toEqual([]);
});

test('relatório mostra os números e baixa o CSV', async ({ page }) => {
  await page.goto('./painel/relatorio/?loja=lanches-modelo');
  await expect(page.getByRole('heading', { name: 'Mais pedidos' })).toBeVisible();
  await expect(page.locator('.top-products li')).toHaveCount(5);
  await page.getByRole('button', { name: '30 dias' }).click();
  await page.getByText('Ver como tabela').click();
  await expect(page.locator('tbody tr')).toHaveCount(30);

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar CSV' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('vendas-lanches-modelo-30d.csv');
  const csv = readFileSync(await download.path(), 'utf8');
  expect(csv.replace('\ufeff', '').split('\r\n')[0]).toBe(
    'data;hora;pedido;status;modalidade;itens;taxa_entrega;total',
  );
  expect(csv.split('\r\n').length).toBeGreaterThan(100);
});

test('loja fechada bloqueia o envio, com simulação explícita para a demonstração', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T23:30:00-03:00'));
  await page.goto('./');
  await expect(page.getByText('Fechado, abre amanhã às 09:00')).toBeVisible();
  await addSimpleProduct(page, 'Suco de laranja');
  await page.getByRole('link', { name: /Carrinho/ }).click();
  await expect(page.getByRole('button', { name: 'Enviar pedido' })).toBeDisabled();
  await page.getByRole('button', { name: 'Simular loja aberta' }).click();
  await fillContact(page);
  await page.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(page.getByRole('heading', { name: /enviado/ })).toBeVisible();
});

test('a outra loja funciona depois da meia-noite', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T00:30:00-03:00'));
  await page.goto('./?loja=lanches-modelo');
  await expect(page.getByText('Aberto até 01:00')).toBeVisible();
});

test('busca e categorias filtram o cardápio, com estado vazio', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('searchbox').fill('limao');
  await expect(page.locator('.product-card')).toHaveCount(1);
  await page.getByRole('searchbox').fill('pizza');
  await expect(page.getByText('Nada encontrado para “pizza”')).toBeVisible();
  await page.getByRole('button', { name: 'Ver o cardápio completo' }).click();
  await page.getByRole('button', { name: 'Bebidas' }).click();
  await expect(page.locator('.product-card')).toHaveCount(2);
});

test('o painel aberto em outra aba recebe o pedido novo sem recarregar', async ({ page, context }) => {
  await page.goto('./');
  const panel = await context.newPage();
  await panel.clock.setFixedTime(OPEN_TIME);
  await panel.goto('./painel/');
  await expect(column(panel, 'Novo').locator('.order-card')).toHaveCount(2);

  await addSimpleProduct(page, 'Torta de limão');
  await page.getByRole('link', { name: /Ver carrinho/ }).click();
  await fillContact(page);
  await page.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(page.getByRole('heading', { name: /enviado/ })).toBeVisible();

  await expect(column(panel, 'Novo').locator('.order-card')).toHaveCount(3);
});
