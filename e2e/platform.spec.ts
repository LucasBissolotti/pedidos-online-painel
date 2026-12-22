import {
  addSimpleProduct,
  expect,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
  fillContact,
  test,
} from './fixtures';

test('tela Segurança mostra o resultado real dos testes e as migrações', async ({ page }) => {
  await page.goto('./seguranca/');
  const summary = await page.locator('.test-summary strong').innerText();
  const [, passed, total] = /(\d+) de (\d+) passaram/.exec(summary)!;
  expect(passed).toBe(total);
  expect(Number(total)).toBeGreaterThan(30);
  await page.getByText('0002_rls.sql').click();
  await expect(page.getByText('create policy "equipe lê pedidos da própria loja"')).toBeVisible();
});

test('PGlite no navegador: uma loja não lê a outra e o preço enviado é ignorado', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./seguranca/');
  await page.getByRole('button', { name: 'Carregar banco no navegador' }).focus();
  await page.keyboard.press('Enter');
  const who = page.getByLabel('Quem está perguntando');
  await expect(who).toBeVisible({ timeout: 90_000 });
  // o botão de carregar sumiu: o foco segue para o banco
  await expect(who).toBeFocused();
  const what = page.getByLabel('O que tentar');
  const run = page.getByRole('button', { name: 'Executar' });
  const result = page.locator('.playground-result');
  const attempt = async (person: string, action: string) => {
    await who.selectOption({ label: person });
    await what.selectOption({ label: action });
    await run.click();
  };

  await attempt('Atendente da Confeitaria Doce Exemplo', 'Ler pedidos da Lanches Modelo');
  await expect(result).toContainText('0 linhas');
  await attempt('Dono da Lanches Modelo', 'Ler pedidos da Lanches Modelo');
  await expect(result.locator('tbody tr')).toHaveCount(5);
  await attempt('Visitante anônimo', 'Ler pedidos da Lanches Modelo');
  await expect(result).toContainText('permission denied');
  await attempt('Atendente da Lanches Modelo', 'Ver faturamento da Lanches Modelo');
  await expect(result).toContainText('forbidden');
  await attempt('Visitante anônimo', 'Enviar pedido com preço adulterado (R$ 0,01)');
  await expect(result).toContainText('"total_cents":2100');
  await expectNoAxeViolations(page);
});

test.describe('PWA', () => {
  test.use({ serviceWorkers: 'allow' });

  test('manifest e service worker respeitam o caminho base e a vitrine abre sem rede', async ({
    page,
    context,
    request,
  }) => {
    await page.goto('./');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe('/pedidos-online-painel/manifest.webmanifest');
    const manifest = await (await request.get(`http://localhost:4313${href}`)).json();
    for (const icon of manifest.icons) {
      const url = new URL(icon.src, `http://localhost:4313${href}`);
      expect((await request.get(url.href)).ok()).toBe(true);
    }

    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toBe('http://localhost:4313/pedidos-online-painel/');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.product-card').first()).toBeVisible();
    // página ainda não visitada, servida pelo que foi guardado na instalação
    await page.goto('./painel/');
    await expect(page.locator('.order-card').first()).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe('celular', () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

  test('pede pelo celular sem rolagem horizontal em nenhuma tela', async ({ page }) => {
    const noOverflow = () => expectNoHorizontalScroll(page);

    await page.goto('./');
    await expect(page.locator('.product-card').first()).toBeVisible();
    await noOverflow();
    await addSimpleProduct(page, 'Cupcake de baunilha');
    await page.getByRole('link', { name: /Ver carrinho/ }).click();
    await page.getByText('Entrega', { exact: true }).click();
    await noOverflow();
    await page.getByText('Retirada', { exact: true }).click();
    await fillContact(page);
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page.getByRole('heading', { name: /enviado/ })).toBeVisible();
    await noOverflow();
    await expectNoAxeViolations(page);

    for (const path of ['./painel/', './painel/produtos/', './painel/relatorio/', './seguranca/']) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeAttached();
      await expect(page.locator('.loading')).toHaveCount(0);
      await noOverflow();
    }
  });
});
