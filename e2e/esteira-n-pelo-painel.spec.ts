import { test, expect, type Page, type Route } from '@playwright/test';
import { FAKE_API_BASE, mockAuthenticatedSession } from './fixtures/tenant';
import resposta from '../src/services/__fixtures__/esteira-n-resposta.json';

/**
 * esteira-n-pelo-painel S1: o que só um navegador mostra do seletor de 1 a 5 ao lado de Máquina:
 * o teclado, o contorno do foco, o foco durante o envio e a largura (375 px, 390 px e 1280 px).
 * As rotas da API são interceptadas: o GET devolve a fixture do plano sem pedido, e o PUT de
 * /admin/dashboard/esteira/n fica registrado (e, se o teste quiser, preso até ele liberar).
 */

const ROTA_DO_N = `${FAKE_API_BASE}/admin/dashboard/esteira/n`;

type Gancho = { corpos: unknown[]; liberar: () => void };

// `preso`: o PUT só responde quando o teste chama `liberar`.
async function abrirComAApiFalsa(page: Page, { preso = false }: { preso?: boolean } = {}): Promise<Gancho> {
  const corpos: unknown[] = [];
  let liberar: () => void = () => {};
  const liberado = new Promise<void>((ok) => {
    liberar = ok;
  });
  await mockAuthenticatedSession(page);
  // Tudo o que a página inicial pede e não é a esteira volta vazio.
  await page.route(`${FAKE_API_BASE}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  // Sem pedido: nenhum botão pressionado, então tocar em qualquer um manda o PUT.
  await page.route(`${FAKE_API_BASE}/admin/dashboard/esteira`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...resposta, n_pedido: null }),
    }),
  );
  await page.route(ROTA_DO_N, async (route: Route) => {
    const corpo = route.request().postDataJSON();
    corpos.push(corpo);
    if (preso) await liberado;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ n_pedido: { n: corpo.n, em: '2026-12-20T21:03:00Z' } }),
    });
  });
  await page.goto('/dashboard/esteira');
  await expect(page.getByRole('group', { name: 'Issues ao mesmo tempo' })).toBeVisible();
  return { corpos, liberar: () => liberar() };
}

const grupo = (page: Page) => page.getByRole('group', { name: 'Issues ao mesmo tempo' });
const botao = (page: Page, n: number) => grupo(page).getByRole('button', { name: String(n), exact: true });

// Tab até o foco chegar ao botão `n` (o teto evita um laço sem fim se ele não for alcançável).
async function tabAte(page: Page, n: number) {
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press('Tab');
    const foco = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.closest('[role="group"]')?.getAttribute('aria-label') === 'Issues ao mesmo tempo' ? el.textContent : null;
    });
    if (foco === String(n)) return;
  }
  throw new Error(`Tab não chegou ao botão ${n}`);
}

test.describe('seletor de N no teclado e no foco', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('Tab até o 4 e Enter mandam um PUT com n 4', async ({ page }) => {
    const { corpos } = await abrirComAApiFalsa(page);
    await tabAte(page, 4);
    await expect(botao(page, 4)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(botao(page, 4)).toHaveAttribute('aria-pressed', 'true');
    expect(corpos).toEqual([{ n: 4 }]);
  });

  test('Espaço no 2 manda um PUT com n 2', async ({ page }) => {
    const { corpos } = await abrirComAApiFalsa(page);
    await botao(page, 2).focus();
    await page.keyboard.press('Space');
    await expect(botao(page, 2)).toHaveAttribute('aria-pressed', 'true');
    expect(corpos).toEqual([{ n: 2 }]);
  });

  test('o foco no botão mostra contorno de pelo menos 2 px', async ({ page }) => {
    await abrirComAApiFalsa(page);
    await tabAte(page, 3);
    const contorno = await botao(page, 3).evaluate((el) => {
      const css = getComputedStyle(el);
      return { largura: parseFloat(css.outlineWidth), estilo: css.outlineStyle, sombra: css.boxShadow };
    });
    const contornoVisivel = contorno.estilo !== 'none' && contorno.largura >= 2;
    const sombraVisivel = contorno.sombra !== 'none' && contorno.sombra !== '';
    expect(contornoVisivel || sombraVisivel).toBe(true);
  });

  test('durante o envio os botões ficam disabled e o foco continua no botão tocado', async ({ page }) => {
    const { corpos, liberar } = await abrirComAApiFalsa(page, { preso: true });
    await tabAte(page, 4);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Salvando 4…' })).toBeVisible();
    expect(corpos).toEqual([{ n: 4 }]);
    for (const n of [1, 2, 3, 4, 5]) await expect(botao(page, n)).toBeDisabled();
    const foco = await page.evaluate(() => document.activeElement?.textContent ?? null);
    expect(foco).toBe('4');
    // Um clique no 5 enquanto espera não manda outro PUT.
    await botao(page, 5).click({ force: true });
    expect(corpos).toEqual([{ n: 4 }]);
    liberar();
    await expect(botao(page, 4)).toBeEnabled();
  });
});

// A faixa do título: o grupo começa à direita do `Máquina` e as duas caixas se sobrepõem na vertical.
async function caixas(page: Page) {
  return page.evaluate(() => {
    const secao = Array.from(document.querySelectorAll('section')).find(
      (s) => s.querySelector('h2')?.textContent === 'Máquina',
    )!;
    const titulo = secao.querySelector('h2')!.getBoundingClientRect();
    const grupoEl = secao.querySelector('[role="group"]')!;
    const grupo = grupoEl.getBoundingClientRect();
    const botoes = Array.from(grupoEl.querySelectorAll('button')).map((b) => {
      const r = b.getBoundingClientRect();
      return { largura: r.width, altura: r.height };
    });
    return {
      titulo: { esquerda: titulo.left, direita: titulo.right, topo: titulo.top, base: titulo.bottom },
      grupo: { esquerda: grupo.left, direita: grupo.right, topo: grupo.top, base: grupo.bottom },
      botoes,
      documento: document.documentElement.scrollWidth,
      janela: window.innerWidth,
    };
  });
}

for (const largura of [375, 390, 1280]) {
  test.describe(`seletor de N em ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: largura < 768 ? 812 : 800 } });

    test(`${largura} px: o grupo fica na faixa do título Máquina, com botões de 44 por 44 px e sem rolagem lateral`, async ({ page }) => {
      await abrirComAApiFalsa(page);
      const c = await caixas(page);
      expect(c.grupo.esquerda).toBeGreaterThanOrEqual(c.titulo.direita);
      expect(c.grupo.topo).toBeLessThan(c.titulo.base);
      expect(c.titulo.topo).toBeLessThan(c.grupo.base);
      expect(c.botoes).toHaveLength(5);
      for (const b of c.botoes) {
        expect(b.largura).toBeGreaterThanOrEqual(44);
        expect(b.altura).toBeGreaterThanOrEqual(44);
      }
      expect(c.documento).toBe(c.janela);
    });
  });
}
