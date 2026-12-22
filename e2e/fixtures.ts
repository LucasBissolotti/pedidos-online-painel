import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

/** Quarta-feira às 19h em São Paulo: as duas lojas estão abertas. */
export const OPEN_TIME = new Date('2026-12-23T19:00:00-03:00');

export const test = base.extend<{ problems: string[] }>({
  // qualquer erro de console ou arquivo não encontrado (ex.: caminho base errado) derruba o teste
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
      await page.clock.setFixedTime(OPEN_TIME);
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

export async function expectNoHorizontalScroll(page: Page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra, `rolagem horizontal em ${page.url()}`).toBe(0);
}

export const column = (page: Page, name: string) =>
  page.getByRole('region', { name: new RegExp(`^${name}`) });

export async function addSimpleProduct(page: Page, name: string) {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Adicionar/ }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

export async function fillContact(page: Page) {
  await page.getByLabel('Nome').fill('Cliente Playwright');
  await page.getByLabel('Telefone').fill('(00) 90000-1234');
}

export const useStaff = async (page: Page) => {
  await page.getByText('Atendente', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Atendente' })).toBeChecked();
};
