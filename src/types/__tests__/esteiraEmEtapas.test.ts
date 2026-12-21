import { describe, expect, it } from 'vitest';
import { ETAPAS, type RespostaDaEsteira } from '../esteiraAoVivo';
import fixtureJson from '@/services/__fixtures__/esteira-em-etapas-resposta.json';
import fixtureDeHojeJson from '@/services/__fixtures__/esteira-ao-vivo-resposta.json';

// O JSON importado alarga cada texto literal para string. Este tipo faz o mesmo no tipo da resposta,
// para o `satisfies` conferir a forma (chaves, listas, null) das duas fixtures contra `RespostaDaEsteira`.
type Alargado<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? Alargado<U>[]
    : T extends object
      ? { [K in keyof T]: Alargado<T[K]> }
      : T;
const fixture = fixtureJson satisfies Alargado<RespostaDaEsteira>;
const fixtureDeHoje = fixtureDeHojeJson satisfies Alargado<RespostaDaEsteira>;

describe('fixture da esteira em etapas', () => {
  it('traz as 4 issues da prévia com os títulos reais', () => {
    const { esteira } = fixture;
    const lidoEm = Date.parse(fixture.lido_em);

    const [execucao] = esteira.execucoes;
    expect(esteira.execucoes).toHaveLength(1);
    expect(execucao.issue).toBe(427);
    expect(execucao.repo_alvo).toBe('bio');
    expect(execucao.titulo).toBe(
      'Unum Bio: painel mais simples, com o cartão, o compartilhar com a plaquinha e a ativação na conta da Unum',
    );
    expect(execucao.etapa).toBe('construcao');
    expect(execucao.sessao).toMatchObject({ papel: 'construcao', fatia: 'S2' });
    // A sessão está aberta há 14 min no `lido_em`: entre 14 min e 14 min 59 s.
    const minutos = (lidoEm - Date.parse(execucao.sessao.inicio)) / 60_000;
    expect(Math.floor(minutos)).toBe(14);

    expect(esteira.esperando_o_dono).toHaveLength(1);
    const [parada] = esteira.esperando_o_dono;
    expect(parada.tipo).toBe('precisa_do_dono');
    expect(parada.issue).toBe(459);
    expect(parada.titulo).toBe('Esteira: rede liberada por um juiz, e dependências reinstaladas na retomada');
    expect(parada.etapa).toBe('verifier');
    expect(parada.repo_alvo).toBe('workspace');

    expect(esteira.aguardando_publicacao).toHaveLength(1);
    const [aguardando] = esteira.aguardando_publicacao;
    expect(aguardando.issue).toBe(426);
    expect(aguardando.repo_alvo).toBe('bio');
    expect(aguardando.titulo).toBe('Unum Bio: a página ganha a aba Cartão, com Salvar contato');

    expect(esteira.publicadas).toHaveLength(1);
    const [publicada] = esteira.publicadas;
    expect(publicada.issue).toBe(442);
    expect(publicada.repo_alvo).toBe('tools');
    expect(publicada.titulo).toBe('Tools: gerador de orçamento em PDF');
    expect(publicada.desde).toBe('2026-12-20T12:33:40Z');

    expect(esteira.fila).toHaveLength(0);
    expect(ETAPAS).toContain(execucao.etapa);
  });

  it('tem só as chaves do door 2', () => {
    expect(Object.keys(fixture)).toEqual(['lido_em', 'sinal', 'gerado_em', 'idade_s', 'motivo', 'esteira']);
    expect(Object.keys(fixture.esteira)).toEqual([
      'github_lido_em',
      'maquina',
      'execucoes',
      'terminadas',
      'fila',
      'esperando_o_dono',
      'aguardando_publicacao',
      'publicadas',
      'erros',
    ]);
    expect(Object.keys(fixture.esteira.publicadas[0])).toEqual(['issue', 'titulo', 'repo_alvo', 'desde']);
    expect(Object.keys(fixture.esteira.esperando_o_dono[0])).toEqual([
      'tipo',
      'issue',
      'titulo',
      'desde',
      'motivo',
      'pr',
      'sha',
      'etapa',
      'repo_alvo',
    ]);
    expect(fixture.esteira).not.toHaveProperty('versao');
    expect(fixture.esteira).not.toHaveProperty('gerado_em');
  });

  it('a fixture de hoje segue sem as chaves novas', () => {
    expect(fixtureDeHoje.esteira).not.toHaveProperty('publicadas');
    expect(fixtureDeHoje.esteira.esperando_o_dono[0]).not.toHaveProperty('etapa');
    expect(fixtureDeHoje.esteira.esperando_o_dono[0]).not.toHaveProperty('repo_alvo');
  });
});
