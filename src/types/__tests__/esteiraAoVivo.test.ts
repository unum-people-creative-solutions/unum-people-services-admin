import { describe, expect, it } from 'vitest';
import {
  ETAPAS,
  PAPEIS_DA_SESSAO,
  SINAIS,
  TIPOS_DO_DONO,
  type RespostaDaEsteira,
} from '../esteiraAoVivo';
import fixtureJson from '@/services/__fixtures__/esteira-ao-vivo-resposta.json';
import fixtureNJson from '@/services/__fixtures__/esteira-n-resposta.json';

// O JSON importado alarga cada texto literal para string. Este tipo faz o mesmo no tipo da resposta,
// para o `satisfies` conferir a forma (chaves, listas, null) e os enums serem conferidos nas listas.
type Alargado<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? Alargado<U>[]
    : T extends object
      ? { [K in keyof T]: Alargado<T[K]> }
      : T;
const fixture = fixtureJson satisfies Alargado<RespostaDaEsteira>;

describe('fixture da esteira', () => {
  it('tem só os campos do door 3', () => {
    expect(Object.keys(fixture)).toEqual(['lido_em', 'sinal', 'gerado_em', 'idade_s', 'motivo', 'esteira']);
    expect(Object.keys(fixture.esteira)).toEqual([
      'github_lido_em',
      'maquina',
      'execucoes',
      'terminadas',
      'fila',
      'esperando_o_dono',
      'aguardando_publicacao',
      'erros',
    ]);
    expect(fixture.esteira).not.toHaveProperty('versao');
    expect(fixture.esteira).not.toHaveProperty('gerado_em');
    expect(SINAIS).toContain(fixture.sinal);
    expect(ETAPAS).toContain(fixture.esteira.execucoes[0].etapa);
    expect(PAPEIS_DA_SESSAO).toContain(fixture.esteira.execucoes[0].sessao.papel);
    expect(TIPOS_DO_DONO).toContain(fixture.esteira.esperando_o_dono[0].tipo);
  });

  it('traz a execução 427', () => {
    const execucao = fixture.esteira.execucoes[0];
    expect(execucao.issue).toBe(427);
    expect(execucao.repo_alvo).toBe('bio');
    expect(execucao.etapa).toBe('construcao');
    expect(execucao.sessao).toEqual({ papel: 'construcao', fatia: 'S1', nivel: 'sonnet-high', inicio: '2026-12-17T21:52:10Z' });
    expect(execucao.acao).toEqual({ texto: 'editando src/app/painel/page.tsx', em: '2026-12-17T22:00:12Z' });
    expect(execucao.custo_usd).toBe(1.4821);
    expect(execucao.sessoes).toBe(1);
  });
});

// esteira-n-pelo-painel S1-9: a fixture do pedido de N e os campos que a resposta de hoje não traz.
describe('fixture do pedido de N', () => {
  it('traz n_pedido 4 de 2026-12-20T21:03:00Z e a máquina do plano, sem campos inventados', () => {
    expect(Object.keys(fixtureNJson)).toEqual(['lido_em', 'sinal', 'gerado_em', 'idade_s', 'motivo', 'n_pedido', 'esteira']);
    expect(fixtureNJson.n_pedido).toEqual({ n: 4, em: '2026-12-20T21:03:00Z' });
    expect(fixtureNJson.esteira.maquina).toEqual({
      distribuidor: 'rodando',
      n_max: 3,
      esvaziando_para: null,
      n_fonte: 'ambiente',
      n_lido_em: '2026-12-20T21:00:02Z',
      n_aviso: null,
    });
    expect(Object.keys(fixtureNJson.esteira.maquina)).toEqual([
      'distribuidor',
      'n_max',
      'esvaziando_para',
      'n_fonte',
      'n_lido_em',
      'n_aviso',
    ]);
  });

  it('tirando n_pedido e as três chaves novas é a fixture de hoje', () => {
    const reduzida: Record<string, unknown> = structuredClone(fixtureNJson);
    delete reduzida.n_pedido;
    const esteira = reduzida.esteira as { maquina: Record<string, unknown> };
    for (const chave of ['n_fonte', 'n_lido_em', 'n_aviso']) delete esteira.maquina[chave];
    // O plano põe n_max 3 na máquina do pedido e a fixture de hoje tem 2: só esse valor difere.
    esteira.maquina.n_max = fixtureJson.esteira.maquina.n_max;
    expect(reduzida).toEqual(fixtureJson);
  });

  it('n_pedido, n_fonte, n_lido_em e n_aviso são aceitos ausentes na resposta de hoje', () => {
    // Compila só se os 4 campos forem opcionais: a resposta de hoje não os escreve.
    const hoje: RespostaDaEsteira = fixtureJson as RespostaDaEsteira;
    expect(hoje.n_pedido).toBeUndefined();
    expect(hoje.esteira?.maquina.n_fonte).toBeUndefined();
    expect(hoje.esteira?.maquina.n_lido_em).toBeUndefined();
    expect(hoje.esteira?.maquina.n_aviso).toBeUndefined();
  });
});
