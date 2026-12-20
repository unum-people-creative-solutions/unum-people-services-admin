import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EsteiraPage from './page';
import { esteiraService } from '@/services/esteiraService';
import { ITEM_426, RESPOSTA, renderizar, respostaCom } from '@/test/esteiraAoVivo';
import type { RespostaDaEsteira } from '@/types/esteiraAoVivo';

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
const TITULOS = [
  'Esperando você (1)',
  'Rodando agora (1)',
  'Na fila (1)',
  'Aguardando publicação (1)',
  'Terminadas nas últimas 24 h (1)',
  'Máquina',
];

describe('Esteira ao vivo', () => {
  it('mostra a faixa e as seis seções nesta ordem', async () => {
    await abrir(RESPOSTA);
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titulos).toEqual(TITULOS);
    const faixa = screen.getByText('Ao vivo · atualizado há 15 s');
    const primeiro = screen.getByRole('heading', { level: 2, name: TITULOS[0] });
    expect(faixa.compareDocumentPosition(primeiro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Esteira' })).toBeInTheDocument();
  });

  it('a contagem acompanha a lista', async () => {
    await abrir(respostaCom({ esperando_o_dono: [RESPOSTA.esteira!.esperando_o_dono[0], ITEM_426] }));
    expect(screen.getByRole('heading', { level: 2, name: 'Esperando você (2)' })).toBeInTheDocument();
    const vazia = respostaCom({ execucoes: [], terminadas: [], fila: [], esperando_o_dono: [], aguardando_publicacao: [] });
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
      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(6);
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

  it('seção vazia', async () => {
    await abrir(respostaCom({ execucoes: [], terminadas: [], fila: [], esperando_o_dono: [], aguardando_publicacao: [] }));
    expect(screen.getByText('Nada esperando você.')).toBeInTheDocument();
    expect(screen.getByText('Nada rodando agora.')).toBeInTheDocument();
    expect(screen.getByText('Fila vazia.')).toBeInTheDocument();
    expect(screen.getByText('Nada aguardando publicação.')).toBeInTheDocument();
    expect(screen.getByText('Nada terminou nas últimas 24 h.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Esperando você (0)' })).toBeInTheDocument();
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

  it('rodando agora mostra a execução 427', async () => {
    await abrir(RESPOSTA);
    const execucao = within(secao(/Rodando agora/)).getByRole('listitem');
    expect(within(execucao).getByText('#427 Unum Bio: painel mais simples, com o cartão, o compartilhar com a plaquinha')).toBeInTheDocument();
    expect(within(execucao).getByText('bio')).toBeInTheDocument();
    expect(within(execucao).getByText('construção')).toBeInTheDocument();
    expect(within(execucao).getByText('construção S1 · sonnet-high')).toBeInTheDocument();
    expect(within(execucao).getByText('na execução há 20 min')).toBeInTheDocument();
    expect(within(execucao).getByText('sessão há 8 min')).toBeInTheDocument();
    expect(within(execucao).getByText('US$ 1,48 em 1 sessão terminada')).toBeInTheDocument();
    expect(within(execucao).getByText('editando src/app/painel/page.tsx')).toBeInTheDocument();
    expect(within(execucao).getByText('há 23 s')).toBeInTheDocument();
    expect(within(execucao).queryByText(/Sem ação nova/)).toBeNull();
  });

  it('rodando agora destaca a sessão sem ação nova', async () => {
    const parada = structuredClone(RESPOSTA.esteira!.execucoes[0]);
    parada.acao = { texto: 'rodando go test ./...', em: '2026-12-17T21:50:35Z' };
    await abrir(respostaCom({ execucoes: [parada] }));
    const execucao = within(secao(/Rodando agora/)).getByRole('listitem');
    expect(within(execucao).getByText('Sem ação nova há 10 min')).toBeInTheDocument();
  });

  it('a fila sai na ordem recebida', async () => {
    const [primeiro] = RESPOSTA.esteira!.fila;
    const fila = [
      { ...primeiro, issue: 440, titulo: 'Terceira na ordem', ordem: 30, espera: null },
      { ...primeiro, issue: 428, titulo: 'Primeira na ordem', ordem: 10 },
      { ...primeiro, issue: 429, titulo: 'Segunda na ordem', ordem: 20, repo_alvo: 'api', espera: null },
    ];
    await abrir(respostaCom({ fila }));
    const itens = within(secao(/Na fila/)).getAllByRole('listitem');
    expect(itens.map((li) => within(li).getByText(/^#\d+ /).textContent)).toEqual([
      '#440 Terceira na ordem',
      '#428 Primeira na ordem',
      '#429 Segunda na ordem',
    ]);
    expect(within(itens[0]).getByText('Próxima a começar')).toBeInTheDocument();
    expect(within(itens[1]).getByText('Espera #426, #427')).toBeInTheDocument();
    expect(within(itens[2]).getByText('Na fila')).toBeInTheDocument();
    expect(within(itens[2]).getByText('api')).toBeInTheDocument();
  });

  it('aguardando publicação e terminadas mostram o que o plano pede', async () => {
    await abrir(RESPOSTA);
    const publicacao = within(secao(/Aguardando publicação/)).getByRole('listitem');
    expect(within(publicacao).getByText('#424 Unum Bio na API: os dados do cartão de visita, o arquivo de contato e')).toBeInTheDocument();
    expect(within(publicacao).getByText('api')).toBeInTheDocument();
    expect(within(publicacao).getByText('desde 13:10 do dia 17/12')).toBeInTheDocument();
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
    expect(screen.getByRole('link', { name: 'Abrir o PR' })).toHaveAttribute(
      'href',
      'https://github.com/unum-people-creative-solutions/unum-people-workspace/pull/216',
    );
  });

  it('texto da resposta aparece como texto', async () => {
    const perigo = '<script>alert(1)</script>';
    const execucao = structuredClone(RESPOSTA.esteira!.execucoes[0]);
    execucao.titulo = perigo;
    execucao.acao = { texto: perigo, em: '2026-12-17T22:00:12Z' };
    const { container } = await abrir(respostaCom({ execucoes: [execucao] }));
    expect(container.querySelector('script')).toBeNull();
    expect(document.querySelector('script')).toBeNull();
    expect(screen.getByText(`#427 ${perigo}`)).toBeInTheDocument();
    expect(screen.getByText(perigo)).toBeInTheDocument();
  });
});
