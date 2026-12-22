import type { Page } from '@playwright/test';
import { expect, expectNoHorizontalScroll, test } from './fixtures';

// fonte mais larga que a do sistema, como a que o Linux pode usar no lugar dela
const WIDE_FONT = '*{font-family:Verdana,sans-serif!important;line-height:1.55!important}';

const chartProblems = (page: Page) =>
  page.locator('.chart').evaluate((chart) => {
    const box = chart.getBoundingClientRect();
    const bars = [...chart.querySelectorAll('.chart-bar')].map((b) => b.getBoundingClientRect());
    const labels = [...chart.querySelectorAll('.chart-label')]
      .filter((label) => label.textContent)
      .map((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return { text: label.textContent, rect: range.getBoundingClientRect() };
      });
    const widths = bars.map((b) => b.width);
    const problems: string[] = [];
    if (Math.max(...widths) - Math.min(...widths) > 0.5) {
      problems.push(`larguras de ${Math.min(...widths)} a ${Math.max(...widths)}`);
    }
    bars.forEach((bar, i) => {
      if (i && bar.left < bars[i - 1]!.right) problems.push(`barra ${i} sobreposta`);
    });
    labels.forEach(({ text, rect }, i) => {
      if (rect.left < box.left - 0.5 || rect.right > box.right + 0.5) problems.push(`${text} cortado`);
      if (i && rect.left < labels[i - 1]!.rect.right) problems.push(`${text} sobreposto`);
    });
    return problems;
  });

for (const width of [360, 375, 390, 412, 430, 768, 1366]) {
  for (const wide of [false, true]) {
    test(`gráfico de vendas em ${width}px${wide ? ' com fonte larga' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('./painel/relatorio/');
      if (wide) await page.addStyleTag({ content: WIDE_FONT });
      for (const days of [7, 30]) {
        await page.getByRole('button', { name: `${days} dias` }).click();
        await expect(page.locator('.chart-slot')).toHaveCount(days);
        expect(await chartProblems(page), `${days} dias`).toEqual([]);
      }
      await expectNoHorizontalScroll(page);
    });
  }
}

for (const width of [360, 375, 430]) {
  test(`a matriz de permissões mostra as quatro colunas em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./seguranca/');
    const box = page.locator('.matrix').locator('..');
    const hidden = () => box.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(await hidden()).toBe(0);
    await page.addStyleTag({ content: WIDE_FONT });
    expect(await hidden(), 'com fonte larga').toBe(0);
    await expectNoHorizontalScroll(page);
  });
}

test('com a loja fechada o painel avisa que os pedidos são fictícios', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T04:00:00-03:00'));
  await page.goto('./painel/');
  const note = page.getByText('Pedidos de exemplo fictícios, gerados a partir da hora atual');
  await expect(note).toBeVisible();
  await page.getByRole('link', { name: 'Relatório' }).click();
  await expect(page.getByRole('heading', { name: 'Relatório de vendas' })).toBeVisible();
  await expect(note).toBeVisible();
  await page.getByRole('link', { name: 'Produtos' }).click();
  await expect(page.getByRole('button', { name: 'Novo produto' })).toBeVisible();
  await expect(note).toHaveCount(0);
});
