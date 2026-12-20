import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EsteiraPage from './page';
import { esteiraService } from '@/services/esteiraService';
import { ApiError } from '@/lib/apiError';
import { RESPOSTA, RESPOSTA_EM_ETAPAS, clienteDeTeste, renderizar, respostaCom, respostaEmEtapasCom } from '@/test/esteiraAoVivo';

vi.mock('@/lib/cognito', () => ({ userPool: {} }));

// Relógio falso inteiro: a consulta de 15 s, o relógio de 1 s e as falhas andam só quando o teste manda.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-17T22:00:50Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
});

const avancar = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

function aba(estado: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => estado });
  return act(async () => {
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function abrir(aoVivo: () => Promise<typeof RESPOSTA> = () => Promise.resolve(RESPOSTA)) {
  const consulta = vi.spyOn(esteiraService, 'aoVivo').mockImplementation(aoVivo);
  const tela = renderizar(<EsteiraPage />, clienteDeTeste());
  await avancar(0);
  return { consulta, ...tela };
}

describe('Esteira ao vivo: consulta', () => {
  it('consulta ao abrir e a cada 15 s', async () => {
    const { consulta } = await abrir();
    expect(consulta).toHaveBeenCalledTimes(1);
    await avancar(14_999);
    expect(consulta).toHaveBeenCalledTimes(1);
    await avancar(1);
    expect(consulta).toHaveBeenCalledTimes(2);
    await avancar(30_000);
    expect(consulta).toHaveBeenCalledTimes(4);
  });

  it('aba escondida não consulta e ao voltar consulta uma vez', async () => {
    const { consulta } = await abrir();
    expect(consulta).toHaveBeenCalledTimes(1);
    await aba('hidden');
    await avancar(60_000);
    expect(consulta).toHaveBeenCalledTimes(1);
    await aba('visible');
    expect(consulta).toHaveBeenCalledTimes(2);
  });

  it('os tempos andam a cada 1 s sem nova consulta', async () => {
    const { consulta } = await abrir();
    expect(screen.getByText('Ao vivo · atualizado há 15 s')).toBeInTheDocument();
    await avancar(3_000);
    expect(screen.getByText('Ao vivo · atualizado há 18 s')).toBeInTheDocument();
    await avancar(1_000);
    expect(screen.getByText('Ao vivo · atualizado há 19 s')).toBeInTheDocument();
    expect(screen.getByText('editando src/app/painel/page.tsx · há 27 s')).toBeInTheDocument();
    expect(consulta).toHaveBeenCalledTimes(1);
  });

  it('uma resposta nova recomeça a conta', async () => {
    const { consulta } = await abrir();
    await avancar(14_000);
    expect(screen.getByText('Ao vivo · atualizado há 29 s')).toBeInTheDocument();
    await avancar(1_000);
    expect(consulta).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Ao vivo · atualizado há 15 s')).toBeInTheDocument();
    expect(screen.queryByText('Ao vivo · atualizado há 30 s')).toBeNull();
  });

  it('ao sair da página a consulta e o relógio de 1 s param', async () => {
    const { consulta, unmount } = await abrir();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    await avancar(60_000);
    expect(consulta).toHaveBeenCalledTimes(1);
  });

  it('esqueleto enquanto a primeira resposta não chega', async () => {
    await abrir(() => new Promise(() => {}));
    const carregando = screen.getByRole('status', { name: 'Carregando a esteira' });
    expect(carregando.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('502 na primeira consulta mostra a mensagem e Tentar de novo consulta na hora', async () => {
    const { consulta } = await abrir(() => Promise.reject(new ApiError('leitura_falhou', 502)));
    expect(screen.getByRole('alert')).toHaveTextContent('Não consegui ler a esteira.');
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(consulta).toHaveBeenCalledTimes(1);
    consulta.mockImplementation(() => Promise.resolve(RESPOSTA));
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await avancar(0);
    expect(consulta).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { level: 2, name: 'Máquina' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('502 depois de uma resposta boa mantém as seções e diz a hora da falha', async () => {
    const { consulta } = await abrir();
    consulta.mockImplementation(() => Promise.reject(new ApiError('leitura_falhou', 502)));
    await avancar(15_000);
    expect(consulta).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Falha ao atualizar às 19:01:05; tento de novo em 15 s.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (3)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    await avancar(15_000);
    expect(consulta).toHaveBeenCalledTimes(3);
    expect(screen.getByText('Falha ao atualizar às 19:01:20; tento de novo em 15 s.')).toBeInTheDocument();
  });

  it('a linha de falha some quando a consulta seguinte dá certo', async () => {
    const { consulta } = await abrir();
    consulta.mockImplementationOnce(() => Promise.reject(new ApiError('leitura_falhou', 502)));
    await avancar(15_000);
    expect(screen.getByText(/^Falha ao atualizar às/)).toBeInTheDocument();
    await avancar(15_000);
    expect(consulta).toHaveBeenCalledTimes(3);
    expect(screen.queryByText(/^Falha ao atualizar às/)).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (3)' })).toBeInTheDocument();
  });

  it('403 diz que só o operador vê, sem botão e sem consultar de novo', async () => {
    const { consulta } = await abrir(() => Promise.reject(new ApiError('forbidden', 403)));
    expect(screen.getByText('Só o operador da plataforma vê a esteira.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    await avancar(60_000);
    await aba('hidden');
    await aba('visible');
    await avancar(60_000);
    expect(consulta).toHaveBeenCalledTimes(1);
  });

  it('resposta nova com outra foto troca as linhas do trilho', async () => {
    const { consulta } = await abrir();
    const trilho = () => within(screen.getByRole('region', { name: /^Issues por etapa/ }));
    expect(trilho().getByRole('link', { name: '#427' })).toBeInTheDocument();
    consulta.mockImplementation(() => Promise.resolve(respostaCom({ execucoes: [] })));
    await avancar(15_000);
    expect(trilho().queryByRole('link', { name: '#427' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Issues por etapa (2)' })).toBeInTheDocument();
  });

  it('o tempo do detalhe do trilho anda 1 s sem nova consulta', async () => {
    // A aba escondida para a consulta de 15 s; o relógio de 1 s segue: só ele mexe no tempo.
    const { consulta } = await abrir(() => Promise.resolve(RESPOSTA_EM_ETAPAS));
    expect(screen.getByText('construção S2 · 14 min')).toBeInTheDocument();
    await aba('hidden');
    await avancar(29_000);
    expect(screen.getByText('construção S2 · 14 min')).toBeInTheDocument();
    await avancar(1_000);
    expect(screen.getByText('construção S2 · 15 min')).toBeInTheDocument();
    await avancar(30_000);
    expect(screen.getByText('construção S2 · 15 min')).toBeInTheDocument();
    expect(consulta).toHaveBeenCalledTimes(1);
  });

  it('a escolha de ver todas as publicadas sobrevive à consulta de 15 s', async () => {
    const muitas = respostaEmEtapasCom({
      execucoes: [],
      esperando_o_dono: [],
      aguardando_publicacao: [],
      publicadas: Array.from({ length: 140 }, (_, i) => ({
        issue: 2000 + i,
        titulo: `Publicada ${i}`,
        repo_alvo: 'tools',
        desde: '2026-12-20T12:00:00Z',
      })),
    });
    const { consulta } = await abrir(() => Promise.resolve(muitas));
    const linhas = () => within(screen.getByRole('region', { name: /^Issues por etapa/ })).getAllByRole('listitem');
    expect(linhas()).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar as 140 publicadas' }));
    expect(linhas()).toHaveLength(140);
    await avancar(15_000);
    expect(consulta).toHaveBeenCalledTimes(2);
    expect(linhas()).toHaveLength(140);
    expect(screen.getByRole('button', { name: 'Mostrar só as 10 mais recentes' })).toBeInTheDocument();
  });
});
