import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useRouter } from 'next/navigation';
import JornadaPage from './page';
import { jornadaService } from '@/services/jornadaService';
import type { FunilJornada } from '@/types/jornada';

// crm-demonstracao-painel S2: o cartão "Demonstração do CRM", com os mesmos filtros e o mesmo período.

vi.mock('@/services/jornadaService', () => ({
  jornadaService: { funil: vi.fn(), visitas: vi.fn(), visitante: vi.fn() },
}));
vi.mock('@/services/toolsUsoService', () => ({ toolsUsoService: { resumo: vi.fn(() => new Promise(() => {})) } }));
vi.mock('@/services/jornadaModelosService', () => ({ jornadaModelosService: { resumo: vi.fn(() => new Promise(() => {})) } }));
vi.mock('@/services/jornadaOpinioesService', () => ({ jornadaOpinioesService: { resumo: vi.fn(() => new Promise(() => {})) } }));
vi.mock('next/navigation', () => ({ useRouter: vi.fn(), usePathname: vi.fn(() => '/dashboard/jornada') }));

function funilCom(uso: FunilJornada['uso']): FunilJornada {
  return { etapas: [], uso, pagou: [], leitura: [] };
}

const funilDoC14 = funilCom([
  { evento: 'crm_demo_aberta', aparelho: 'celular', origem: 'direto', visitas: 2 },
  { evento: 'crm_demo_planos', aparelho: 'celular', origem: 'direto', visitas: 1 },
]);

function renderizar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <JornadaPage />
    </QueryClientProvider>,
  );
}

// A origem da página começa em "Anúncio do Google"; os dados daqui são de origem direta.
function todasAsOrigens() {
  fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'todas' } });
}

describe('Jornada: Demonstração do CRM', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRouter).mockReturnValue({ push: vi.fn() } as unknown as ReturnType<typeof useRouter>);
    vi.mocked(jornadaService.funil).mockResolvedValue(funilDoC14);
    vi.mocked(jornadaService.visitas).mockResolvedValue([]);
  });

  test('C14 o cartão mostra 2 abriram a demonstração e 1 foi aos planos', async () => {
    renderizar();
    todasAsOrigens();
    const cartao = await screen.findByRole('region', { name: 'Demonstração do CRM' });
    expect(await within(cartao).findByText('Abriram a demonstração: 2')).toBeInTheDocument();
    expect(within(cartao).getByText('Foram aos planos: 1')).toBeInTheDocument();
  });

  test('C15 o cartão acompanha o filtro de aparelho', async () => {
    vi.mocked(jornadaService.funil).mockResolvedValue(
      funilCom([
        { evento: 'crm_demo_aberta', aparelho: 'celular', origem: 'direto', visitas: 1 },
        { evento: 'crm_demo_aberta', aparelho: 'computador', origem: 'direto', visitas: 1 },
        { evento: 'crm_demo_planos', aparelho: 'celular', origem: 'direto', visitas: 1 },
      ]),
    );
    renderizar();
    todasAsOrigens();
    const cartao = await screen.findByRole('region', { name: 'Demonstração do CRM' });
    expect(await within(cartao).findByText('Abriram a demonstração: 2')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('combobox', { name: 'Aparelho' }), { target: { value: 'computador' } });
    expect(await within(cartao).findByText('Abriram a demonstração: 1')).toBeInTheDocument();
    expect(within(cartao).getByText('Foram aos planos: 0')).toBeInTheDocument();
  });

  test('C16 sem nenhum uso da demo o cartão mostra 0 e 0', async () => {
    vi.mocked(jornadaService.funil).mockResolvedValue(
      funilCom([{ evento: 'lp_menu_tema', aparelho: 'celular', origem: 'direto', visitas: 3 }]),
    );
    renderizar();
    todasAsOrigens();
    const cartao = await screen.findByRole('region', { name: 'Demonstração do CRM' });
    expect(await within(cartao).findByText('Abriram a demonstração: 0')).toBeInTheDocument();
    expect(within(cartao).getByText('Foram aos planos: 0')).toBeInTheDocument();
  });

  test('C16 com uso[] vazio o cartão mostra 0 e 0', async () => {
    vi.mocked(jornadaService.funil).mockResolvedValue(funilCom([]));
    renderizar();
    const cartao = await screen.findByRole('region', { name: 'Demonstração do CRM' });
    expect(await within(cartao).findByText('Abriram a demonstração: 0')).toBeInTheDocument();
    expect(within(cartao).getByText('Foram aos planos: 0')).toBeInTheDocument();
  });

  test('C17 com o funil em erro o cartão mostra o alerta e Tentar de novo traz as contagens', async () => {
    vi.mocked(jornadaService.funil).mockRejectedValueOnce(new Error('falhou'));
    renderizar();
    todasAsOrigens();
    const cartao = await screen.findByRole('region', { name: 'Demonstração do CRM' });
    const botao = await within(cartao).findByRole('button', { name: 'Tentar de novo' });
    expect(within(cartao).getByRole('alert')).toHaveTextContent('Não foi possível carregar.');
    expect(within(cartao).queryByText(/Abriram a demonstração/)).not.toBeInTheDocument();
    const chamadas = vi.mocked(jornadaService.funil).mock.calls.length;

    fireEvent.click(botao);

    await waitFor(() => expect(vi.mocked(jornadaService.funil).mock.calls.length).toBeGreaterThan(chamadas));
    expect(await within(cartao).findByText('Abriram a demonstração: 2')).toBeInTheDocument();
    expect(within(cartao).getByText('Foram aos planos: 1')).toBeInTheDocument();
    expect(within(cartao).queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
  });

  test('C18 enquanto o funil não responde o cartão fica ocupado', async () => {
    vi.mocked(jornadaService.funil).mockReturnValue(new Promise<FunilJornada>(() => {}));
    renderizar();
    const cartao = await screen.findByRole('region', { name: 'Demonstração do CRM' });
    expect(cartao).toHaveAttribute('aria-busy', 'true');
    expect(within(cartao).queryByText(/Abriram a demonstração/)).not.toBeInTheDocument();
    expect(within(cartao).queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
  });
});
