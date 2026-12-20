import { describe, expect, it } from 'vitest';
import {
  ETAPAS,
  PAPEIS_DA_SESSAO,
  SINAIS,
  TIPOS_DO_DONO,
  type RespostaDaEsteira,
} from '../esteiraAoVivo';
import fixtureJson from '@/services/__fixtures__/esteira-ao-vivo-resposta.json';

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
