import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EsteiraPage from './page';
import { esteiraService } from '@/services/esteiraService';
import { RESPOSTA_EM_ETAPAS, renderizar, respostaCom, respostaEmEtapasCom } from '@/test/esteiraAoVivo';
import type { ItemDoDono, Publicada, RespostaDaEsteira } from '@/types/esteiraAoVivo';

vi.mock('@/lib/cognito', () => ({ userPool: {} }));

// esteira-em-etapas S1: a seção Issues por etapa montada pela página. O relógio do navegador fica em
// 2030: a conta dos tempos é a da resposta, então nada do que a tela escreve muda com a data daqui.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2030-01-01T12:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function abrir(resposta: RespostaDaEsteira) {
  vi.spyOn(esteiraService, 'aoVivo').mockResolvedValue(resposta);
  const tela = renderizar(<EsteiraPage />);
  await screen.findByText(/^(Ao vivo|Atrasado|Sem sinal|A máquina)/);
  return tela;
}

const secao = () => screen.getByRole('region', { name: /^Issues por etapa/ });
const linhas = () => within(secao()).getAllByRole('listitem');
const issueDa = (linha: HTMLElement) => within(linha).getByRole('link', { name: /^#\d+$/ }).textContent;
const bolinhas = (linha: HTMLElement) => within(linha).getAllByRole('img');
const nomes = (linha: HTMLElement) => bolinhas(linha).map((b) => b.getAttribute('aria-label'));
const estadosDe = (linha: HTMLElement) => bolinhas(linha).map((b) => b.getAttribute('data-estado'));
const legenda = () => screen.getAllByRole('group', { name: 'Legenda das etapas' });

const CAMINHO = 'https://github.com/unum-people-creative-solutions';

function publicadas(quantas: number): Publicada[] {
  // Da mais recente para a mais antiga, como a API entrega.
  return Array.from({ length: quantas }, (_, i) => ({
    issue: 2000 + i,
    titulo: `Publicada ${i}`,
    repo_alvo: 'tools',
    desde: new Date(Date.parse('2026-12-20T12:00:00Z') - i * 3_600_000).toISOString().replace('.000Z', 'Z'),
  }));
}

const SEM_LINHAS = { execucoes: [], esperando_o_dono: [], aguardando_publicacao: [], fila: [], publicadas: [] };

describe('fixture da prévia', () => {
  it('quatro linhas na ordem 427 459 426 442, cada uma com #issue repo e 6 bolinhas', async () => {
    await abrir(RESPOSTA_EM_ETAPAS);
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (4)' })).toBeInTheDocument();
    const todas = linhas();
    expect(todas.map(issueDa)).toEqual(['#427', '#459', '#426', '#442']);
    // O repositório vem com a chave do quadro em cada linha, inclusive a do dono: `workspace`, nunca `ws`.
    expect(within(todas[0]).getByText('bio')).toBeInTheDocument();
    expect(within(todas[1]).getByText('workspace')).toBeInTheDocument();
    expect(within(todas[1]).queryByText('ws')).toBeNull();
    expect(within(todas[2]).getByText('bio')).toBeInTheDocument();
    expect(within(todas[3]).getByText('tools')).toBeInTheDocument();
    for (const linha of todas) expect(bolinhas(linha)).toHaveLength(6);
    // As bolinhas ligadas: o trilho é um grupo só, com as 6 dentro.
    expect(within(todas[0]).getAllByRole('group')).toHaveLength(1);
    expect(within(todas[0]).getByRole('group', { name: 'Etapas de #427' })).toBeInTheDocument();
  });

  it('a legenda aparece uma vez depois da última linha com os 6 rótulos', async () => {
    await abrir(RESPOSTA_EM_ETAPAS);
    const [unica, ...outras] = legenda();
    expect(outras).toHaveLength(0);
    expect(Array.from(unica.children).map((c) => c.textContent)).toEqual([
      'Fila',
      'Constr',
      'Conf',
      'Rev',
      'Dev',
      'Publicado',
    ]);
    const ultima = linhas()[3];
    expect(ultima.compareDocumentPosition(unica) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(secao().contains(unica)).toBe(true);
  });

  it('os quatro detalhes da prévia', async () => {
    await abrir(RESPOSTA_EM_ETAPAS);
    const [r427, r459, r426, r442] = linhas();
    expect(within(r427).getByText('construção S2 · 14 min')).toBeInTheDocument();
    expect(within(r459).getByText('parou: Verifier')).toBeInTheDocument();
    expect(within(r426).getByText('aguardando ficha')).toBeInTheDocument();
    expect(within(r442).getByText('Publicado 20/12')).toBeInTheDocument();
  });

  it('o relógio do navegador em 2030 não muda os tempos', async () => {
    const { unmount } = await abrir(RESPOSTA_EM_ETAPAS);
    expect(within(linhas()[0]).getByText('construção S2 · 14 min')).toBeInTheDocument();
    unmount();
    // Outro dia no aparelho: a data do celular errada não entra na conta.
    vi.setSystemTime(new Date('2026-12-20T20:31:26Z'));
    await abrir(RESPOSTA_EM_ETAPAS);
    expect(within(linhas()[0]).getByText('construção S2 · 14 min')).toBeInTheDocument();
    expect(within(linhas()[0]).getByText('editando src/app/painel/page.tsx · há 23 s')).toBeInTheDocument();
  });
});

describe('uma linha por issue', () => {
  it('aprovar_ficha não vira linha e continua em Esperando você', async () => {
    const ficha: ItemDoDono = {
      tipo: 'aprovar_ficha',
      issue: null,
      titulo: 'Fichas automáticas',
      desde: null,
      motivo: null,
      pr: { repo: 'unum-people-docs', numero: 7 },
      sha: null,
      etapa: null,
    };
    await abrir(respostaEmEtapasCom({ esperando_o_dono: [...RESPOSTA_EM_ETAPAS.esteira!.esperando_o_dono, ficha] }));
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (4)' })).toBeInTheDocument();
    expect(linhas()).toHaveLength(4);
    const esperando = screen.getByRole('region', { name: 'Esperando você (2)' });
    expect(within(esperando).getByText('Ficha de produção #7: Fichas automáticas')).toBeInTheDocument();
    expect(within(secao()).queryByText(/Ficha de produção/)).toBeNull();
  });
});

describe('ordem e contagem', () => {
  it('o título conta as publicadas escondidas: 13 linhas contadas, 11 à vista', async () => {
    await abrir(
      respostaEmEtapasCom({
        ...SEM_LINHAS,
        execucoes: RESPOSTA_EM_ETAPAS.esteira!.execucoes,
        publicadas: publicadas(12),
      }),
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (13)' })).toBeInTheDocument();
    expect(linhas()).toHaveLength(11);
    expect(issueDa(linhas()[0])).toBe('#427');
    expect(issueDa(linhas()[10])).toBe('#2009');
  });
});

describe('bolinhas', () => {
  it('nome acessível e data-estado dos 4 estados nas 6 etapas', async () => {
    await abrir(RESPOSTA_EM_ETAPAS);
    const [r427, r459, r426, r442] = linhas();
    expect(nomes(r427)).toEqual([
      'Fila: feita',
      'Construindo: agora',
      'Conferindo: ainda não',
      'Revisão: ainda não',
      'Development: ainda não',
      'Publicado: ainda não',
    ]);
    expect(estadosDe(r427)).toEqual(['feita', 'agora', 'futura', 'futura', 'futura', 'futura']);
    expect(nomes(r459)).toEqual([
      'Fila: feita',
      'Construindo: feita',
      'Conferindo: parou aqui',
      'Revisão: ainda não',
      'Development: ainda não',
      'Publicado: ainda não',
    ]);
    expect(estadosDe(r459)).toEqual(['feita', 'feita', 'parou', 'futura', 'futura', 'futura']);
    expect(nomes(r426)).toEqual([
      'Fila: feita',
      'Construindo: feita',
      'Conferindo: feita',
      'Revisão: feita',
      'Development: agora',
      'Publicado: ainda não',
    ]);
    expect(estadosDe(r426)).toEqual(['feita', 'feita', 'feita', 'feita', 'agora', 'futura']);
    expect(nomes(r442).every((n, i) => n === ['Fila', 'Construindo', 'Conferindo', 'Revisão', 'Development', 'Publicado'][i] + ': feita')).toBe(true);
  });

  it('cada estado tem a sua forma e o parou é vermelho', async () => {
    await abrir(RESPOSTA_EM_ETAPAS);
    const [r427, r459] = linhas();
    expect(bolinhas(r427).map((b) => b.textContent)).toEqual(['●', '◉', '○', '○', '○', '○']);
    expect(bolinhas(r459).map((b) => b.textContent)).toEqual(['●', '●', '✖', '○', '○', '○']);
    expect(bolinhas(r459)[2]).toHaveClass('text-red-600');
    // Só o ✖ é vermelho: a forma é o que diz o estado, e a cor reforça.
    for (const [i, bolinha] of bolinhas(r459).entries()) {
      if (i !== 2) expect(bolinha).not.toHaveClass('text-red-600');
    }
  });

  it('o trilho tem o nome Etapas de #issue e a 459 e a 442 da fixture', async () => {
    await abrir(RESPOSTA_EM_ETAPAS);
    const [r427, r459, r426, r442] = linhas();
    for (const [linha, issue] of [[r427, 427], [r459, 459], [r426, 426], [r442, 442]] as const) {
      expect(within(linha).getByRole('group', { name: `Etapas de #${issue}` })).toBeInTheDocument();
    }
    const parou = within(r459).getByRole('img', { name: 'Conferindo: parou aqui' });
    expect(parou).toHaveAttribute('data-estado', 'parou');
    expect(within(r459).getByRole('img', { name: 'Revisão: ainda não' })).toBeInTheDocument();
    expect(estadosDe(r442)).toEqual(Array(6).fill('feita'));
    expect(within(r442).getByRole('img', { name: 'Publicado: feita' })).toBeInTheDocument();
  });
});

describe('coluna da esquerda', () => {
  it('#issue e a chave do quadro, só #issue com repo nulo, e o título embaixo', async () => {
    const execucao = { ...RESPOSTA_EM_ETAPAS.esteira!.execucoes[0], repo_alvo: 'workspace' };
    const semRepo = { ...RESPOSTA_EM_ETAPAS.esteira!.execucoes[0], issue: 430, repo_alvo: null, titulo: 'Sem repositório' };
    await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, execucoes: [execucao, semRepo] }));
    const [r427, r430] = linhas();
    expect(within(r427).getByText('workspace')).toBeInTheDocument();
    expect(within(r427).queryByText('ws')).toBeNull();
    const titulo = within(r427).getByText(execucao.titulo);
    const link = within(r427).getByRole('link', { name: '#427' });
    expect(link.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Sem repo, a coluna é só `#430` e o título.
    expect(within(r430).getByRole('link', { name: '#430' })).toBeInTheDocument();
    expect(within(r430).getByText('Sem repositório')).toBeInTheDocument();
    expect(within(r430).queryByText(/^(bio|tools|workspace|api)$/)).toBeNull();
  });

  it('tocar #issue abre a issue em nova aba com noopener noreferrer', async () => {
    await abrir(RESPOSTA_EM_ETAPAS);
    const link = within(linhas()[1]).getByRole('link', { name: '#459' });
    expect(link).toHaveAttribute('href', `${CAMINHO}/unum-people-docs/issues/459`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('Abrir o PR da linha mesclar_pr abre o PR em nova aba', async () => {
    const mesclar: ItemDoDono = {
      tipo: 'mesclar_pr',
      issue: 410,
      titulo: 'Tela nova',
      desde: null,
      motivo: null,
      pr: { repo: 'unum-people-workspace', numero: 216 },
      sha: null,
      etapa: null,
    };
    await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, esperando_o_dono: [mesclar] }));
    const link = within(secao()).getByRole('link', { name: 'Abrir o PR' });
    expect(link).toHaveAttribute('href', `${CAMINHO}/unum-people-workspace/pull/216`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    // Essa linha para em Revisão, o PR a mesclar.
    expect(nomes(linhas()[0])[3]).toBe('Revisão: parou aqui');
  });
});

describe('publicadas escondidas', () => {
  const botao = (nome: string | RegExp) => screen.queryByRole('button', { name: nome });

  it('com 10 não há botão, com 11 e com 140 só as 10 mais recentes e o botão com o total', async () => {
    const dez = await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, publicadas: publicadas(10) }));
    expect(linhas()).toHaveLength(10);
    expect(botao(/publicadas|mais recentes/)).toBeNull();
    dez.unmount();

    const onze = await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, publicadas: publicadas(11) }));
    expect(linhas()).toHaveLength(10);
    expect(botao('Mostrar as 11 publicadas')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (11)' })).toBeInTheDocument();
    onze.unmount();

    await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, publicadas: publicadas(140) }));
    expect(linhas()).toHaveLength(10);
    expect(issueDa(linhas()[0])).toBe('#2000');
    expect(issueDa(linhas()[9])).toBe('#2009');
    expect(botao('Mostrar as 140 publicadas')).toBeInTheDocument();
  });

  it('tocar o botão mostra as 140 e tocar de novo volta a 10', async () => {
    await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, publicadas: publicadas(140) }));
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar as 140 publicadas' }));
    expect(linhas()).toHaveLength(140);
    expect(botao('Mostrar as 140 publicadas')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar só as 10 mais recentes' }));
    expect(linhas()).toHaveLength(10);
    expect(botao('Mostrar as 140 publicadas')).toBeInTheDocument();
  });
});

describe('API anterior', () => {
  it('a fixture de hoje sem publicadas e sem etapa dá 3 linhas', async () => {
    const hoje = respostaCom();
    expect(hoje.esteira).not.toHaveProperty('publicadas');
    await abrir(hoje);
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (3)' })).toBeInTheDocument();
    const [r427, r428, r424] = linhas();
    expect(issueDa(r427)).toBe('#427');
    expect(nomes(r427)[1]).toBe('Construindo: agora');
    expect(issueDa(r428)).toBe('#428');
    expect(nomes(r428)[0]).toBe('Fila: agora');
    expect(issueDa(r424)).toBe('#424');
    expect(nomes(r424)[4]).toBe('Development: agora');
    expect(screen.queryByRole('button', { name: /publicadas/ })).toBeNull();
  });
});

describe('diferenças da prévia', () => {
  it('a 459 para na 3ª bolinha e a 427 acende a 2ª', async () => {
    await abrir(RESPOSTA_EM_ETAPAS);
    const [r427, r459] = linhas();
    // A prévia pintava a construção na 3ª bolinha e o Verifier na 4ª: vale a regra das 6 etapas (AD-032).
    expect(estadosDe(r427)).toEqual(['feita', 'agora', 'futura', 'futura', 'futura', 'futura']);
    expect(estadosDe(r459)).toEqual(['feita', 'feita', 'parou', 'futura', 'futura', 'futura']);
    expect(estadosDe(r459)[3]).not.toBe('parou');
    expect(within(r459).getByText('parou: Verifier')).toBeInTheDocument();
    const motivo = within(r459).getByText('Motivo: o Verifier achou 2 falhas e a correção não passou');
    expect(within(r459).getByText('parou: Verifier').compareDocumentPosition(motivo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('status na hora', () => {
  it('a página mostra a 427 em Publicado agora e a 473 com Instala quando a #469 terminar', async () => {
    await abrir(
      respostaEmEtapasCom({
        ...SEM_LINHAS,
        aguardando_publicacao: [
          {
            issue: 427,
            titulo: 'Unum Bio: painel mais simples',
            repo_alvo: 'bio',
            desde: '2026-12-21T10:58:53Z',
            publicando: { ficha: 240, desde: '2026-12-21T10:58:53Z' },
            instalacao: null,
          },
          {
            issue: 473,
            titulo: 'Esteira: o status na hora',
            repo_alvo: 'workspace',
            desde: '2026-12-21T11:19:53Z',
            publicando: null,
            instalacao: { depois_de: [469], instalador: false },
          },
        ],
      }),
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (2)' })).toBeInTheDocument();
    const [r427, r473] = linhas();
    expect(issueDa(r427)).toBe('#427');
    expect(within(r427).getByText('Publicando…')).toBeInTheDocument();
    expect(within(r427).getByText('Ficha #240')).toBeInTheDocument();
    expect(within(r427).getByText('desde 07:58 do dia 21/12')).toBeInTheDocument();
    expect(issueDa(r473)).toBe('#473');
    expect(within(r473).getByText('Instala quando a #469 terminar')).toBeInTheDocument();
    for (const linha of [r427, r473]) {
      expect(nomes(linha)[5]).toBe('Publicado: agora');
      expect(estadosDe(linha)[5]).toBe('agora');
    }
  });

  it('a página mostra a publicação que falhou em Esperando você, com o link da ficha, e sem linha no trilho', async () => {
    const falhou: ItemDoDono = {
      tipo: 'publicacao_falhou',
      issue: 427,
      titulo: 'Unum Bio: painel mais simples',
      desde: '2026-12-21T11:01:15Z',
      motivo: 'a publicação terminou e a ficha não foi ao ar; veja o resumo na ficha',
      pr: { repo: 'unum-people-workspace', numero: 240 },
      sha: null,
      etapa: null,
    };
    await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, esperando_o_dono: [falhou] }));
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (0)' })).toBeInTheDocument();
    expect(within(secao()).queryAllByRole('listitem')).toHaveLength(0);
    const esperando = screen.getByRole('region', { name: 'Esperando você (1)' });
    expect(within(esperando).getByText('A publicação da ficha #240 falhou')).toBeInTheDocument();
    expect(
      within(esperando).getByText('Motivo: a publicação terminou e a ficha não foi ao ar; veja o resumo na ficha'),
    ).toBeInTheDocument();
    expect(
      within(esperando).getByText('Veja o resumo na ficha. Para tentar de novo, aprove a ficha outra vez.'),
    ).toBeInTheDocument();
    expect(within(esperando).getByText('desde 08:01 do dia 21/12')).toBeInTheDocument();
    expect(within(esperando).getByRole('link', { name: 'Abrir a ficha' })).toHaveAttribute(
      'href',
      `${CAMINHO}/unum-people-workspace/pull/240`,
    );
    expect(within(esperando).queryByText('Tipo novo; veja no GitHub.')).toBeNull();
  });
});

describe('link da ficha', () => {
  const PR_243 = `${CAMINHO}/unum-people-workspace/pull/243`;
  const aprovando = {
    issue: 480,
    titulo: 'Esteira: a linha da issue mostra a ficha',
    repo_alvo: 'api',
    // A issue chega em Aguardando publicação antes de a ficha abrir: o desde do item (11:30Z) e o da ficha (11:40Z) são instantes diferentes.
    desde: '2026-12-21T11:30:00Z',
    publicando: null,
    aprovacao: { ficha: 243, desde: '2026-12-21T11:40:00Z' },
  };

  it('a página desenha a 480 com esperando sua aprovação, Ficha #243 e o link Aprovar a ficha que abre o PR em nova aba', async () => {
    await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, aguardando_publicacao: [aprovando] }));
    const [r480] = linhas();
    expect(issueDa(r480)).toBe('#480');
    expect(within(r480).getByText('esperando sua aprovação')).toBeInTheDocument();
    expect(within(r480).getByText('Ficha #243')).toBeInTheDocument();
    expect(within(r480).getByText('desde 08:40 do dia 21/12')).toBeInTheDocument();
    const link = within(r480).getByRole('link', { name: 'Aprovar a ficha' });
    expect(link).toHaveAttribute('href', PR_243);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(nomes(r480)[4]).toBe('Development: agora');
    expect(estadosDe(r480)[4]).toBe('agora');
  });

  it('a linha da 480 mostra o desde da ficha (08:40) e não o desde do item (08:30)', async () => {
    await abrir(respostaEmEtapasCom({ ...SEM_LINHAS, aguardando_publicacao: [aprovando] }));
    const [r480] = linhas();
    expect(within(r480).getByText('desde 08:40 do dia 21/12')).toBeInTheDocument();
    expect(within(r480).queryByText('desde 08:30 do dia 21/12')).toBeNull();
  });

  it('Abrir a ficha de Esperando você continua, e a linha com aprovacao não o repete', async () => {
    const aprovarFicha: ItemDoDono = {
      tipo: 'aprovar_ficha',
      issue: null,
      titulo: 'Esteira: a linha da issue mostra a ficha',
      desde: '2026-12-21T11:40:00Z',
      motivo: null,
      pr: { repo: 'unum-people-workspace', numero: 243 },
      sha: null,
      etapa: null,
    };
    await abrir(
      respostaEmEtapasCom({ ...SEM_LINHAS, esperando_o_dono: [aprovarFicha], aguardando_publicacao: [aprovando] }),
    );
    const esperando = screen.getByRole('region', { name: 'Esperando você (1)' });
    expect(within(esperando).getByRole('link', { name: 'Abrir a ficha' })).toHaveAttribute('href', PR_243);
    expect(within(esperando).queryByRole('link', { name: 'Aprovar a ficha' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (1)' })).toBeInTheDocument();
    expect(linhas()).toHaveLength(1);
    expect(within(linhas()[0]).queryByRole('link', { name: 'Abrir a ficha' })).toBeNull();
    expect(within(linhas()[0]).getAllByRole('link', { name: 'Aprovar a ficha' })).toHaveLength(1);
  });
});
