import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EsteiraPage from './page';
import { esteiraService } from '@/services/esteiraService';
import { ITEM_426, RESPOSTA, renderizar, respostaCom } from '@/test/esteiraAoVivo';
import type { ItemDoDono, RespostaDaEsteira } from '@/types/esteiraAoVivo';

vi.mock('@/lib/cognito', () => ({ userPool: {} }));

// O relógio do navegador fica parado em 2030: a conta dos tempos é a da resposta (S1-11), então
// nada do que a tela escreve muda com a data daqui.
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

const secao = (nome: RegExp | string) => screen.getByRole('region', { name: nome });
// esteira-em-etapas S1-8: o trilho no topo; saem Rodando agora, Na fila e Aguardando publicação.
const TITULOS = ['Issues por etapa (3)', 'Esperando você (1)', 'Terminadas nas últimas 24 h (1)', 'Máquina'];
const SECOES_QUE_SAIRAM = ['Rodando agora', 'Na fila', 'Aguardando publicação'];
const TODAS_VAZIAS = { execucoes: [], terminadas: [], fila: [], esperando_o_dono: [], aguardando_publicacao: [] };

describe('Esteira ao vivo', () => {
  it('mostra a faixa e as cinco seções nesta ordem, sem as três que saíram', async () => {
    await abrir(RESPOSTA);
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titulos).toEqual(TITULOS);
    for (const saiu of SECOES_QUE_SAIRAM) {
      expect(screen.queryByRole('heading', { name: new RegExp(`^${saiu}`) })).toBeNull();
    }
    // A faixa, depois as quatro seções: cinco elementos nessa ordem.
    const faixa = screen.getByText('Ao vivo · atualizado há 15 s');
    const primeiro = screen.getByRole('heading', { level: 2, name: TITULOS[0] });
    expect(faixa.compareDocumentPosition(primeiro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Esteira' })).toBeInTheDocument();
  });

  it('a contagem acompanha a lista', async () => {
    await abrir(respostaCom({ esperando_o_dono: [RESPOSTA.esteira!.esperando_o_dono[0], ITEM_426] }));
    expect(screen.getByRole('heading', { level: 2, name: 'Esperando você (2)' })).toBeInTheDocument();
    const vazia = respostaCom(TODAS_VAZIAS);
    expect(vazia.esteira!.execucoes).toHaveLength(0);
  });

  it('sem_sinal apaga as seções', async () => {
    const { unmount } = await abrir(respostaCom({}, { sinal: 'sem_sinal', idade_s: 9000 }));
    expect(screen.getByText('Sem sinal da máquina desde 19:00 (desligada ou sem rede). Abaixo, a foto das 19:00.')).toBeInTheDocument();
    for (const nome of TITULOS) {
      const titulo = screen.getByRole('heading', { level: 2, name: nome });
      expect(titulo.closest('section')).toHaveAttribute('data-apagado', 'true');
    }
    unmount();
    for (const sinal of ['ao_vivo', 'atrasado'] as const) {
      const { unmount: sair } = await abrir(respostaCom({}, { sinal }));
      expect(document.querySelectorAll('[data-apagado]')).toHaveLength(0);
      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(4);
      sair();
    }
  });

  it('nunca e ilegivel mostram só a faixa', async () => {
    const semFoto = { gerado_em: null, idade_s: null, esteira: null } as const;
    const { unmount } = await abrir({ ...RESPOSTA, ...semFoto, sinal: 'nunca' });
    expect(screen.getByText('A máquina ainda não mandou nada.')).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    unmount();
    await abrir({ ...RESPOSTA, ...semFoto, sinal: 'ilegivel', motivo: 'versao 2' });
    expect(screen.getByText('A máquina mandou um arquivo que a API não entendeu: versao 2')).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  });

  it('sem nenhuma issue a seção diz a frase de vazio', async () => {
    await abrir(respostaCom({ ...TODAS_VAZIAS, publicadas: [] }));
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (0)' })).toBeInTheDocument();
    expect(
      within(secao(/^Issues por etapa/)).getByText('Nenhuma issue na esteira agora nem publicada nos últimos 7 dias.'),
    ).toBeInTheDocument();
    expect(within(secao(/^Issues por etapa/)).queryAllByRole('listitem')).toHaveLength(0);
    // As outras seções dizem o que diziam.
    expect(screen.getByText('Nada esperando você.')).toBeInTheDocument();
    expect(screen.getByText('Nada terminou nas últimas 24 h.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Esperando você (0)' })).toBeInTheDocument();
  });

  it('Esperando você mostra os 8 tipos, inclusive os que também viram linha', async () => {
    const base = { desde: null, motivo: null, pr: null, sha: null, etapa: null } as const;
    const itens: ItemDoDono[] = [
      { ...base, tipo: 'precisa_do_dono', issue: 501, titulo: 'Precisa', etapa: 'provas' },
      { ...base, tipo: 'mesclar_pr', issue: 502, titulo: 'Mesclar', pr: { repo: 'unum-people-workspace', numero: 9 } },
      { ...base, tipo: 'aprovar_ficha', issue: null, titulo: 'Ficha', pr: { repo: 'unum-people-docs', numero: 3 } },
      { ...base, tipo: 'rodar_instalador', issue: null, titulo: null, sha: '77c0d1a' },
      { ...base, tipo: 'atualizacao_recusada', issue: null, titulo: null, sha: '77c0d1a' },
      { ...base, tipo: 'problema_da_maquina', issue: 503, titulo: 'Máquina' },
      { ...base, tipo: 'card_sem_execucao', issue: 504, titulo: 'Sem execução', motivo: 'Em execução' },
      { ...base, tipo: 'distribuidor_desligado', issue: null, titulo: null },
    ];
    await abrir(respostaCom({ ...TODAS_VAZIAS, esperando_o_dono: itens }));
    expect(screen.getByRole('heading', { level: 2, name: 'Esperando você (8)' })).toBeInTheDocument();
    const cartoes = within(secao(/^Esperando você/)).getAllByRole('listitem');
    expect(cartoes).toHaveLength(8);
    expect(within(cartoes[0]).getByText('#501 Precisa')).toBeInTheDocument();
    expect(within(cartoes[1]).getByText('#502 Mesclar')).toBeInTheDocument();
    expect(within(cartoes[2]).getByText('Ficha de produção #3: Ficha')).toBeInTheDocument();
    expect(within(cartoes[3]).getByText('A esteira precisa do instalador (77c0d1a)')).toBeInTheDocument();
    expect(within(cartoes[4]).getByText('A esteira não se atualizou para 77c0d1a')).toBeInTheDocument();
    expect(within(cartoes[5]).getByText('#503 não começa: problema da máquina')).toBeInTheDocument();
    expect(within(cartoes[6]).getByText('#504 está em Em execução sem execução na máquina')).toBeInTheDocument();
    expect(within(cartoes[7]).getByText('O distribuidor está desligado')).toBeInTheDocument();
    // Os 4 com issue também viram linha do trilho; os outros 4 não.
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (4)' })).toBeInTheDocument();
  });

  it('esperando você mostra os dois itens do exemplo', async () => {
    await abrir(respostaCom({ esperando_o_dono: [RESPOSTA.esteira!.esperando_o_dono[0], ITEM_426] }));
    const itens = within(secao(/Esperando você/)).getAllByRole('listitem');
    expect(itens).toHaveLength(2);
    expect(within(itens[0]).getByText('A esteira precisa do instalador (77c0d1a)')).toBeInTheDocument();
    expect(within(itens[0]).getByText('Muda: .github/scripts/varredura_local.py')).toBeInTheDocument();
    expect(within(itens[0]).getByText('desde 15:52 do dia 17/12')).toBeInTheDocument();
    expect(within(itens[1]).getByText('#426 Unum Bio: a página ganha a aba Cartão, com Salvar contato')).toBeInTheDocument();
    expect(within(itens[1]).getByText('Motivo: as provas seguem vermelhas depois de 3 correções')).toBeInTheDocument();
    expect(within(itens[1]).getByText('Leia o comentário da esteira na issue, resolva e devolva o card para Pronta.')).toBeInTheDocument();
    expect(within(itens[1]).getByRole('link', { name: 'Abrir a issue' })).toHaveAttribute(
      'href',
      'https://github.com/unum-people-creative-solutions/unum-people-docs/issues/426',
    );
  });

  it('o comando do instalador sai num bloco pre', async () => {
    await abrir(RESPOSTA);
    const comando =
      'cd ~/unum-people-workspace && git fetch origin main && bash <(git show origin/main:.github/esteira/instalar.sh)';
    const bloco = within(secao(/Esperando você/)).getByText(comando);
    expect(bloco.tagName).toBe('PRE');
    expect(within(secao(/Esperando você/)).getByText('Rode na máquina, sem execução em andamento:')).toBeInTheDocument();
    expect(within(secao(/Esperando você/)).queryByRole('link')).toBeNull();
  });

  it('terminadas mostra o que o plano pede', async () => {
    await abrir(RESPOSTA);
    const terminada = within(secao(/Terminadas nas últimas 24 h/)).getByRole('listitem');
    expect(within(terminada).getByText('#431 Fichas automáticas: a detecção só roda quando há o que conferir')).toBeInTheDocument();
    expect(within(terminada).getByText('16:55')).toBeInTheDocument();
    expect(within(terminada).getByText('Parou: o envio do ramo falhou')).toBeInTheDocument();
    expect(within(terminada).getByText('US$ 6,20')).toBeInTheDocument();
  });

  it('máquina mostra o distribuidor, o esvaziamento e os erros', async () => {
    await abrir(
      respostaCom({
        maquina: { distribuidor: 'rodando', n_max: 2, esvaziando_para: '77c0d1a' },
        erros: [{ secao: 'github', motivo: 'rate limit' }, { secao: 'local', motivo: 'disco cheio' }],
      }),
    );
    const maquina = within(secao('Máquina'));
    expect(maquina.getByText('Distribuidor rodando (até 2 ao mesmo tempo)')).toBeInTheDocument();
    expect(maquina.getByText('Esvaziando para se atualizar para 77c0d1a')).toBeInTheDocument();
    expect(maquina.getByText('Não li o GitHub: rate limit. Quadro de 18:59')).toBeInTheDocument();
    expect(maquina.getByText('Erro na máquina: disco cheio')).toBeInTheDocument();
  });

  it('a seção Máquina traz o grupo Issues ao mesmo tempo com os botões 1 a 5 e aria-pressed ao lado do título', async () => {
    await abrir(RESPOSTA);
    const maquina = secao('Máquina');
    const grupo = within(maquina).getByRole('group', { name: 'Issues ao mesmo tempo' });
    const botoes = within(grupo).getAllByRole('button');
    expect(botoes.map((b) => b.textContent)).toEqual(['1', '2', '3', '4', '5']);
    for (const botao of botoes) expect(botao).toHaveAttribute('aria-pressed');
    // No cabeçalho, ao lado do título: o `h2` e o grupo têm o mesmo pai, e o pai é a faixa de cima da seção.
    const titulo = within(maquina).getByRole('heading', { level: 2, name: 'Máquina' });
    expect(grupo.parentElement).toBe(titulo.parentElement);
    expect(titulo.compareDocumentPosition(grupo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Só a seção Máquina ganha o grupo.
    expect(screen.getAllByRole('group', { name: 'Issues ao mesmo tempo' })).toHaveLength(1);
  });

  it('todo link abre em nova aba', async () => {
    const mesclar = {
      tipo: 'mesclar_pr', issue: 410, titulo: 'Tela nova', desde: null, motivo: null, sha: null,
      pr: { repo: 'unum-people-workspace', numero: 216 },
    } as const;
    await abrir(respostaCom({ esperando_o_dono: [ITEM_426, mesclar] }));
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThanOrEqual(2);
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    // O PR abre da linha do trilho e do cartão de Esperando você: os dois com o mesmo link.
    const abrirOPr = screen.getAllByRole('link', { name: 'Abrir o PR' });
    expect(abrirOPr).toHaveLength(2);
    for (const link of abrirOPr) {
      expect(link).toHaveAttribute('href', 'https://github.com/unum-people-creative-solutions/unum-people-workspace/pull/216');
    }
  });

  it('texto da resposta aparece como texto', async () => {
    const perigo = '<script>alert(1)</script>';
    const execucao = structuredClone(RESPOSTA.esteira!.execucoes[0]);
    execucao.titulo = perigo;
    execucao.acao = { texto: perigo, em: '2026-12-17T22:00:12Z' };
    const { container } = await abrir(respostaCom({ execucoes: [execucao] }));
    expect(container.querySelector('script')).toBeNull();
    expect(document.querySelector('script')).toBeNull();
    // O título e a ação saem como texto na linha do trilho.
    const linha = within(secao(/^Issues por etapa/)).getAllByRole('listitem')[0];
    expect(within(linha).getByText(perigo)).toBeInTheDocument();
    expect(within(linha).getByText(`${perigo} · há 23 s`)).toBeInTheDocument();
  });
});
