import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import type { RespostaDaEsteira } from '@/types/esteiraAoVivo';
import { esteiraService } from './esteiraService';
// O exemplo de resposta do plano da API (door 3), completado com o objeto do plano do workspace.
import fixtureEsteira from './__fixtures__/esteira-ao-vivo-resposta.json';

vi.mock('@/lib/cognito', () => ({ userPool: {} }));

describe('esteiraService.aoVivo', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lê GET /admin/dashboard/esteira sem query', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(fixtureEsteira);
    await esteiraService.aoVivo();
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/admin/dashboard/esteira');
  });

  it('devolve a resposta da API sem conversão', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(fixtureEsteira), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    const resposta: RespostaDaEsteira = await esteiraService.aoVivo();
    expect(resposta).toEqual(fixtureEsteira);
    expect(resposta.esteira?.execucoes[0].custo_usd).toBe(1.4821);
  });
});

// esteira-n-pelo-painel S1-9: o pedido do N pelo painel (door 5 do plano da API).
describe('esteiraService.pedirN', () => {
  afterEach(() => vi.restoreAllMocks());

  it('chama api.put em /admin/dashboard/esteira/n com { n: 4 }', async () => {
    const put = vi.spyOn(api, 'put').mockResolvedValue({ n_pedido: { n: 4, em: '2026-12-20T21:03:00Z' } });
    await esteiraService.pedirN(4);
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith('/admin/dashboard/esteira/n', { n: 4 });
  });

  it('manda PUT com o corpo JSON de n 4 e devolve a resposta sem conversão', async () => {
    const corpo = { n_pedido: { n: 4, em: '2026-12-20T21:03:00Z' } };
    const fetchFalso = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const resposta = await esteiraService.pedirN(4);
    expect(resposta).toEqual(corpo);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFalso.mock.calls[0];
    expect(String(url)).toMatch(/\/admin\/dashboard\/esteira\/n$/);
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe('{"n":4}');
  });
});
