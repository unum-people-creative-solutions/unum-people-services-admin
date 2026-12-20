import { test, expect, type Locator, type Page } from '@playwright/test';
import { FAKE_API_BASE, mockAuthenticatedSession } from './fixtures/tenant';
import resposta from '../src/services/__fixtures__/esteira-em-etapas-resposta.json';

/**
 * esteira-em-etapas S1: a largura e a geometria do trilho de 6 etapas em 375 px, 390 px e 1280 px.
 * A rota da API é interceptada com a fixture da prévia do dono (door 2 do plano da API).
 */

async function abrirComAApiFalsa(page: Page, corpo: unknown) {
  await mockAuthenticatedSession(page);
  // Tudo o que a página inicial pede e não é a esteira volta vazio: o teste é da largura do trilho.
  await page.route(`${FAKE_API_BASE}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.route(`${FAKE_API_BASE}/admin/dashboard/esteira`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) }),
  );
  await page.goto('/dashboard/esteira');
}

// Textos sem espaço: o pior caso para quebra de linha. O título de 160 é o teto da API; a ação, o de 120.
const TITULO_LONGO = 'T'.repeat(160);
const ACAO_LONGA = 'a'.repeat(120);

function respostaComTextosLongos() {
  const copia = structuredClone(resposta);
  copia.esteira.execucoes[0].titulo = TITULO_LONGO;
  copia.esteira.execucoes[0].acao = { texto: ACAO_LONGA, em: '2026-12-20T20:31:03Z' };
  copia.esteira.esperando_o_dono[0].titulo = 'P'.repeat(160);
  copia.esteira.aguardando_publicacao[0].titulo = 'D'.repeat(160);
  copia.esteira.publicadas[0].titulo = 'U'.repeat(160);
  return copia;
}

const secao = (page: Page) => page.getByRole('region', { name: /^Issues por etapa/ });
const linhas = (page: Page) => secao(page).getByRole('listitem');

async function aberta(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 812 : 800 });
  await abrirComAApiFalsa(page, respostaComTextosLongos());
  await expect(page.getByRole('heading', { level: 2, name: 'Issues por etapa (4)' })).toBeVisible();
  await expect(linhas(page)).toHaveCount(4);
}

async function semRolagemHorizontal(page: Page) {
  const medidas = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    janela: window.innerWidth,
  }));
  expect(medidas.documento).toBe(medidas.janela);
}

// Nenhum texto cortado: cada elemento da seção cabe dentro da caixa da seção (e a seção, da janela).
async function nadaCortado(page: Page) {
  const fora = await page.evaluate(() => {
    const alvo = Array.from(document.querySelectorAll('section')).find((s) =>
      s.querySelector('h2')?.textContent?.startsWith('Issues por etapa'),
    );
    if (!alvo) return { sobras: ['a seção Issues por etapa não está na página'], direita: 0, janela: 0 };
    const caixa = alvo.getBoundingClientRect();
    const sobras: string[] = [];
    for (const el of Array.from(alvo.querySelectorAll('*'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.left < caixa.left - 1 || r.right > caixa.right + 1) sobras.push(`${el.tagName} ${el.textContent?.slice(0, 20)}`);
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') {
        sobras.push(`cortado ${el.tagName} ${el.textContent?.slice(0, 20)}`);
      }
    }
    return { sobras, direita: caixa.right, janela: window.innerWidth };
  });
  expect(fora.sobras).toEqual([]);
  expect(fora.direita).toBeLessThanOrEqual(fora.janela);
}

async function textosLongosInteiros(page: Page) {
  await expect(page.getByText(TITULO_LONGO)).toBeVisible();
  await expect(page.getByText(ACAO_LONGA, { exact: false })).toBeVisible();
  await expect(page.getByText('U'.repeat(160))).toBeVisible();
}

async function caixa(alvo: Locator) {
  const box = await alvo.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

// As 3 partes da linha: a issue e o título, o trilho e o detalhe.
async function partesDaLinha(linha: Locator) {
  const partes = linha.locator(':scope > div');
  await expect(partes).toHaveCount(3);
  return { esquerda: await caixa(partes.nth(0)), trilho: await caixa(partes.nth(1)), detalhe: await caixa(partes.nth(2)), linha: await caixa(linha) };
}

test.describe('Trilho no celular', () => {
  for (const largura of [375, 390]) {
    test(`${largura} px: sem rolagem lateral, textos longos e nenhum texto cortado`, async ({ page }) => {
      await aberta(page, largura);
      await textosLongosInteiros(page);
      await semRolagemHorizontal(page);
      await nadaCortado(page);
    });

    test(`${largura} px: a linha empilha em três partes`, async ({ page }) => {
      await aberta(page, largura);
      for (let i = 0; i < 4; i++) {
        const { esquerda, trilho, detalhe, linha } = await partesDaLinha(linhas(page).nth(i));
        // A issue e o título, depois o trilho, depois o detalhe, um embaixo do outro.
        expect(esquerda.y + esquerda.height).toBeLessThanOrEqual(trilho.y + 1);
        expect(trilho.y + trilho.height).toBeLessThanOrEqual(detalhe.y + 1);
        // O trilho usa a largura da linha.
        expect(trilho.width).toBeGreaterThanOrEqual(linha.width - 2);
      }
    });
  }

  test('390 px: bolinhas de 14 px, legenda sem sobrepor e rótulos na coluna', async ({ page }) => {
    await aberta(page, 390);
    const bolinhas = await linhas(page).nth(0).getByRole('img').all();
    expect(bolinhas).toHaveLength(6);
    const colunas: number[] = [];
    for (const bolinha of bolinhas) {
      const box = await caixa(bolinha);
      expect(box.width).toBeGreaterThanOrEqual(14);
      expect(box.height).toBeGreaterThanOrEqual(14);
      colunas.push(box.x + box.width / 2);
    }
    const legenda = page.getByRole('group', { name: 'Legenda das etapas' });
    const rotulos = await legenda.locator(':scope > span').all();
    expect(rotulos).toHaveLength(6);
    const caixas: Awaited<ReturnType<typeof caixa>>[] = [];
    for (const rotulo of rotulos) caixas.push(await caixa(rotulo));
    caixas.forEach((box, i) => {
      // O centro do rótulo fica a até 4 px do centro das bolinhas da coluna dele.
      expect(Math.abs(box.x + box.width / 2 - colunas[i])).toBeLessThanOrEqual(4);
      // Um rótulo não pisa no seguinte.
      if (i > 0) expect(caixas[i - 1].x + caixas[i - 1].width).toBeLessThanOrEqual(box.x);
    });
    // Todas as linhas têm as bolinhas na mesma coluna: a legenda serve a todas.
    for (let l = 1; l < 4; l++) {
      const outras = await linhas(page).nth(l).getByRole('img').all();
      for (const [i, bolinha] of outras.entries()) {
        const box = await caixa(bolinha);
        expect(Math.abs(box.x + box.width / 2 - colunas[i])).toBeLessThanOrEqual(1);
      }
    }
  });
});

test.describe('Trilho no PC', () => {
  test('1280 px: sem rolagem lateral, textos longos e nenhum texto cortado', async ({ page }) => {
    await aberta(page, 1280);
    await textosLongosInteiros(page);
    await semRolagemHorizontal(page);
    await nadaCortado(page);
  });

  test('1280 px: cada linha numa faixa só', async ({ page }) => {
    await aberta(page, 1280);
    for (let i = 0; i < 4; i++) {
      const { esquerda, trilho, detalhe } = await partesDaLinha(linhas(page).nth(i));
      // `#<issue>` e o título à esquerda, o trilho no meio, o detalhe à direita.
      expect(esquerda.x + esquerda.width).toBeLessThanOrEqual(trilho.x + 1);
      expect(trilho.x + trilho.width).toBeLessThanOrEqual(detalhe.x + 1);
      // A caixa do trilho e a do detalhe se sobrepõem na vertical: é uma faixa só.
      const topo = Math.max(trilho.y, detalhe.y);
      const base = Math.min(trilho.y + trilho.height, detalhe.y + detalhe.height);
      expect(base).toBeGreaterThan(topo);
    }
  });
});
