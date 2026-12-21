import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EsteiraPage from './page';
import { esteiraService } from '@/services/esteiraService';
import { ApiError } from '@/lib/apiError';
import { RESPOSTA, RESPOSTA_N, clienteDeTeste, renderizar, respostaNCom } from '@/test/esteiraAoVivo';
import type { MaquinaDaEsteira, PedidoDeN, RespostaDaEsteira } from '@/types/esteiraAoVivo';

vi.mock('@/lib/cognito', () => ({ userPool: {} }));

// Relógio falso inteiro: a consulta de 15 s e o relógio de 1 s andam só quando o teste manda.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-20T21:04:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const avancar = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

// Uma promessa que o teste resolve ou rejeita quando quiser: o PUT e a consulta "em voo".
function adiada<T>() {
  let resolver!: (valor: T) => void;
  let rejeitar!: (erro: unknown) => void;
  const promessa = new Promise<T>((ok, erro) => {
    resolver = ok;
    rejeitar = erro;
  });
  return { promessa, resolver, rejeitar };
}

const PEDIDO_4: PedidoDeN = { n: 4, em: '2026-12-20T21:03:00Z' };
const MAQUINA_DE_HOJE = RESPOSTA_N.esteira!.maquina;

// A resposta do plano com outro pedido (ou nenhum) e, se for o caso, outra máquina.
function respostaDoPedido(pedido: PedidoDeN | null, maquina: Partial<MaquinaDaEsteira> = {}, topo: Partial<RespostaDaEsteira> = {}) {
  return respostaNCom({ maquina: { ...MAQUINA_DE_HOJE, ...maquina } }, { n_pedido: pedido, ...topo });
}

async function abrir(primeira: RespostaDaEsteira = RESPOSTA_N) {
  const aoVivo = vi.spyOn(esteiraService, 'aoVivo').mockResolvedValue(primeira);
  // Quem abre duas vezes no mesmo teste (um caso por número) recebe o mesmo espião: sem chamadas antigas.
  const pedirN = vi.spyOn(esteiraService, 'pedirN').mockReset();
  const tela = renderizar(<EsteiraPage />, clienteDeTeste());
  await avancar(0);
  return { aoVivo, pedirN, ...tela };
}

const NUMEROS = [1, 2, 3, 4, 5] as const;
const secaoMaquina = () => screen.getByRole('region', { name: 'Máquina' });
const grupo = () => within(secaoMaquina()).getByRole('group', { name: 'Issues ao mesmo tempo' });
const botao = (n: number) => within(grupo()).getByRole('button', { name: String(n) });
const pressionados = () => NUMEROS.map((n) => botao(n).getAttribute('aria-pressed'));
// Desabilitado durante o envio é `aria-disabled`: o atributo `disabled` tira o foco do botão tocado.
const desabilitados = () => NUMEROS.map((n) => botao(n).getAttribute('aria-disabled') === 'true');
const status = () => within(secaoMaquina()).getByRole('status');
const tocar = (n: number) =>
  act(async () => {
    fireEvent.click(botao(n));
    await vi.advanceTimersByTimeAsync(0);
  });

describe('seletor de N', () => {
  it('a fixture esteira-n-resposta aperta só o 4 e deixa os outros quatro com aria-pressed false', async () => {
    await abrir(RESPOSTA_N);
    expect(pressionados()).toEqual(['false', 'false', 'false', 'true', 'false']);
  });

  it('sem n_pedido os cinco botões ficam com aria-pressed false', async () => {
    await abrir(respostaDoPedido(null));
    expect(pressionados()).toEqual(['false', 'false', 'false', 'false', 'false']);
  });

  it('só o botão do n_pedido fica pressionado, para cada n de 1 a 5', async () => {
    for (const n of NUMEROS) {
      const { unmount } = await abrir(respostaDoPedido({ n, em: PEDIDO_4.em }));
      expect(pressionados()).toEqual(NUMEROS.map((outro) => String(outro === n)));
      unmount();
    }
  });

  it('tocar no 4 manda um só PUT com n 4, mostra Salvando 4… e desabilita os cinco botões enquanto espera', async () => {
    const { pedirN } = await abrir(respostaDoPedido(null));
    const put = adiada<{ n_pedido: PedidoDeN }>();
    pedirN.mockReturnValue(put.promessa);
    await tocar(4);
    expect(pedirN).toHaveBeenCalledTimes(1);
    expect(pedirN).toHaveBeenCalledWith(4);
    expect(status()).toHaveTextContent('Salvando 4…');
    expect(desabilitados()).toEqual([true, true, true, true, true]);
  });

  it('com o 200 aperta o 4 e mostra Pedido: 4 (vale na próxima volta) sem esperar a consulta de 15 s', async () => {
    const { aoVivo, pedirN } = await abrir(respostaDoPedido(null));
    pedirN.mockResolvedValue({ n_pedido: PEDIDO_4 });
    await tocar(4);
    expect(pressionados()).toEqual(['false', 'false', 'false', 'true', 'false']);
    expect(within(status()).getByText('Pedido: 4 (vale na próxima volta)')).toBeInTheDocument();
    expect(desabilitados()).toEqual([false, false, false, false, false]);
    expect(status()).not.toHaveTextContent('Salvando');
    expect(aoVivo).toHaveBeenCalledTimes(1);
  });

  it('o 200 do pedido não volta o relógio da faixa: o "atualizado há" segue contando da última consulta', async () => {
    const { aoVivo, pedirN } = await abrir(respostaDoPedido(null));
    await avancar(10_000);
    expect(screen.getByText('Ao vivo · atualizado há 25 s')).toBeInTheDocument();
    pedirN.mockResolvedValue({ n_pedido: PEDIDO_4 });
    await tocar(4);
    expect(pressionados()).toEqual(['false', 'false', 'false', 'true', 'false']);
    expect(screen.getByText('Ao vivo · atualizado há 25 s')).toBeInTheDocument();
    expect(screen.queryByText('Ao vivo · atualizado há 15 s')).toBeNull();
    expect(aoVivo).toHaveBeenCalledTimes(1);
  });

  it('a consulta seguinte com o mesmo n_pedido mantém o 4 pressionado', async () => {
    const { aoVivo, pedirN } = await abrir(respostaDoPedido(null));
    pedirN.mockResolvedValue({ n_pedido: PEDIDO_4 });
    await tocar(4);
    aoVivo.mockResolvedValue(respostaDoPedido(PEDIDO_4));
    await avancar(15_000);
    expect(aoVivo).toHaveBeenCalledTimes(2);
    expect(pressionados()).toEqual(['false', 'false', 'false', 'true', 'false']);
    expect(within(status()).getByText('Pedido: 4 (vale na próxima volta)')).toBeInTheDocument();
  });

  it('uma consulta em voo que volta depois do 200 com o n_pedido antigo não desfaz o pedido', async () => {
    const antigo = respostaDoPedido({ n: 3, em: '2026-12-20T20:50:00Z' });
    const { aoVivo, pedirN } = await abrir(antigo);
    expect(pressionados()).toEqual(['false', 'false', 'true', 'false', 'false']);
    // A consulta de 15 s sai e fica em voo; o operador toca no 4 enquanto ela espera.
    const emVoo = adiada<RespostaDaEsteira>();
    aoVivo.mockReturnValue(emVoo.promessa);
    await avancar(15_000);
    expect(aoVivo).toHaveBeenCalledTimes(2);
    pedirN.mockResolvedValue({ n_pedido: PEDIDO_4 });
    await tocar(4);
    expect(pressionados()).toEqual(['false', 'false', 'false', 'true', 'false']);
    // Só agora a consulta volta, com o pedido de antes.
    await act(async () => {
      emVoo.resolver(antigo);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(pressionados()).toEqual(['false', 'false', 'false', 'true', 'false']);
    expect(within(status()).getByText('Pedido: 4 (vale na próxima volta)')).toBeInTheDocument();
  });

  it('tocar no botão já pressionado não manda nenhum PUT', async () => {
    const { pedirN } = await abrir(RESPOSTA_N);
    await tocar(4);
    expect(pedirN).not.toHaveBeenCalled();
    expect(pressionados()).toEqual(['false', 'false', 'false', 'true', 'false']);
  });

  it('o segundo toque, no 5, enquanto o PUT do 4 espera não manda outro PUT', async () => {
    const { pedirN } = await abrir(respostaDoPedido(null));
    pedirN.mockReturnValue(adiada<{ n_pedido: PedidoDeN }>().promessa);
    await tocar(4);
    await tocar(5);
    // Dois cliques no mesmo instante, sem a tela redesenhar entre eles, também mandam um só.
    await act(async () => {
      fireEvent.click(botao(5));
      fireEvent.click(botao(4));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(pedirN).toHaveBeenCalledTimes(1);
    expect(pedirN).toHaveBeenCalledWith(4);
  });

  it('tocar em cada número de 1 a 5 manda o PUT com esse número', async () => {
    for (const n of NUMEROS) {
      const anterior = (n % 5) + 1;
      const { pedirN, unmount } = await abrir(respostaDoPedido({ n: anterior, em: '2026-12-20T20:50:00Z' }));
      pedirN.mockResolvedValue({ n_pedido: { n, em: PEDIDO_4.em } });
      await tocar(n);
      expect(pedirN).toHaveBeenCalledTimes(1);
      expect(pedirN).toHaveBeenCalledWith(n);
      expect(pressionados()).toEqual(NUMEROS.map((outro) => String(outro === n)));
      unmount();
    }
  });

  it('as linhas do N ficam na região de status da seção Máquina, embaixo do cabeçalho', async () => {
    await abrir(RESPOSTA_N);
    const regiao = status();
    const titulo = within(secaoMaquina()).getByRole('heading', { level: 2, name: 'Máquina' });
    const depois = (antes: Element) => antes.compareDocumentPosition(regiao) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(depois(titulo)).toBeTruthy();
    expect(depois(grupo())).toBeTruthy();
    expect(regiao.contains(grupo())).toBe(false);
    expect(within(regiao).getByText('Issues ao mesmo tempo: 3 (padrão da máquina) · lido às 18:00')).toBeInTheDocument();
  });

  it('com o comando local mais recente o 4 continua pressionado e não existe botão 6', async () => {
    await abrir(respostaDoPedido(PEDIDO_4, { n_max: 6, n_fonte: 'comando', n_lido_em: '2026-12-20T21:10:00Z' }));
    expect(pressionados()).toEqual(['false', 'false', 'false', 'true', 'false']);
    expect(within(grupo()).queryByRole('button', { name: '6' })).toBeNull();
    expect(within(grupo()).getAllByRole('button')).toHaveLength(5);
    expect(within(status()).getByText('Issues ao mesmo tempo: 6 (comando local na máquina) · lido às 18:10')).toBeInTheDocument();
    expect(within(status()).getByText('Pedido do painel: 4. Vale o comando local, que é mais recente.')).toBeInTheDocument();
  });

  it('502 depois do pedido 3: o 3 volta pressionado, os cinco reabilitam e o alerta diz o texto do 502', async () => {
    const { pedirN } = await abrir(respostaDoPedido({ n: 3, em: '2026-12-20T20:50:00Z' }));
    pedirN.mockRejectedValue(new ApiError('bad gateway', 502));
    await tocar(5);
    expect(pressionados()).toEqual(['false', 'false', 'true', 'false', 'false']);
    expect(desabilitados()).toEqual([false, false, false, false, false]);
    expect(screen.getByRole('alert')).toHaveTextContent('Não consegui salvar o pedido de 5. Tente de novo.');
  });

  it('502 sem pedido anterior: nenhum botão fica pressionado', async () => {
    const { pedirN } = await abrir(respostaDoPedido(null));
    pedirN.mockRejectedValue(new ApiError('bad gateway', 502));
    await tocar(2);
    expect(pressionados()).toEqual(['false', 'false', 'false', 'false', 'false']);
    expect(desabilitados()).toEqual([false, false, false, false, false]);
    expect(screen.getByRole('alert')).toHaveTextContent('Não consegui salvar o pedido de 2. Tente de novo.');
  });

  it('a mensagem de erro some no próximo toque', async () => {
    const { pedirN, unmount } = await abrir(respostaDoPedido(null));
    pedirN.mockRejectedValueOnce(new ApiError('bad gateway', 502));
    await tocar(2);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    // O novo PUT fica sem resposta: a mensagem some antes dela.
    pedirN.mockReturnValue(adiada<{ n_pedido: PedidoDeN }>().promessa);
    await tocar(2);
    expect(pedirN).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
    unmount();

    // O toque no botão já pressionado também é o próximo toque: apaga a mensagem e não manda PUT.
    const anterior = { n: 3, em: '2026-12-20T20:50:00Z' };
    const pressionado = await abrir(respostaDoPedido(anterior));
    pressionado.pedirN.mockRejectedValueOnce(new ApiError('bad gateway', 502));
    await tocar(5);
    expect(screen.getByRole('alert')).toHaveTextContent('Não consegui salvar o pedido de 5. Tente de novo.');
    await tocar(3);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(pressionado.pedirN).toHaveBeenCalledTimes(1);
    expect(pressionados()).toEqual(['false', 'false', 'true', 'false', 'false']);
    expect(desabilitados()).toEqual([false, false, false, false, false]);
    pressionado.unmount();

    // O botão do erro ficou pressionado porque a consulta de 15 s trouxe o pedido dele: tocar nele apaga também.
    const daConsulta = await abrir(respostaDoPedido(anterior));
    daConsulta.pedirN.mockRejectedValueOnce(new ApiError('bad gateway', 502));
    await tocar(5);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    daConsulta.aoVivo.mockResolvedValue(respostaDoPedido({ n: 5, em: '2026-12-20T21:03:30Z' }));
    await avancar(15_000);
    expect(pressionados()).toEqual(['false', 'false', 'false', 'false', 'true']);
    await tocar(5);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(daConsulta.pedirN).toHaveBeenCalledTimes(1);
  });

  it('403 do PUT mostra a mensagem do PUT e a esteira continua na tela', async () => {
    const { pedirN } = await abrir(respostaDoPedido(null));
    pedirN.mockRejectedValue(new ApiError('forbidden', 403));
    await tocar(4);
    expect(screen.getByRole('alert')).toHaveTextContent('Só o operador da plataforma muda o número.');
    expect(screen.queryByText('Só o operador da plataforma vê a esteira.')).toBeNull();
    expect(secaoMaquina()).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /^Issues por etapa/ })).toBeInTheDocument();
  });

  it('o grupo é um group chamado Issues ao mesmo tempo e cada botão é um button com o número por nome', async () => {
    await abrir(RESPOSTA_N);
    expect(grupo()).toHaveAttribute('role', 'group');
    const botoes = within(grupo()).getAllByRole('button');
    expect(botoes).toHaveLength(5);
    botoes.forEach((b, i) => {
      expect(b.tagName).toBe('BUTTON');
      expect(b).toHaveAccessibleName(String(i + 1));
    });
  });

  it('depois do 200 o Pedido: 4 (vale na próxima volta) está na região status', async () => {
    const { pedirN } = await abrir(respostaDoPedido(null));
    pedirN.mockResolvedValue({ n_pedido: PEDIDO_4 });
    await tocar(4);
    expect(status()).toHaveTextContent('Pedido: 4 (vale na próxima volta)');
  });

  it('o número do botão pressionado também está escrito na região de status', async () => {
    await abrir(RESPOSTA_N);
    expect(pressionados().indexOf('true')).toBe(3);
    expect(status()).toHaveTextContent('Pedido: 4');
  });

  it('ao_vivo e atrasado mostram o seletor', async () => {
    for (const sinal of ['ao_vivo', 'atrasado'] as const) {
      const { unmount } = await abrir(respostaDoPedido(PEDIDO_4, {}, { sinal }));
      expect(within(grupo()).getAllByRole('button')).toHaveLength(5);
      expect(desabilitados()).toEqual([false, false, false, false, false]);
      unmount();
    }
  });

  it('sem_sinal mostra o seletor apagado, com os cinco botões habilitados, e o toque manda o PUT', async () => {
    const { pedirN } = await abrir(respostaDoPedido(null, {}, { sinal: 'sem_sinal', idade_s: 9000 }));
    expect(secaoMaquina()).toHaveAttribute('data-apagado', 'true');
    expect(desabilitados()).toEqual([false, false, false, false, false]);
    pedirN.mockResolvedValue({ n_pedido: PEDIDO_4 });
    await tocar(4);
    expect(pedirN).toHaveBeenCalledTimes(1);
    expect(pedirN).toHaveBeenCalledWith(4);
  });

  it('nunca e ilegivel não mostram o seletor', async () => {
    const semFoto = { gerado_em: null, idade_s: null, esteira: null } as const;
    for (const sinal of ['nunca', 'ilegivel'] as const) {
      const { unmount } = await abrir({ ...RESPOSTA_N, ...semFoto, sinal, motivo: sinal === 'ilegivel' ? 'versao 2' : null });
      expect(screen.queryByRole('group', { name: 'Issues ao mesmo tempo' })).toBeNull();
      expect(screen.queryByRole('region', { name: 'Máquina' })).toBeNull();
      unmount();
    }
  });

  it('403 da consulta não mostra o seletor', async () => {
    vi.spyOn(esteiraService, 'aoVivo').mockRejectedValue(new ApiError('forbidden', 403));
    renderizar(<EsteiraPage />, clienteDeTeste());
    await avancar(0);
    expect(screen.getByText('Só o operador da plataforma vê a esteira.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Issues ao mesmo tempo' })).toBeNull();
  });

  it('a fixture de hoje, sem as chaves novas, não aperta nenhum botão e mostra Issues ao mesmo tempo: 2', async () => {
    await abrir(RESPOSTA);
    expect(pressionados()).toEqual(['false', 'false', 'false', 'false', 'false']);
    expect(within(status()).getByText('Issues ao mesmo tempo: 2')).toBeInTheDocument();
    expect(status()).not.toHaveTextContent('(');
    expect(screen.getByRole('heading', { level: 1, name: 'Esteira' })).toBeInTheDocument();
  });
});
