import { describe, expect, it } from 'vitest';
import {
  ETAPAS_DO_TRILHO,
  NOMES_DAS_ETAPAS,
  PUBLICADAS_A_VISTA,
  aVista,
  bolinhasDaEtapa,
  esteiraEmEtapas,
  type EstadoDaBolinha,
  type EtapaDoTrilho,
  type LinhaDoTrilho,
} from './esteiraEmEtapas';
import type {
  AguardandoPublicacao,
  EtapaDaEsteira,
  ExecucaoViva,
  FotoDaEsteira,
  ItemDaFila,
  ItemDoDono,
  Publicada,
} from '@/types/esteiraAoVivo';
import fixtureDeHoje from '@/services/__fixtures__/esteira-ao-vivo-resposta.json';
import fixtureNova from '@/services/__fixtures__/esteira-em-etapas-resposta.json';

// A conta dos tempos parte do `lido_em` da resposta (e dos segundos desde a chegada), nunca do navegador.
const LIDO_EM = '2026-12-20T20:31:26Z';
const RELOGIO = { lidoEm: LIDO_EM, desdeAChegadaS: 0 };

// O instante que fica `segundos` antes do `lido_em`.
const antes = (segundos: number) => new Date(Date.parse(LIDO_EM) - segundos * 1000).toISOString().replace('.000Z', 'Z');

function foto(parcial: Partial<FotoDaEsteira> = {}): FotoDaEsteira {
  return {
    github_lido_em: null,
    maquina: { distribuidor: 'rodando', n_max: 2, esvaziando_para: null },
    execucoes: [],
    terminadas: [],
    fila: [],
    esperando_o_dono: [],
    aguardando_publicacao: [],
    publicadas: [],
    erros: [],
    ...parcial,
  };
}

function execucao(parcial: Partial<ExecucaoViva> = {}): ExecucaoViva {
  return {
    issue: 427,
    titulo: 'Unum Bio: painel mais simples',
    repo_alvo: 'bio',
    inicio: antes(2400),
    etapa: 'construcao',
    sessao: null,
    acao: null,
    custo_usd: 1.4821,
    sessoes: 1,
    pr: null,
    ...parcial,
  };
}

function dono(parcial: Partial<ItemDoDono> = {}): ItemDoDono {
  return {
    tipo: 'precisa_do_dono',
    issue: 459,
    titulo: 'Esteira: rede liberada por um juiz',
    desde: antes(3600),
    motivo: 'as provas seguem vermelhas depois de 3 correções',
    pr: null,
    sha: null,
    etapa: 'verifier',
    ...parcial,
  };
}

function naFila(parcial: Partial<ItemDaFila> = {}): ItemDaFila {
  return { issue: 428, titulo: 'Tools: os cards', repo_alvo: 'tools', ordem: null, espera: null, ...parcial };
}

function aguardando(parcial: Partial<AguardandoPublicacao> = {}): AguardandoPublicacao {
  return { issue: 426, titulo: 'Unum Bio: a aba Cartão', repo_alvo: 'bio', desde: antes(7200), ...parcial };
}

function publicada(parcial: Partial<Publicada> = {}): Publicada {
  return { issue: 442, titulo: 'Tools: gerador de orçamento em PDF', repo_alvo: 'tools', desde: '2026-12-20T12:33:40Z', ...parcial };
}

const linhas = (f: FotoDaEsteira, relogio = RELOGIO) => esteiraEmEtapas(f, relogio).linhas;
const umaLinha = (f: FotoDaEsteira, relogio = RELOGIO): LinhaDoTrilho => {
  const todas = linhas(f, relogio);
  expect(todas).toHaveLength(1);
  return todas[0];
};
const estados = (linha: LinhaDoTrilho): EstadoDaBolinha[] => linha.bolinhas.map((b) => b.estado);

const FEITA = 'feita';
const AGORA = 'agora';
const PAROU = 'parou';
const FUTURA = 'futura';

// As 10 etapas internas e a etapa do trilho em que cada uma cai (a tabela `A regra das 6 etapas`).
const INTERNAS: [EtapaDaEsteira, EtapaDoTrilho][] = [
  ['preparando', 'construindo'],
  ['checks', 'construindo'],
  ['construcao', 'construindo'],
  ['provas', 'conferindo'],
  ['verifier', 'conferindo'],
  ['correcao', 'conferindo'],
  ['arbitro', 'conferindo'],
  ['pr', 'revisao'],
  ['judge', 'revisao'],
  ['publicacao', 'development'],
];

describe('etapa da linha', () => {
  it('as 10 etapas de execucoes caem em Construindo, Conferindo, Revisão e Development', () => {
    expect(INTERNAS).toHaveLength(10);
    for (const [etapa, doTrilho] of INTERNAS) {
      const linha = umaLinha(foto({ execucoes: [execucao({ etapa })] }));
      expect(linha.etapa, etapa).toBe(doTrilho);
      const bolinha = linha.bolinhas.find((b) => b.etapa === doTrilho);
      expect(bolinha?.estado, etapa).toBe(AGORA);
      expect(linha.origem).toBe('execucoes');
    }
  });

  it('nas 6 etapas as bolinhas antes ficam feita, a da etapa agora ou parou e as depois futura', () => {
    expect(ETAPAS_DO_TRILHO).toEqual(['fila', 'construindo', 'conferindo', 'revisao', 'development', 'publicado']);
    ETAPAS_DO_TRILHO.forEach((etapa, i) => {
      for (const estado of [AGORA, PAROU] as const) {
        const esperado = ETAPAS_DO_TRILHO.map((_, j) => (j < i ? FEITA : j === i ? estado : FUTURA));
        expect(bolinhasDaEtapa(etapa, estado).map((b) => b.estado), `${etapa} ${estado}`).toEqual(esperado);
      }
    });
    // Os exemplos do plano, pela linha inteira.
    expect(estados(umaLinha(foto({ execucoes: [execucao({ etapa: 'construcao' })] })))).toEqual([
      FEITA, AGORA, FUTURA, FUTURA, FUTURA, FUTURA,
    ]);
    expect(estados(umaLinha(foto({ execucoes: [execucao({ etapa: 'correcao' })] })))).toEqual([
      FEITA, FEITA, AGORA, FUTURA, FUTURA, FUTURA,
    ]);
  });

  it('precisa_do_dono com etapa conhecida para na etapa de execucoes', () => {
    for (const tipo of ['precisa_do_dono', 'mesclar_pr'] as const) {
      for (const [etapa, doTrilho] of INTERNAS) {
        const pr = tipo === 'mesclar_pr' ? { repo: 'unum-people-workspace', numero: 216 } : null;
        const linha = umaLinha(foto({ esperando_o_dono: [dono({ tipo, etapa, pr })] }));
        expect(linha.etapa, `${tipo} ${etapa}`).toBe(doTrilho);
        expect(linha.bolinhas.find((b) => b.etapa === doTrilho)?.estado).toBe(PAROU);
        expect(linha.origem).toBe('esperando_o_dono');
      }
    }
    const verifier = umaLinha(foto({ esperando_o_dono: [dono({ etapa: 'verifier' })] }));
    expect(estados(verifier)).toEqual([FEITA, FEITA, PAROU, FUTURA, FUTURA, FUTURA]);
  });

  it('precisa_do_dono com etapa nula para em Fila', () => {
    const linha = umaLinha(foto({ esperando_o_dono: [dono({ etapa: null })] }));
    expect(linha.etapa).toBe('fila');
    expect(estados(linha)).toEqual([PAROU, FUTURA, FUTURA, FUTURA, FUTURA, FUTURA]);
  });

  it('mesclar_pr com etapa nula para em Revisão e com etapa publicacao em Development', () => {
    const pr = { repo: 'unum-people-workspace', numero: 216 };
    const nula = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'mesclar_pr', etapa: null, pr })] }));
    expect(nula.etapa).toBe('revisao');
    expect(estados(nula)).toEqual([FEITA, FEITA, FEITA, PAROU, FUTURA, FUTURA]);
    const publicacao = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'mesclar_pr', etapa: 'publicacao', pr })] }));
    expect(publicacao.etapa).toBe('development');
    expect(estados(publicacao)).toEqual([FEITA, FEITA, FEITA, FEITA, PAROU, FUTURA]);
  });

  it('card_sem_execucao com PR aberto para em Revisão e com Em execução em Construindo', () => {
    const prAberto = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'card_sem_execucao', motivo: 'PR aberto', etapa: null })] }));
    expect(prAberto.etapa).toBe('revisao');
    expect(estados(prAberto)).toEqual([FEITA, FEITA, FEITA, PAROU, FUTURA, FUTURA]);
    const emExecucao = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'card_sem_execucao', motivo: 'Em execução', etapa: null })] }));
    expect(emExecucao.etapa).toBe('construindo');
    expect(estados(emExecucao)).toEqual([FEITA, PAROU, FUTURA, FUTURA, FUTURA, FUTURA]);
  });

  it('problema_da_maquina para em Fila e um item da fila está agora em Fila', () => {
    const problema = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'problema_da_maquina', etapa: null, motivo: 'disco cheio' })] }));
    expect(problema.etapa).toBe('fila');
    expect(estados(problema)).toEqual([PAROU, FUTURA, FUTURA, FUTURA, FUTURA, FUTURA]);
    const fila = umaLinha(foto({ fila: [naFila()] }));
    expect(fila.etapa).toBe('fila');
    expect(fila.origem).toBe('fila');
    expect(estados(fila)).toEqual([AGORA, FUTURA, FUTURA, FUTURA, FUTURA, FUTURA]);
  });

  it('aguardando_publicacao está agora em Development e publicadas tem as 6 feitas', () => {
    const emDevelopment = umaLinha(foto({ aguardando_publicacao: [aguardando()] }));
    expect(emDevelopment.etapa).toBe('development');
    expect(estados(emDevelopment)).toEqual([FEITA, FEITA, FEITA, FEITA, AGORA, FUTURA]);
    const feita = umaLinha(foto({ publicadas: [publicada()] }));
    expect(feita.etapa).toBe('publicado');
    expect(estados(feita)).toEqual([FEITA, FEITA, FEITA, FEITA, FEITA, FEITA]);
  });
});

describe('uma linha por issue', () => {
  it('a 430 na fila e em problema_da_maquina vira 1 linha com Fila parou', () => {
    const f = foto({
      fila: [naFila({ issue: 430, espera: { tipo: 'maquina', issues: [], grupo: null, motivo: 'disco cheio' } })],
      esperando_o_dono: [dono({ tipo: 'problema_da_maquina', issue: 430, etapa: null, motivo: 'disco cheio' })],
    });
    const linha = umaLinha(f);
    expect(linha.issue).toBe(430);
    expect(linha.origem).toBe('esperando_o_dono');
    expect(estados(linha)).toEqual([PAROU, FUTURA, FUTURA, FUTURA, FUTURA, FUTURA]);
  });

  it('a 427 em execucoes e em esperando_o_dono vira 1 linha de execucoes', () => {
    const f = foto({
      execucoes: [execucao({ issue: 427, etapa: 'construcao' })],
      esperando_o_dono: [dono({ issue: 427, etapa: 'verifier' })],
    });
    const linha = umaLinha(f);
    expect(linha.origem).toBe('execucoes');
    expect(estados(linha)).toEqual([FEITA, AGORA, FUTURA, FUTURA, FUTURA, FUTURA]);
  });

  it('os itens do dono sem issue não viram linha', () => {
    const f = foto({
      esperando_o_dono: [
        dono({ tipo: 'aprovar_ficha', issue: null, titulo: 'Ficha', etapa: null, pr: { repo: 'unum-people-docs', numero: 7 } }),
        dono({ tipo: 'rodar_instalador', issue: null, titulo: null, etapa: null, sha: '77c0d1a' }),
        dono({ tipo: 'atualizacao_recusada', issue: null, titulo: null, etapa: null, sha: '77c0d1a' }),
        dono({ tipo: 'distribuidor_desligado', issue: null, titulo: null, etapa: null }),
        dono({ tipo: 'precisa_do_dono', issue: null, etapa: null }),
      ],
    });
    expect(esteiraEmEtapas(f, RELOGIO)).toEqual({ linhas: [], total: 0 });
  });

  it('nos 10 pares de listas a primeira vence', () => {
    const issue = 500;
    const dasListas = {
      execucoes: (f: Partial<FotoDaEsteira>) => ({ ...f, execucoes: [execucao({ issue })] }),
      esperando_o_dono: (f: Partial<FotoDaEsteira>) => ({ ...f, esperando_o_dono: [dono({ issue })] }),
      fila: (f: Partial<FotoDaEsteira>) => ({ ...f, fila: [naFila({ issue })] }),
      aguardando_publicacao: (f: Partial<FotoDaEsteira>) => ({ ...f, aguardando_publicacao: [aguardando({ issue })] }),
      publicadas: (f: Partial<FotoDaEsteira>) => ({ ...f, publicadas: [publicada({ issue })] }),
    };
    const ordem = Object.keys(dasListas) as (keyof typeof dasListas)[];
    let pares = 0;
    for (let i = 0; i < ordem.length; i++) {
      for (let j = i + 1; j < ordem.length; j++) {
        // A issue aparece nas duas listas; as outras 3 ficam vazias.
        const f = foto(dasListas[ordem[j]](dasListas[ordem[i]]({})));
        const linha = umaLinha(f);
        expect(linha.origem, `${ordem[i]} + ${ordem[j]}`).toBe(ordem[i]);
        pares++;
      }
    }
    expect(pares).toBe(10);
  });
});

describe('ordem das linhas', () => {
  it('um de cada grupo recebido ao contrário sai execução, parada, fila, development, publicada', () => {
    // As chaves da foto vêm na ordem inversa: a ordem da tela não é a do objeto.
    const f = {
      publicadas: [publicada({ issue: 5 })],
      aguardando_publicacao: [aguardando({ issue: 4 })],
      esperando_o_dono: [dono({ issue: 2 })],
      fila: [naFila({ issue: 3 })],
      execucoes: [execucao({ issue: 1 })],
    } as Partial<FotoDaEsteira>;
    const todas = linhas(foto(f));
    expect(todas.map((l) => l.issue)).toEqual([1, 2, 3, 4, 5]);
    expect(todas.map((l) => l.origem)).toEqual([
      'execucoes',
      'esperando_o_dono',
      'fila',
      'aguardando_publicacao',
      'publicadas',
    ]);
  });

  it('dentro de cada grupo vale a ordem recebida, publicadas da mais recente para a mais antiga', () => {
    const f = foto({
      execucoes: [execucao({ issue: 30 }), execucao({ issue: 10 }), execucao({ issue: 20 })],
      esperando_o_dono: [dono({ issue: 31 }), dono({ issue: 11 }), dono({ issue: 21 })],
      fila: [naFila({ issue: 32 }), naFila({ issue: 12 }), naFila({ issue: 22 })],
      aguardando_publicacao: [aguardando({ issue: 33 }), aguardando({ issue: 13 }), aguardando({ issue: 23 })],
      publicadas: [
        publicada({ issue: 700, desde: '2026-12-20T12:00:00Z' }),
        publicada({ issue: 600, desde: '2026-12-19T12:00:00Z' }),
        publicada({ issue: 650, desde: '2026-12-14T12:00:00Z' }),
      ],
    });
    expect(linhas(f).map((l) => l.issue)).toEqual([30, 10, 20, 31, 11, 21, 32, 12, 22, 33, 13, 23, 700, 600, 650]);
  });
});

describe('detalhe da linha', () => {
  const sessao = (parcial = {}) => ({ papel: 'construcao' as const, fatia: 'S2', nivel: 'sonnet-high', inicio: antes(14 * 60), ...parcial });

  it('execucoes com sessão: a 1ª linha com e sem fatia', () => {
    const com = umaLinha(foto({ execucoes: [execucao({ sessao: sessao() })] }));
    expect(com.detalhe[0]).toBe('construção S2 · 14 min');
    const sem = umaLinha(foto({ execucoes: [execucao({ sessao: sessao({ fatia: null }) })] }));
    expect(sem.detalhe[0]).toBe('construção · 14 min');
  });

  it('execucoes com sessão: a ação, o nível e o custo, no singular e no plural', () => {
    const acao = { texto: 'editando src/app/painel/page.tsx', em: antes(23) };
    const singular = umaLinha(foto({ execucoes: [execucao({ sessao: sessao(), acao, custo_usd: 1.4821, sessoes: 1 })] }));
    expect(singular.detalhe).toEqual([
      'construção S2 · 14 min',
      'editando src/app/painel/page.tsx · há 23 s',
      'sonnet-high · US$ 1,48 em 1 sessão terminada',
    ]);
    const plural = umaLinha(foto({ execucoes: [execucao({ sessao: sessao(), acao, custo_usd: 6.2034, sessoes: 3 })] }));
    expect(plural.detalhe[2]).toBe('sonnet-high · US$ 6,20 em 3 sessões terminadas');
    // Sem ação: a linha da ação não existe.
    const semAcao = umaLinha(foto({ execucoes: [execucao({ sessao: sessao(), acao: null })] }));
    expect(semAcao.detalhe).toEqual(['construção S2 · 14 min', 'sonnet-high · US$ 1,48 em 1 sessão terminada']);
  });

  it('Sem ação nova aparece com 600 s e não com 599 s', () => {
    const comAcaoHa = (segundos: number, aberta = true) =>
      umaLinha(
        foto({
          execucoes: [
            execucao({
              sessao: aberta ? sessao() : null,
              acao: { texto: 'rodando go test ./...', em: antes(segundos) },
            }),
          ],
        }),
      );
    expect(comAcaoHa(600).semAcaoNova).toBe('Sem ação nova há 10 min');
    expect(comAcaoHa(599).semAcaoNova).toBeNull();
    // Sem sessão aberta não há destaque, por mais antiga que seja a ação.
    expect(comAcaoHa(1200, false).semAcaoNova).toBeNull();
    // Os segundos desde a chegada da resposta entram na conta.
    const espera = umaLinha(
      foto({ execucoes: [execucao({ sessao: sessao(), acao: { texto: 'x', em: antes(595) } })] }),
      { lidoEm: LIDO_EM, desdeAChegadaS: 5 },
    );
    expect(espera.semAcaoNova).toBe('Sem ação nova há 10 min');
  });

  it('execucoes sem sessão: o rótulo da etapa e o tempo da ação ou do início', () => {
    const comAcao = umaLinha(
      foto({
        execucoes: [
          execucao({
            etapa: 'pr',
            sessao: null,
            acao: { texto: 'esperando o CI do PR #590', em: antes(25 * 60) },
            custo_usd: 0.8,
            sessoes: 2,
          }),
        ],
      }),
    );
    expect(comAcao.detalhe).toEqual(['PR e CI · 25 min', 'esperando o CI do PR #590', 'US$ 0,80 em 2 sessões terminadas']);
    const semAcao = umaLinha(foto({ execucoes: [execucao({ etapa: 'pr', sessao: null, acao: null, inicio: antes(40 * 60) })] }));
    expect(semAcao.detalhe).toEqual(['PR e CI · 40 min', 'US$ 1,48 em 1 sessão terminada']);
  });

  it('precisa_do_dono e mesclar_pr: parou com a etapa e o motivo', () => {
    const motivo = 'as provas seguem vermelhas depois de 3 correções';
    const verifier = umaLinha(foto({ esperando_o_dono: [dono({ etapa: 'verifier', motivo })] }));
    expect(verifier.detalhe).toEqual(['parou: Verifier', `Motivo: ${motivo}`]);
    const nula = umaLinha(foto({ esperando_o_dono: [dono({ etapa: null, motivo })] }));
    expect(nula.detalhe).toEqual(['parou', `Motivo: ${motivo}`]);
    const semMotivo = umaLinha(foto({ esperando_o_dono: [dono({ etapa: 'provas', motivo: null })] }));
    expect(semMotivo.detalhe).toEqual(['parou: provas', 'Motivo no comentário da esteira na issue.']);
    const pr = { repo: 'unum-people-workspace', numero: 216 };
    const mesclar = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'mesclar_pr', etapa: null, motivo, pr })] }));
    expect(mesclar.detalhe).toEqual(['parou', `Motivo: ${motivo}`]);
    // O mesclar_pr sem motivo não inventa um.
    const mesclarSemMotivo = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'mesclar_pr', etapa: 'pr', motivo: null, pr })] }));
    expect(mesclarSemMotivo.detalhe).toEqual(['parou: PR e CI']);
  });

  it('problema_da_maquina: parou e o motivo', () => {
    const linha = umaLinha(
      foto({ esperando_o_dono: [dono({ tipo: 'problema_da_maquina', etapa: null, motivo: 'disco cheio' })] }),
    );
    expect(linha.detalhe).toEqual(['parou: problema da máquina', 'Motivo: disco cheio']);
  });

  it('card_sem_execucao: parou sem execução na máquina com o motivo', () => {
    const linha = umaLinha(
      foto({ esperando_o_dono: [dono({ tipo: 'card_sem_execucao', etapa: null, motivo: 'Em execução' })] }),
    );
    expect(linha.detalhe).toEqual(['parou: sem execução na máquina (Em execução)']);
  });

  it('fila: os 6 textos da espera', () => {
    const textos = (f: ItemDaFila[]) => linhas(foto({ fila: f })).map((l) => l.detalhe);
    expect(
      textos([
        naFila({ issue: 1, espera: null }),
        naFila({ issue: 2, espera: null }),
        naFila({ issue: 3, espera: { tipo: 'bloqueio', issues: [426, 427], grupo: null, motivo: null } }),
        naFila({ issue: 4, espera: { tipo: 'vaga', issues: [], grupo: 'bio', motivo: null } }),
        naFila({ issue: 5, espera: { tipo: 'limite_de_uso', issues: [], grupo: null, motivo: null } }),
        naFila({ issue: 6, espera: { tipo: 'maquina', issues: [], grupo: null, motivo: 'disco cheio' } }),
      ]),
    ).toEqual([
      ['Próxima a começar'],
      ['Na fila'],
      ['Espera #426, #427'],
      ['Espera uma vaga de bio'],
      ['Parou pelo limite de uso da conta; recomeça sozinha'],
      ['Problema da máquina: disco cheio'],
    ]);
  });

  it('aguardando_publicacao: aguardando ficha com e sem desde', () => {
    const com = umaLinha(foto({ aguardando_publicacao: [aguardando({ desde: '2026-12-17T16:10:00Z' })] }));
    expect(com.detalhe).toEqual(['aguardando ficha', 'desde 13:10 do dia 17/12']);
    const sem = umaLinha(foto({ aguardando_publicacao: [aguardando({ desde: null })] }));
    expect(sem.detalhe).toEqual(['aguardando ficha']);
  });

  it('publicadas: a data de Brasília, 19/12 e 20/12', () => {
    const detalhe = (desde: string) => umaLinha(foto({ publicadas: [publicada({ desde })] })).detalhe;
    expect(detalhe('2026-12-20T02:30:00Z')).toEqual(['Publicado 19/12']);
    expect(detalhe('2026-12-20T12:33:40Z')).toEqual(['Publicado 20/12']);
  });
});

describe('lado esquerdo da linha', () => {
  it('traz a issue, o repo, o título e o link do PR só no mesclar_pr', () => {
    const pr = { repo: 'unum-people-workspace', numero: 216 };
    const [mesclar, outra] = linhas(
      foto({
        esperando_o_dono: [
          dono({ issue: 410, tipo: 'mesclar_pr', titulo: 'Tela nova', etapa: null, pr, motivo: null }),
          dono({ issue: 411, titulo: null, motivo: null }),
        ],
      }),
    );
    expect(mesclar).toMatchObject({ issue: 410, titulo: 'Tela nova', repo: null });
    expect(mesclar.link).toEqual({
      texto: 'Abrir o PR',
      href: 'https://github.com/unum-people-creative-solutions/unum-people-workspace/pull/216',
    });
    expect(outra.link).toBeNull();
  });

  it('a linha do dono traz o repo_alvo do item em todos os tipos, e null quando ele é null ou falta', () => {
    const tipos: Partial<ItemDoDono>[] = [
      { tipo: 'precisa_do_dono', etapa: 'verifier' },
      { tipo: 'mesclar_pr', etapa: null, pr: { repo: 'unum-people-workspace', numero: 216 } },
      { tipo: 'card_sem_execucao', etapa: null, motivo: 'PR aberto' },
      { tipo: 'problema_da_maquina', etapa: null },
      { tipo: 'tipo_novo' as ItemDoDono['tipo'], etapa: null },
    ];
    for (const tipo of tipos) {
      const comRepo = umaLinha(foto({ esperando_o_dono: [dono({ ...tipo, repo_alvo: 'workspace' })] }));
      expect([tipo.tipo, comRepo.repo]).toEqual([tipo.tipo, 'workspace']);
      const nulo = umaLinha(foto({ esperando_o_dono: [dono({ ...tipo, repo_alvo: null })] }));
      expect([tipo.tipo, nulo.repo]).toEqual([tipo.tipo, null]);
      // API ou máquina anterior: o item não traz a chave.
      const semChave: Partial<ItemDoDono> = dono(tipo);
      delete semChave.repo_alvo;
      expect('repo_alvo' in semChave).toBe(false);
      const ausente = umaLinha(foto({ esperando_o_dono: [semChave as ItemDoDono] }));
      expect([tipo.tipo, ausente.repo]).toEqual([tipo.tipo, null]);
    }
  });
});

describe('contagem e publicadas à vista', () => {
  it('o total conta as linhas todas e aVista corta só as publicadas além das 10 mais recentes', () => {
    const doze = Array.from({ length: 12 }, (_, i) => publicada({ issue: 1000 + i }));
    const resultado = esteiraEmEtapas(foto({ execucoes: [execucao({ issue: 1 })], publicadas: doze }), RELOGIO);
    expect(resultado.total).toBe(13);
    expect(PUBLICADAS_A_VISTA).toBe(10);
    const escondidas = aVista(resultado.linhas, false);
    expect(escondidas).toHaveLength(11);
    expect(escondidas[0].issue).toBe(1);
    expect(escondidas.slice(1).map((l) => l.issue)).toEqual(doze.slice(0, 10).map((p) => p.issue));
    expect(aVista(resultado.linhas, true)).toHaveLength(13);
    // Com 10 publicadas, ou menos, nada se esconde.
    const dez = esteiraEmEtapas(foto({ publicadas: doze.slice(0, 10) }), RELOGIO);
    expect(aVista(dez.linhas, false)).toHaveLength(10);
  });
});

describe('API anterior', () => {
  it('precisa_do_dono sem a chave etapa para em Fila', () => {
    const semEtapa: Partial<ItemDoDono> = dono({ issue: 426 });
    delete semEtapa.etapa;
    expect('etapa' in semEtapa).toBe(false);
    const linha = umaLinha(foto({ esperando_o_dono: [semEtapa as ItemDoDono] }));
    expect(linha.etapa).toBe('fila');
    expect(estados(linha)).toEqual([PAROU, FUTURA, FUTURA, FUTURA, FUTURA, FUTURA]);
  });

  it('foto sem a chave publicadas dá as linhas de hoje e nenhuma publicada', () => {
    const semPublicadas: Partial<FotoDaEsteira> = foto({ execucoes: [execucao()] });
    delete semPublicadas.publicadas;
    expect('publicadas' in semPublicadas).toBe(false);
    const resultado = esteiraEmEtapas(semPublicadas as FotoDaEsteira, RELOGIO);
    expect(resultado.linhas.map((l) => l.origem)).toEqual(['execucoes']);
  });

  it('etapa deploy cai em Construindo agora e o detalhe mostra deploy', () => {
    const linha = umaLinha(
      foto({ execucoes: [execucao({ etapa: 'deploy' as EtapaDaEsteira, sessao: null, acao: null, inicio: antes(7 * 60) })] }),
    );
    expect(linha.etapa).toBe('construindo');
    expect(estados(linha)).toEqual([FEITA, AGORA, FUTURA, FUTURA, FUTURA, FUTURA]);
    expect(linha.detalhe[0]).toBe('deploy · 7 min');
  });
});

describe('lacunas do plano decididas na construção', () => {
  it('um tipo novo do dono com issue vira linha em Fila parou, ou na etapa que ele traz', () => {
    const novo = (parcial: Partial<ItemDoDono>) =>
      umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'tipo_novo' as ItemDoDono['tipo'], motivo: null, ...parcial })] }));
    expect(estados(novo({ etapa: null }))).toEqual([PAROU, FUTURA, FUTURA, FUTURA, FUTURA, FUTURA]);
    expect(novo({ etapa: null }).detalhe).toEqual(['parou']);
    expect(estados(novo({ etapa: 'judge' }))).toEqual([FEITA, FEITA, FEITA, PAROU, FUTURA, FUTURA]);
  });

  it('card_sem_execucao com outro motivo, ou sem motivo, para em Construindo', () => {
    for (const motivo of ['Pronta', null]) {
      const linha = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'card_sem_execucao', etapa: null, motivo })] }));
      expect(linha.etapa).toBe('construindo');
      expect(estados(linha)).toEqual([FEITA, PAROU, FUTURA, FUTURA, FUTURA, FUTURA]);
    }
    const sem = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'card_sem_execucao', etapa: null, motivo: null })] }));
    expect(sem.detalhe).toEqual(['parou: sem execução na máquina']);
  });

  it('precisa_do_dono e mesclar_pr com etapa fora dos 10 valores param como com etapa nula e dizem o valor cru', () => {
    const fora = 'deploy' as EtapaDaEsteira;
    const precisa = umaLinha(foto({ esperando_o_dono: [dono({ etapa: fora, motivo: null })] }));
    expect(estados(precisa)).toEqual([PAROU, FUTURA, FUTURA, FUTURA, FUTURA, FUTURA]);
    expect(precisa.detalhe[0]).toBe('parou: deploy');
    const pr = { repo: 'unum-people-workspace', numero: 216 };
    const mesclar = umaLinha(foto({ esperando_o_dono: [dono({ tipo: 'mesclar_pr', etapa: fora, pr, motivo: null })] }));
    expect(estados(mesclar)).toEqual([FEITA, FEITA, FEITA, PAROU, FUTURA, FUTURA]);
  });

  it('a fila conta o "Próxima a começar" entre as linhas que sobram da fila', () => {
    const f = foto({
      execucoes: [execucao({ issue: 1 })],
      fila: [naFila({ issue: 1 }), naFila({ issue: 2 }), naFila({ issue: 3 })],
    });
    const daFila = linhas(f).filter((l) => l.origem === 'fila');
    expect(daFila.map((l) => [l.issue, l.detalhe[0]])).toEqual([
      [2, 'Próxima a começar'],
      [3, 'Na fila'],
    ]);
  });
});

describe('fixture da esteira em etapas', () => {
  it('a fixture da prévia dá as 4 linhas e os estados do plano', () => {
    const { linhas: da4, total } = esteiraEmEtapas(fixtureNova.esteira as unknown as FotoDaEsteira, {
      lidoEm: fixtureNova.lido_em,
      desdeAChegadaS: 0,
    });
    expect(total).toBe(4);
    expect(da4.map((l) => l.issue)).toEqual([427, 459, 426, 442]);
    expect(da4.map(estados)).toEqual([
      [FEITA, AGORA, FUTURA, FUTURA, FUTURA, FUTURA],
      [FEITA, FEITA, PAROU, FUTURA, FUTURA, FUTURA],
      [FEITA, FEITA, FEITA, FEITA, AGORA, FUTURA],
      [FEITA, FEITA, FEITA, FEITA, FEITA, FEITA],
    ]);
    expect(da4.map((l) => l.detalhe[0])).toEqual([
      'construção S2 · 14 min',
      'parou: Verifier',
      'aguardando ficha',
      'Publicado 20/12',
    ]);
  });

  it('a fixture de hoje, sem publicadas e sem etapa, dá 3 linhas', () => {
    const resultado = esteiraEmEtapas(fixtureDeHoje.esteira as unknown as FotoDaEsteira, {
      lidoEm: fixtureDeHoje.lido_em,
      desdeAChegadaS: 0,
    });
    expect(resultado.linhas.map((l) => [l.issue, l.etapa])).toEqual([
      [427, 'construindo'],
      [428, 'fila'],
      [424, 'development'],
    ]);
  });
});

describe('nomes das etapas', () => {
  it('as 6 etapas têm o nome por extenso e a bolinha repete o nome e o estado', () => {
    expect(ETAPAS_DO_TRILHO.map((e) => NOMES_DAS_ETAPAS[e])).toEqual([
      'Fila',
      'Construindo',
      'Conferindo',
      'Revisão',
      'Development',
      'Publicado',
    ]);
    const nomes = (etapa: EtapaDoTrilho, estado: 'agora' | 'parou') =>
      bolinhasDaEtapa(etapa, estado).map((b) => b.nome);
    expect(nomes('conferindo', 'parou')).toEqual([
      'Fila: feita',
      'Construindo: feita',
      'Conferindo: parou aqui',
      'Revisão: ainda não',
      'Development: ainda não',
      'Publicado: ainda não',
    ]);
    expect(nomes('fila', 'agora')[0]).toBe('Fila: agora');
  });
});

describe('status na hora', () => {
  const PUBLICANDO = { ficha: 240, desde: '2026-12-21T10:58:53Z' };
  const detalheDo = (instalacao: AguardandoPublicacao['instalacao'] | undefined) =>
    umaLinha(foto({ aguardando_publicacao: [aguardando({ issue: 473, repo_alvo: 'workspace', ...(instalacao === undefined ? {} : { instalacao }) })] }))
      .detalhe;

  it('publicando põe a linha em Publicado agora com Publicando…, a ficha e o desde', () => {
    const l = umaLinha(foto({ aguardando_publicacao: [aguardando({ issue: 427, repo_alvo: 'bio', publicando: PUBLICANDO })] }));
    expect(l.etapa).toBe('publicado');
    expect(l.origem).toBe('aguardando_publicacao');
    expect(estados(l)).toEqual([FEITA, FEITA, FEITA, FEITA, FEITA, AGORA]);
    expect(l.detalhe).toEqual(['Publicando…', 'Ficha #240', 'desde 07:58 do dia 21/12']);
  });

  it('as cinco bolinhas antes são feita e a sexta se chama Publicado: agora', () => {
    const l = umaLinha(foto({ aguardando_publicacao: [aguardando({ publicando: PUBLICANDO })] }));
    expect(l.bolinhas.map((b) => b.nome)).toEqual([
      'Fila: feita',
      'Construindo: feita',
      'Conferindo: feita',
      'Revisão: feita',
      'Development: feita',
      'Publicado: agora',
    ]);
  });

  it('o detalhe do workspace mesclado, nos 6 casos de instalacao', () => {
    expect(detalheDo({ depois_de: [469], instalador: false })).toEqual(['Instala quando a #469 terminar']);
    expect(detalheDo({ depois_de: [469, 470], instalador: false })).toEqual(['Instala quando a #469 e a #470 terminarem']);
    expect(detalheDo({ depois_de: [469, 470, 471], instalador: false })).toEqual([
      'Instala quando a #469, a #470 e a #471 terminarem',
    ]);
    expect(detalheDo({ depois_de: [], instalador: false })).toEqual(['Instala na próxima volta da máquina']);
    expect(detalheDo({ depois_de: [469], instalador: true })).toEqual(['Precisa do instalador: veja em Esperando você']);
    expect(detalheDo(null)).toEqual(['Mesclado: instala quando a máquina estiver livre']);
    expect(detalheDo(undefined)).toEqual(['Mesclado: instala quando a máquina estiver livre']);
  });

  it('o workspace mesclado fica em Publicado agora, com a sexta bolinha Publicado: agora', () => {
    const casos: AguardandoPublicacao['instalacao'][] = [
      { depois_de: [469], instalador: false },
      { depois_de: [], instalador: false },
      { depois_de: [469], instalador: true },
      null,
      undefined,
    ];
    for (const instalacao of casos) {
      const l = umaLinha(
        foto({ aguardando_publicacao: [aguardando({ issue: 473, repo_alvo: 'workspace', ...(instalacao === undefined ? {} : { instalacao }) })] }),
      );
      expect(l.etapa).toBe('publicado');
      expect(l.origem).toBe('aguardando_publicacao');
      expect(estados(l)).toEqual([FEITA, FEITA, FEITA, FEITA, FEITA, AGORA]);
      expect(l.bolinhas[5].nome).toBe('Publicado: agora');
    }
  });

  it('sem publicando, a linha de produto fica em Development com aguardando ficha: null, ausente e repo nulo', () => {
    const desde = '2026-12-17T16:10:00Z';
    const casos = [
      aguardando({ desde, publicando: null }),
      aguardando({ desde }),
      aguardando({ desde, repo_alvo: null }),
    ];
    for (const item of casos) {
      const l = umaLinha(foto({ aguardando_publicacao: [item] }));
      expect(l.etapa).toBe('development');
      expect(estados(l)).toEqual([FEITA, FEITA, FEITA, FEITA, AGORA, FUTURA]);
      expect(l.detalhe).toEqual(['aguardando ficha', 'desde 13:10 do dia 17/12']);
    }
  });

  it('publicacao_falhou com issue não vira linha do trilho', () => {
    const falhou = dono({
      tipo: 'publicacao_falhou',
      issue: 427,
      pr: { repo: 'unum-people-workspace', numero: 240 },
      motivo: 'a publicação terminou e a ficha não foi ao ar; veja o resumo na ficha',
    });
    const resultado = esteiraEmEtapas(foto({ esperando_o_dono: [falhou] }), RELOGIO);
    expect(resultado.linhas).toHaveLength(0);
    expect(resultado.total).toBe(0);
  });

  it('uma API anterior, sem publicando e sem instalacao, dá as linhas de hoje', () => {
    const bio = aguardando({ issue: 426, repo_alvo: 'bio', desde: '2026-12-17T16:10:00Z' });
    const workspace = aguardando({ issue: 473, repo_alvo: 'workspace', desde: '2026-12-21T14:00:00Z' });
    expect(bio).not.toHaveProperty('publicando');
    expect(workspace).not.toHaveProperty('instalacao');
    const [lBio, lWorkspace] = linhas(foto({ aguardando_publicacao: [bio, workspace] }));
    expect(lBio.etapa).toBe('development');
    expect(lBio.detalhe).toEqual(['aguardando ficha', 'desde 13:10 do dia 17/12']);
    expect(lWorkspace.etapa).toBe('publicado');
    expect(lWorkspace.detalhe[0]).toBe('Mesclado: instala quando a máquina estiver livre');
  });

  it('a linha de Publicado agora conta e fica na posição de aguardando_publicacao', () => {
    const resultado = esteiraEmEtapas(
      foto({
        fila: [naFila({ issue: 11 })],
        aguardando_publicacao: [
          aguardando({ issue: 12, publicando: PUBLICANDO }),
          aguardando({ issue: 13, repo_alvo: 'workspace' }),
          aguardando({ issue: 14 }),
        ],
        publicadas: [publicada({ issue: 15 })],
      }),
      RELOGIO,
    );
    expect(resultado.linhas.map((l) => l.issue)).toEqual([11, 12, 13, 14, 15]);
    expect(resultado.linhas.map((l) => l.origem)).toEqual([
      'fila',
      'aguardando_publicacao',
      'aguardando_publicacao',
      'aguardando_publicacao',
      'publicadas',
    ]);
    expect(resultado.total).toBe(5);

    const repetida = linhas(
      foto({
        execucoes: [execucao({ issue: 12 })],
        aguardando_publicacao: [aguardando({ issue: 12, publicando: PUBLICANDO })],
      }),
    );
    expect(repetida).toHaveLength(1);
    expect(repetida[0].origem).toBe('execucoes');
  });
});

describe('link da ficha', () => {
  const FICHA = { ficha: 243, desde: '2026-12-21T11:40:00Z' };
  const PUBLICANDO = { ficha: 240, desde: '2026-12-21T10:58:53Z' };
  const PR_243 = 'https://github.com/unum-people-creative-solutions/unum-people-workspace/pull/243';

  it('sem publicando e com aprovacao a linha fica em Development agora com esperando sua aprovação, a ficha e o desde', () => {
    const casos = [
      aguardando({ issue: 480, repo_alvo: 'api', publicando: null, aprovacao: FICHA }),
      aguardando({ issue: 480, repo_alvo: 'api', aprovacao: FICHA }),
      aguardando({ issue: 480, repo_alvo: null, aprovacao: FICHA }),
    ];
    for (const item of casos) {
      const l = umaLinha(foto({ aguardando_publicacao: [item] }));
      expect(l.etapa).toBe('development');
      expect(l.origem).toBe('aguardando_publicacao');
      expect(estados(l)).toEqual([FEITA, FEITA, FEITA, FEITA, AGORA, FUTURA]);
      expect(l.detalhe).toEqual(['esperando sua aprovação', 'Ficha #243', 'desde 08:40 do dia 21/12']);
    }
  });

  it('o link Aprovar a ficha abre o PR da ficha no workspace, para a 243 e para outra ficha', () => {
    const l243 = umaLinha(foto({ aguardando_publicacao: [aguardando({ issue: 480, repo_alvo: 'api', aprovacao: FICHA })] }));
    expect(l243.link).toEqual({ texto: 'Aprovar a ficha', href: PR_243 });
    const l17 = umaLinha(
      foto({ aguardando_publicacao: [aguardando({ issue: 481, aprovacao: { ficha: 17, desde: '2026-12-21T11:40:00Z' } })] }),
    );
    expect(l17.link?.texto).toBe('Aprovar a ficha');
    expect(l17.link?.href).toMatch(/\/unum-people-workspace\/pull\/17$/);
    expect(l17.link?.href).toBe('https://github.com/unum-people-creative-solutions/unum-people-workspace/pull/17');
  });

  it('um desde ilegível some do detalhe e o link continua', () => {
    const l = umaLinha(
      foto({ aguardando_publicacao: [aguardando({ issue: 480, repo_alvo: 'api', aprovacao: { ficha: 243, desde: 'ontem' } })] }),
    );
    expect(l.detalhe).toEqual(['esperando sua aprovação', 'Ficha #243']);
    expect(l.link).toEqual({ texto: 'Aprovar a ficha', href: PR_243 });
  });

  it('com publicando a linha é a de Publicado agora, sem link, mesmo com aprovacao', () => {
    const l = umaLinha(
      foto({ aguardando_publicacao: [aguardando({ issue: 480, repo_alvo: 'api', publicando: PUBLICANDO, aprovacao: FICHA })] }),
    );
    expect(l.etapa).toBe('publicado');
    expect(l.detalhe).toEqual(['Publicando…', 'Ficha #240', 'desde 07:58 do dia 21/12']);
    expect(l.link).toBeNull();
  });

  it('o workspace mesclado fica com o Instala quando… e sem link, mesmo com aprovacao', () => {
    const com = umaLinha(
      foto({
        aguardando_publicacao: [
          aguardando({
            issue: 473,
            repo_alvo: 'workspace',
            instalacao: { depois_de: [469], instalador: false },
            aprovacao: FICHA,
          }),
        ],
      }),
    );
    expect(com.etapa).toBe('publicado');
    expect(com.detalhe).toEqual(['Instala quando a #469 terminar']);
    expect(com.link).toBeNull();
    const sem = umaLinha(foto({ aguardando_publicacao: [aguardando({ issue: 473, repo_alvo: 'workspace', aprovacao: FICHA })] }));
    expect(sem.etapa).toBe('publicado');
    expect(sem.detalhe).toEqual(['Mesclado: instala quando a máquina estiver livre']);
    expect(sem.link).toBeNull();
  });

  it('aprovacao null ou ausente dá a linha de aguardando ficha, sem link', () => {
    const desde = '2026-12-17T16:10:00Z';
    const itemAusente = aguardando({ desde });
    expect(itemAusente).not.toHaveProperty('aprovacao');
    for (const item of [aguardando({ desde, aprovacao: null }), itemAusente]) {
      const l = umaLinha(foto({ aguardando_publicacao: [item] }));
      expect(l.etapa).toBe('development');
      expect(estados(l)).toEqual([FEITA, FEITA, FEITA, FEITA, AGORA, FUTURA]);
      expect(l.detalhe).toEqual(['aguardando ficha', 'desde 13:10 do dia 17/12']);
      expect(l.link).toBeNull();
    }
    const semDesde = umaLinha(foto({ aguardando_publicacao: [aguardando({ desde: null, aprovacao: null })] }));
    expect(semDesde.detalhe).toEqual(['aguardando ficha']);
    expect(semDesde.link).toBeNull();
  });

  it('a linha com aprovacao conta e fica na posição de aguardando_publicacao', () => {
    const resultado = esteiraEmEtapas(
      foto({
        execucoes: [execucao({ issue: 10 })],
        fila: [naFila({ issue: 11 })],
        aguardando_publicacao: [
          aguardando({ issue: 12, publicando: PUBLICANDO, aprovacao: FICHA }),
          aguardando({ issue: 13, aprovacao: FICHA }),
          aguardando({ issue: 14 }),
        ],
        publicadas: [publicada({ issue: 15 })],
      }),
      RELOGIO,
    );
    expect(resultado.linhas.map((l) => l.issue)).toEqual([10, 11, 12, 13, 14, 15]);
    expect(resultado.linhas.map((l) => l.origem)).toEqual([
      'execucoes',
      'fila',
      'aguardando_publicacao',
      'aguardando_publicacao',
      'aguardando_publicacao',
      'publicadas',
    ]);
    expect(resultado.total).toBe(6);
  });
});
