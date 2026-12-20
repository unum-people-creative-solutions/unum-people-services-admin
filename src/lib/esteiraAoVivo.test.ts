import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AguardandoPublicacao,
  ErroDaMaquina,
  ExecucaoViva,
  FotoDaEsteira,
  ItemDaFila,
  ItemDoDono,
  RespostaDaEsteira,
  Terminada,
} from '@/types/esteiraAoVivo';
import fixtureJson from '@/services/__fixtures__/esteira-ao-vivo-resposta.json';
import {
  faixaDoSinal,
  formatarDinheiro,
  formatarTempo,
  itemAguardandoPublicacao,
  itemDaFila,
  itemDoDono,
  linhasDaMaquina,
  linkDaIssue,
  linkDoPr,
  execucaoViva,
  rotuloDaEtapa,
  rotuloDoPapel,
  tempoDoCampo,
  terminada,
  type Relogio,
} from './esteiraAoVivo';

const fixture = fixtureJson as RespostaDaEsteira;
const LIDO_EM = '2026-12-17T22:00:35Z';

// Relógio da resposta: o `lido_em` dela e quantos segundos passaram desde que chegou.
const relogio = (desdeAChegadaS = 0): Relogio => ({ lidoEm: LIDO_EM, desdeAChegadaS });

describe('tempos', () => {
  it('59 s vira 59 s', () => expect(formatarTempo(59)).toBe('59 s'));
  it('60 s vira 1 min', () => expect(formatarTempo(60)).toBe('1 min'));
  it('3599 s vira 59 min', () => expect(formatarTempo(3599)).toBe('59 min'));
  it('3600 s vira 1 h 00 min', () => expect(formatarTempo(3600)).toBe('1 h 00 min'));
  it('3725 s vira 1 h 02 min', () => expect(formatarTempo(3725)).toBe('1 h 02 min'));

  it('inicio 21:40:02Z, lido_em 22:00:35Z e 5 s depois da chegada vira 20 min', () => {
    expect(tempoDoCampo('2026-12-17T21:40:02Z', relogio(5))).toBe('20 min');
  });

  afterEach(() => vi.useRealTimers());

  it('a data do navegador não entra na conta: 2026 e 2030 dão o mesmo 20 min', () => {
    const resultados = ['2026-12-17T22:00:40Z', '2030-06-01T03:00:00Z'].map((agora) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(agora));
      const texto = tempoDoCampo('2026-12-17T21:40:02Z', relogio(5));
      vi.useRealTimers();
      return texto;
    });
    expect(resultados).toEqual(['20 min', '20 min']);
  });

  it('instante depois do lido_em não dá tempo negativo', () => {
    expect(tempoDoCampo('2026-12-17T22:00:40Z', relogio(0))).toBe('0 s');
  });
});

describe('dinheiro', () => {
  it('0 vira US$ 0,00', () => expect(formatarDinheiro(0)).toBe('US$ 0,00'));
  it('12.3456 vira US$ 12,35', () => expect(formatarDinheiro(12.3456)).toBe('US$ 12,35'));
  it('1.4821 vira US$ 1,48', () => expect(formatarDinheiro(1.4821)).toBe('US$ 1,48'));
});

describe('links', () => {
  it('issue 426 vira o link da issue', () => {
    expect(linkDaIssue(426)).toBe('https://github.com/unum-people-creative-solutions/unum-people-docs/issues/426');
  });

  it('PR do unum-people-workspace 216 vira o link do pull', () => {
    expect(linkDoPr({ repo: 'unum-people-workspace', numero: 216 })).toBe(
      'https://github.com/unum-people-creative-solutions/unum-people-workspace/pull/216',
    );
  });

  it('nunca usa um campo url vindo da resposta', () => {
    const item = {
      ...dono({ tipo: 'mesclar_pr', issue: 410, titulo: 'x', pr: { repo: 'unum-people-workspace', numero: 216 } }),
      url: 'https://exemplo.invalid/x',
      link: 'javascript:alert(1)',
    } as ItemDoDono;
    const visto = itemDoDono(item);
    expect(visto.link?.href).toBe('https://github.com/unum-people-creative-solutions/unum-people-workspace/pull/216');
    expect(JSON.stringify(visto)).not.toContain('exemplo.invalid');
    expect(JSON.stringify(visto)).not.toContain('javascript');

    const dasIssues = itemDoDono({ ...dono({ tipo: 'precisa_do_dono', issue: 426, titulo: 't' }), url: 'https://exemplo.invalid/x' } as ItemDoDono);
    expect(dasIssues.link?.href).toBe('https://github.com/unum-people-creative-solutions/unum-people-docs/issues/426');
  });

  it('o repo do PR com barra ou ponto não sai do caminho do pull', () => {
    const href = linkDoPr({ repo: '../x', numero: 7 });
    expect(href.startsWith('https://github.com/unum-people-creative-solutions/')).toBe(true);
    expect(href).not.toContain('/../');
  });
});

describe('rótulos', () => {
  it('as 10 etapas têm o rótulo do plano', () => {
    const esperado = {
      preparando: 'preparando',
      checks: 'checks',
      construcao: 'construção',
      provas: 'provas',
      verifier: 'Verifier',
      correcao: 'correção',
      arbitro: 'árbitro',
      pr: 'PR e CI',
      judge: 'the-judge',
      publicacao: 'publicação em development',
    } as const;
    for (const [etapa, rotulo] of Object.entries(esperado)) {
      expect({ etapa, rotulo: rotuloDaEtapa(etapa as keyof typeof esperado) }).toEqual({ etapa, rotulo });
    }
    expect(Object.keys(esperado)).toHaveLength(10);
  });

  it('os 6 papéis de sessão têm o rótulo do plano', () => {
    const esperado = {
      checks: 'checks',
      construcao: 'construção',
      correcao: 'correção',
      verifier: 'Verifier',
      judge: 'the-judge',
      arbitro: 'árbitro',
    } as const;
    for (const [papel, rotulo] of Object.entries(esperado)) {
      expect({ papel, rotulo: rotuloDoPapel(papel as keyof typeof esperado) }).toEqual({ papel, rotulo });
      expect(rotuloDoPapel(papel as keyof typeof esperado)).toBe(rotuloDaEtapa(papel as keyof typeof esperado));
    }
    expect(Object.keys(esperado)).toHaveLength(6);
  });
});

describe('faixa do sinal', () => {
  const resposta = (parcial: Partial<RespostaDaEsteira>): RespostaDaEsteira => ({
    lido_em: LIDO_EM,
    sinal: 'ao_vivo',
    gerado_em: '2026-12-17T22:00:20Z',
    idade_s: 15,
    motivo: null,
    esteira: null,
    ...parcial,
  });

  it('ao_vivo com idade_s 15 e 3 s desde a chegada diz Ao vivo · atualizado há 18 s', () => {
    expect(faixaDoSinal(resposta({}), 3).texto).toBe('Ao vivo · atualizado há 18 s');
  });

  it('atrasado com idade_s 200 e 4 s desde a chegada diz Atrasado há 3 min', () => {
    expect(faixaDoSinal(resposta({ sinal: 'atrasado', idade_s: 200 }), 4).texto).toBe(
      'Atrasado: a máquina não manda nada há 3 min',
    );
  });

  it('sem_sinal com gerado_em 22:00:20Z diz a hora de Brasília duas vezes', () => {
    const faixa = faixaDoSinal(resposta({ sinal: 'sem_sinal', idade_s: 9000 }), 0);
    expect(faixa.texto).toBe('Sem sinal da máquina desde 19:00 (desligada ou sem rede). Abaixo, a foto das 19:00.');
    expect(faixa.apagado).toBe(true);
    expect(faixa.mostraSecoes).toBe(true);
  });

  it('nunca diz A máquina ainda não mandou nada. e esconde as seções', () => {
    const faixa = faixaDoSinal(resposta({ sinal: 'nunca', gerado_em: null, idade_s: null }), 0);
    expect(faixa.texto).toBe('A máquina ainda não mandou nada.');
    expect(faixa.mostraSecoes).toBe(false);
  });

  it('ilegivel com motivo versao 2 diz o motivo e esconde as seções', () => {
    const faixa = faixaDoSinal(resposta({ sinal: 'ilegivel', gerado_em: null, idade_s: null, motivo: 'versao 2' }), 0);
    expect(faixa.texto).toBe('A máquina mandou um arquivo que a API não entendeu: versao 2');
    expect(faixa.mostraSecoes).toBe(false);
  });

  it('ao_vivo e atrasado mostram as seções sem apagar', () => {
    for (const sinal of ['ao_vivo', 'atrasado'] as const) {
      const faixa = faixaDoSinal(resposta({ sinal }), 0);
      expect(faixa).toMatchObject({ mostraSecoes: true, apagado: false });
    }
  });

  it('um sinal que a tela não conhece diz o nome cru e esconde as seções, sem lançar', () => {
    const faixa = faixaDoSinal(
      resposta({ sinal: 'sinal_novo' as unknown as RespostaDaEsteira['sinal'] }), 0);
    expect(faixa.texto).toBe('A máquina mandou um sinal que esta tela não conhece: sinal_novo');
    expect(faixa).toMatchObject({ mostraSecoes: false, apagado: false });
  });
});

function dono(parcial: Partial<ItemDoDono> & Pick<ItemDoDono, 'tipo'>): ItemDoDono {
  return { issue: null, titulo: null, desde: null, motivo: null, pr: null, sha: null, ...parcial };
}

const URL_DA_ISSUE = 'https://github.com/unum-people-creative-solutions/unum-people-docs/issues';

describe('esperando você', () => {
  it('tipo precisa_do_dono', () => {
    const visto = itemDoDono(
      dono({ tipo: 'precisa_do_dono', issue: 426, titulo: 'Unum Bio: a página ganha a aba Cartão, com Salvar contato' }));
    expect(visto.titulo).toBe('#426 Unum Bio: a página ganha a aba Cartão, com Salvar contato');
    expect(visto.acao).toBe('Leia o comentário da esteira na issue, resolva e devolva o card para Pronta.');
    expect(visto.link).toEqual({ texto: 'Abrir a issue', href: `${URL_DA_ISSUE}/426` });
    expect(visto.comando).toBeNull();
  });

  it('tipo mesclar_pr', () => {
    const visto = itemDoDono(
      dono({ tipo: 'mesclar_pr', issue: 410, titulo: 'Tela nova', pr: { repo: 'unum-people-workspace', numero: 216 } }));
    expect(visto.titulo).toBe('#410 Tela nova');
    expect(visto.acao).toBe('Revise e mescle o PR #216. Depois a esteira se atualiza sozinha ou pede o instalador.');
    expect(visto.link).toEqual({
      texto: 'Abrir o PR',
      href: 'https://github.com/unum-people-creative-solutions/unum-people-workspace/pull/216',
    });
  });

  it('tipo aprovar_ficha', () => {
    const visto = itemDoDono(
      dono({ tipo: 'aprovar_ficha', titulo: 'Ficha do plano Pro', pr: { repo: 'unum-people-docs', numero: 305 } }));
    expect(visto.titulo).toBe('Ficha de produção #305: Ficha do plano Pro');
    expect(visto.acao).toBe('Revise a ficha e aprove no GitHub (Approve ou /autorizo).');
    expect(visto.link).toEqual({
      texto: 'Abrir a ficha',
      href: 'https://github.com/unum-people-creative-solutions/unum-people-docs/pull/305',
    });
  });

  it('tipo rodar_instalador', () => {
    const visto = itemDoDono(dono({ tipo: 'rodar_instalador', sha: '77c0d1a' }));
    expect(visto.titulo).toBe('A esteira precisa do instalador (77c0d1a)');
    expect(visto.acao).toBe('Rode na máquina, sem execução em andamento:');
    expect(visto.comando).toBe(
      'cd ~/unum-people-workspace && git fetch origin main && bash <(git show origin/main:.github/esteira/instalar.sh)',
    );
    expect(visto.link).toBeNull();
  });

  it('tipo atualizacao_recusada', () => {
    const visto = itemDoDono(dono({ tipo: 'atualizacao_recusada', sha: '77c0d1a' }));
    expect(visto.titulo).toBe('A esteira não se atualizou para 77c0d1a');
    expect(visto.acao).toBe('Veja o comentário no card mesclado; a esteira segue na versão anterior.');
    expect(visto.link).toBeNull();
    expect(visto.comando).toBeNull();
  });

  it('tipo problema_da_maquina', () => {
    const visto = itemDoDono(dono({ tipo: 'problema_da_maquina', issue: 433 }));
    expect(visto.titulo).toBe('#433 não começa: problema da máquina');
    expect(visto.acao).toBe('Corrija na máquina; a esteira tenta de novo a cada 5 minutos.');
    expect(visto.link).toEqual({ texto: 'Abrir a issue', href: `${URL_DA_ISSUE}/433` });
  });

  it('tipo card_sem_execucao', () => {
    const visto = itemDoDono(dono({ tipo: 'card_sem_execucao', issue: 500, motivo: 'Em execução' }));
    expect(visto.titulo).toBe('#500 está em Em execução sem execução na máquina');
    expect(visto.acao).toBe('Veja "Rodar de novo uma issue" no README do workspace.');
    expect(visto.link).toEqual({ texto: 'Abrir a issue', href: `${URL_DA_ISSUE}/500` });
  });

  it('tipo distribuidor_desligado', () => {
    const visto = itemDoDono(dono({ tipo: 'distribuidor_desligado' }));
    expect(visto.titulo).toBe('O distribuidor está desligado');
    expect(visto.acao).toBe('Na máquina: sudo systemctl enable --now esteira-distribuidor.timer');
    expect(visto.link).toBeNull();
    expect(visto.comando).toBeNull();
  });

  it('um tipo que a tela não conhece sai com o tipo cru como título, sem lançar', () => {
    const visto = itemDoDono(
      dono({ tipo: 'tipo_novo' as unknown as ItemDoDono['tipo'], issue: 433, motivo: 'algo novo' }));
    expect(visto.titulo).toBe('tipo_novo');
    expect(visto.acao).toBe('Tipo novo; veja no GitHub.');
    expect(visto.motivo).toBe('Motivo: algo novo');
    expect(visto.link).toEqual({ texto: 'Abrir a issue', href: `${URL_DA_ISSUE}/433` });
    expect(visto.comando).toBeNull();
  });

  it('um tipo que a tela não conhece, sem issue nem PR, sai sem link', () => {
    const visto = itemDoDono(dono({ tipo: 'tipo_novo' as unknown as ItemDoDono['tipo'] }));
    expect(visto.titulo).toBe('tipo_novo');
    expect(visto.link).toBeNull();
  });

  it('motivo com texto sai como Motivo', () => {
    const visto = itemDoDono(
      dono({ tipo: 'precisa_do_dono', issue: 426, titulo: 't', motivo: 'as provas seguem vermelhas depois de 3 correções' }));
    expect(visto.motivo).toBe('Motivo: as provas seguem vermelhas depois de 3 correções');
  });

  it('precisa_do_dono sem motivo manda olhar o comentário', () => {
    const visto = itemDoDono(dono({ tipo: 'precisa_do_dono', issue: 426, titulo: 't' }));
    expect(visto.motivo).toBe('Motivo no comentário da esteira na issue.');
  });

  it('rodar_instalador sai como Muda', () => {
    const visto = itemDoDono(
      dono({ tipo: 'rodar_instalador', sha: '77c0d1a', motivo: 'muda .github/scripts/varredura_local.py' }));
    expect(visto.motivo).toBe('Muda: .github/scripts/varredura_local.py');
  });

  it('mesclar_pr sem motivo não escreve Motivo', () => {
    const visto = itemDoDono(
      dono({ tipo: 'mesclar_pr', issue: 1, titulo: 't', pr: { repo: 'unum-people-workspace', numero: 2 } }));
    expect(visto.motivo).toBeNull();
  });

  it('desde 2026-12-17T18:52:09Z sai desde 15:52 do dia 17/12', () => {
    const visto = itemDoDono(dono({ tipo: 'rodar_instalador', sha: '77c0d1a', desde: '2026-12-17T18:52:09Z' }));
    expect(visto.desde).toBe('desde 15:52 do dia 17/12');
  });

  it('desde nulo não escreve desde', () => {
    const visto = itemDoDono(dono({ tipo: 'distribuidor_desligado', desde: null }));
    expect(visto.desde).toBeNull();
  });
});

function execucao(parcial: Partial<ExecucaoViva> = {}): ExecucaoViva {
  return { ...fixture.esteira!.execucoes[0], ...parcial };
}

// `lido_em` é 22:00:35Z; a ação ou a sessão começam `segundos` antes disso.
function antesDoLido(segundos: number): string {
  return new Date(Date.parse(LIDO_EM) - segundos * 1000).toISOString().replace('.000Z', 'Z');
}

describe('rodando agora', () => {
  it('execução com sessão mostra tudo o que o plano pede', () => {
    const visto = execucao_427();
    expect(visto.titulo).toBe('#427 Unum Bio: painel mais simples, com o cartão, o compartilhar com a plaquinha');
    expect(visto.repo).toBe('bio');
    expect(visto.etapa).toBe('construção');
    expect(visto.sessao).toBe('construção S1 · sonnet-high');
    expect(visto.naExecucao).toBe('na execução há 20 min');
    expect(visto.sessaoHa).toBe('sessão há 8 min');
    expect(visto.custo).toBe('US$ 1,48 em 1 sessão terminada');
    expect(visto.acao).toEqual({ texto: 'editando src/app/painel/page.tsx', ha: 'há 23 s' });
    expect(visto.semAcaoNova).toBeNull();
  });

  it('sessão sem fatia sai papel · nivel', () => {
    const visto = execucaoViva(
      execucao({ etapa: 'verifier', sessao: { papel: 'verifier', fatia: null, nivel: 'opus-high', inicio: antesDoLido(60) } }),
      relogio(),
    );
    expect(visto.sessao).toBe('Verifier · opus-high');
    expect(visto.etapa).toBe('Verifier');
  });

  it('etapa pr sem sessão mostra PR e CI e a ação sem papel nem sessão há', () => {
    const visto = execucaoViva(
      execucao({
        etapa: 'pr',
        sessao: null,
        acao: { texto: 'esperando o CI do PR #590', em: antesDoLido(25 * 60) },
        pr: { repo: 'unum-people-workspace', numero: 590 },
      }),
      relogio(),
    );
    expect(visto.etapa).toBe('PR e CI');
    expect(visto.sessao).toBeNull();
    expect(visto.sessaoHa).toBeNull();
    expect(visto.acao).toEqual({ texto: 'esperando o CI do PR #590', ha: 'há 25 min' });
  });

  it('custo no singular com 1 sessão', () => {
    expect(execucaoViva(execucao({ custo_usd: 1.4821, sessoes: 1 }), relogio()).custo).toBe('US$ 1,48 em 1 sessão terminada');
  });

  it('custo no plural com 6 sessões', () => {
    expect(execucaoViva(execucao({ custo_usd: 6.2034, sessoes: 6 }), relogio()).custo).toBe('US$ 6,20 em 6 sessões terminadas');
  });

  it('custo com 0 sessões fica no plural', () => {
    expect(execucaoViva(execucao({ custo_usd: 0, sessoes: 0 }), relogio()).custo).toBe('US$ 0,00 em 0 sessões terminadas');
  });

  it('ação há 9 min 59 s não destaca', () => {
    const visto = execucaoViva(execucao({ acao: { texto: 'a', em: antesDoLido(599) } }), relogio());
    expect(visto.semAcaoNova).toBeNull();
  });

  it('ação há 10 min destaca com Sem ação nova há 10 min', () => {
    const visto = execucaoViva(execucao({ acao: { texto: 'a', em: antesDoLido(600) } }), relogio());
    expect(visto.semAcaoNova).toBe('Sem ação nova há 10 min');
  });

  it('a espera desde a chegada da resposta entra na conta do destaque', () => {
    const execucaoRecente = execucao({ acao: { texto: 'a', em: antesDoLido(595) } });
    expect(execucaoViva(execucaoRecente, relogio(4)).semAcaoNova).toBeNull();
    expect(execucaoViva(execucaoRecente, relogio(5)).semAcaoNova).toBe('Sem ação nova há 10 min');
  });

  it('sessão sem ação desde o início destaca com Sem ação nova há 12 min', () => {
    const visto = execucaoViva(
      execucao({
        acao: null,
        sessao: { papel: 'construcao', fatia: 'S1', nivel: 'sonnet-high', inicio: antesDoLido(12 * 60) },
      }),
      relogio(),
    );
    expect(visto.semAcaoNova).toBe('Sem ação nova há 12 min');
    expect(visto.acao).toBeNull();
  });

  it('etapa pr sem sessão não destaca', () => {
    const visto = execucaoViva(
      execucao({ etapa: 'pr', sessao: null, acao: { texto: 'esperando o CI do PR #590', em: antesDoLido(25 * 60) } }),
      relogio(),
    );
    expect(visto.semAcaoNova).toBeNull();
  });

  it('sessão antiga com ação recente não destaca', () => {
    const visto = execucaoViva(
      execucao({
        sessao: { papel: 'construcao', fatia: 'S1', nivel: 'sonnet-high', inicio: antesDoLido(12 * 60) },
        acao: { texto: 'a', em: antesDoLido(2 * 60) },
      }),
      relogio(),
    );
    expect(visto.semAcaoNova).toBeNull();
  });

  it('execução sem repo alvo não escreve repo', () => {
    expect(execucaoViva(execucao({ repo_alvo: null }), relogio()).repo).toBeNull();
  });
});

function execucao_427() {
  return execucaoViva(fixture.esteira!.execucoes[0], relogio());
}

describe('fila', () => {
  const card = (espera: ItemDaFila['espera']): ItemDaFila => ({
    issue: 428,
    titulo: 'Tools: os cards',
    repo_alvo: 'tools',
    ordem: null,
    espera,
  });

  it('espera bloqueio lista as issues', () => {
    const visto = itemDaFila(card({ tipo: 'bloqueio', issues: [426, 427], grupo: null, motivo: null }), 0);
    expect(visto.espera).toBe('Espera #426, #427');
    expect(visto.titulo).toBe('#428 Tools: os cards');
    expect(visto.repo).toBe('tools');
  });

  it('espera vaga diz o grupo', () => {
    expect(itemDaFila(card({ tipo: 'vaga', issues: [], grupo: 'api', motivo: null }), 0).espera).toBe('Espera uma vaga de api');
  });

  it('espera limite_de_uso', () => {
    expect(itemDaFila(card({ tipo: 'limite_de_uso', issues: [], grupo: null, motivo: null }), 0).espera).toBe(
      'Parou pelo limite de uso da conta; recomeça sozinha',
    );
  });

  it('espera maquina diz o motivo', () => {
    expect(itemDaFila(card({ tipo: 'maquina', issues: [], grupo: null, motivo: 'disco cheio' }), 0).espera).toBe(
      'Problema da máquina: disco cheio',
    );
  });

  it('espera null no 1º card diz Próxima a começar', () => {
    expect(itemDaFila(card(null), 0).espera).toBe('Próxima a começar');
  });

  it('espera null nos demais cards diz Na fila', () => {
    expect(itemDaFila(card(null), 1).espera).toBe('Na fila');
    expect(itemDaFila(card(null), 7).espera).toBe('Na fila');
  });
});

describe('terminadas e publicação', () => {
  const base: Terminada = fixture.esteira!.terminadas[0];
  const com = (parcial: Partial<Terminada>) => terminada({ ...base, ...parcial });

  it('aguardando publicação mostra o card, o repo e desde com dia e hora', () => {
    const item: AguardandoPublicacao = fixture.esteira!.aguardando_publicacao[0];
    expect(itemAguardandoPublicacao(item)).toEqual({
      titulo: '#424 Unum Bio na API: os dados do cartão de visita, o arquivo de contato e',
      repo: 'api',
      desde: 'desde 13:10 do dia 17/12',
    });
  });

  it('aguardando publicação sem desde não escreve desde', () => {
    expect(itemAguardandoPublicacao({ issue: 1, titulo: 't', repo_alvo: null, desde: null }).desde).toBeNull();
  });

  it('terminada 431 mostra título, hora do fim, resultado e custo', () => {
    const visto = terminada(base);
    expect(visto.titulo).toBe('#431 Fichas automáticas: a detecção só roda quando há o que conferir');
    expect(visto.hora).toBe('16:55');
    expect(visto.resultado).toBe('Parou: o envio do ramo falhou');
    expect(visto.custo).toBe('US$ 6,20');
  });

  it('resultado publicada_em_development', () => {
    expect(com({ resultado: 'publicada_em_development', motivo: null }).resultado).toBe('Publicada em development');
  });

  it('resultado precisa_do_dono', () => {
    expect(com({ resultado: 'precisa_do_dono', motivo: 'o envio do ramo falhou' }).resultado).toBe('Parou: o envio do ramo falhou');
  });

  it('resultado devolvida_para_pronta', () => {
    expect(com({ resultado: 'devolvida_para_pronta', motivo: 'provas vermelhas' }).resultado).toBe(
      'Voltou para Pronta: provas vermelhas',
    );
  });

  it('resultado recusada', () => {
    expect(com({ resultado: 'recusada', motivo: 'fora do escopo' }).resultado).toBe('Recusada: fora do escopo');
  });

  it('resultado interrompida', () => {
    expect(com({ resultado: 'interrompida', motivo: null }).resultado).toBe('Interrompida: a execução parou sem terminar');
  });

  it('resultado sem motivo não deixa dois pontos soltos', () => {
    expect(com({ resultado: 'precisa_do_dono', motivo: null }).resultado).toBe('Parou');
    expect(com({ resultado: 'recusada', motivo: null }).resultado).toBe('Recusada');
    expect(com({ resultado: 'devolvida_para_pronta', motivo: null }).resultado).toBe('Voltou para Pronta');
  });
});

describe('máquina', () => {
  const foto = (parcial: Partial<FotoDaEsteira> = {}): FotoDaEsteira => ({ ...fixture.esteira!, ...parcial });
  const maquina = (m: Partial<FotoDaEsteira['maquina']>) =>
    linhasDaMaquina(foto({ maquina: { distribuidor: 'rodando', n_max: 2, esvaziando_para: null, ...m } }));
  const erro = (secao: ErroDaMaquina['secao'], motivo: string, githubLidoEm: string | null = '2026-12-17T21:59:40Z') =>
    linhasDaMaquina(foto({ erros: [{ secao, motivo }], github_lido_em: githubLidoEm })).erros;

  it('distribuidor rodando', () => {
    expect(maquina({ distribuidor: 'rodando', n_max: 2 }).distribuidor).toBe('Distribuidor rodando (até 2 ao mesmo tempo)');
  });

  it('distribuidor esperando', () => {
    expect(maquina({ distribuidor: 'esperando' }).distribuidor).toBe('Distribuidor esperando a próxima rodada (a cada 5 min)');
  });

  it('distribuidor desligado', () => {
    expect(maquina({ distribuidor: 'desligado' }).distribuidor).toBe('Distribuidor desligado');
  });

  it('distribuidor desconhecido', () => {
    expect(maquina({ distribuidor: 'desconhecido' }).distribuidor).toBe('Estado do distribuidor desconhecido');
  });

  it('n_max nulo tira o parêntese', () => {
    expect(maquina({ distribuidor: 'rodando', n_max: null }).distribuidor).toBe('Distribuidor rodando');
  });

  it('esvaziando_para 77c0d1a', () => {
    expect(maquina({ esvaziando_para: '77c0d1a' }).esvaziando).toBe('Esvaziando para se atualizar para 77c0d1a');
  });

  it('sem esvaziando_para não escreve a linha', () => {
    expect(maquina({ esvaziando_para: null }).esvaziando).toBeNull();
  });

  it('erro github com github_lido_em', () => {
    expect(erro('github', 'rate limit')).toEqual(['Não li o GitHub: rate limit. Quadro de 18:59']);
  });

  it('erro github sem github_lido_em', () => {
    expect(erro('github', 'rate limit', null)).toEqual(['Não li o GitHub: rate limit. Quadro de nunca lido']);
  });

  it('erro local', () => {
    expect(erro('local', 'disco cheio')).toEqual(['Erro na máquina: disco cheio']);
  });

  it('erro systemd', () => {
    expect(erro('systemd', 'systemctl falhou')).toEqual(['Erro na máquina: systemctl falhou']);
  });

  it('sem erros a lista fica vazia', () => {
    expect(linhasDaMaquina(foto({ erros: [] })).erros).toEqual([]);
  });
});
