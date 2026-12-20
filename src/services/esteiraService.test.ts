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
