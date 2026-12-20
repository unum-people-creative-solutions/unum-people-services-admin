import { test, expect, type Page } from '@playwright/test';
import { FAKE_API_BASE, mockAuthenticatedSession } from './fixtures/tenant';
import resposta from '../src/services/__fixtures__/esteira-ao-vivo-resposta.json';

/**
 * esteira-ao-vivo S1: a tela Esteira no celular (375 px) e no PC (1280 px).
 * A rota da API é interceptada com a fixture do contrato (door 3 do plano da API).
 */

async function abrirComAApiFalsa(page: Page, corpo: unknown, caminho: string) {
  await mockAuthenticatedSession(page);
  // Tudo o que a página inicial pede e não é a esteira volta vazio: o teste é do menu e da largura.
  await page.route(`${FAKE_API_BASE}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.route(`${FAKE_API_BASE}/admin/dashboard/esteira`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) }),
  );
  await page.goto(caminho);
}

// Textos sem espaço: o pior caso para quebra de linha.
function respostaComTextosLongos() {
  const copia = structuredClone(resposta);
  copia.esteira.execucoes[0].titulo = 'T'.repeat(160);
  copia.esteira.execucoes[0].acao = { texto: 'a'.repeat(120), em: '2026-12-17T22:00:12Z' };
  copia.esteira.fila[0].titulo = 'F'.repeat(160);
  return copia;
}

async function semRolagemHorizontal(page: Page) {
  const medidas = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    janela: window.innerWidth,
  }));
  expect(medidas.documento).toBe(medidas.janela);
}

test.describe('Esteira no celular', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('375 px: botão de menu, Esteira', async ({ page }) => {
    await abrirComAApiFalsa(page, resposta, '/dashboard');
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.getByRole('navigation').getByRole('link', { name: 'Esteira' }).click();

    await expect(page).toHaveURL(/\/dashboard\/esteira$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Esteira' })).toBeVisible();
    // O menu fecha: o botão volta a oferecer "Abrir menu".
    await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeVisible();
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Esteira' })).not.toBeInViewport();
  });

  test('375 px: título de 160 caracteres, ação de 120 e o comando do instalador sem rolagem lateral', async ({ page }) => {
    await abrirComAApiFalsa(page, respostaComTextosLongos(), '/dashboard/esteira');
    await expect(page.getByRole('heading', { level: 2, name: 'Máquina' })).toBeVisible();
    await expect(page.getByText('T'.repeat(160))).toBeVisible();
    await expect(page.getByText('a'.repeat(120))).toBeVisible();
    await expect(page.locator('pre')).toContainText('git fetch origin main');
    await semRolagemHorizontal(page);
  });
});

test.describe('Esteira no PC', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('1280 px: o item Esteira está à vista', async ({ page }) => {
    await abrirComAApiFalsa(page, resposta, '/dashboard/esteira');
    await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeHidden();
    const item = page.getByRole('navigation').getByRole('link', { name: 'Esteira' });
    await expect(item).toBeInViewport();
    await expect(item).toHaveAttribute('aria-current', 'page');
  });

  test('1280 px: a mesma resposta dos textos longos sem rolagem lateral', async ({ page }) => {
    await abrirComAApiFalsa(page, respostaComTextosLongos(), '/dashboard/esteira');
    await expect(page.getByRole('heading', { level: 2, name: 'Máquina' })).toBeVisible();
    await semRolagemHorizontal(page);
  });
});
