import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useParams } from 'next/navigation';
import VisitantePage from './page';
import { jornadaService } from '@/services/jornadaService';
import type { VisitaJornada, VisitanteJornada } from '@/types/jornada';

// ramo-e-resumo-na-visita S1: a página do visitante mostra a montagem e o selo (C14 a C17).

vi.mock('@/services/jornadaService', () => ({
  jornadaService: { funil: vi.fn(), visitas: vi.fn(), visitante: vi.fn() },
}));
vi.mock('next/navigation', () => ({ useParams: vi.fn(), useRouter: vi.fn(() => ({ push: vi.fn() })) }));

const ID = '5b1f8a3c-2d4e-4f6a-8b9c-0d1e2f2da0b6';
const RESUMO = 'Clínica de psicologia em Curitiba';

const visita = (id: string, inicio: number, extra: Partial<VisitaJornada> = {}): VisitaJornada => ({
  visitante: ID, visita: id, inicio, fim: inicio + 60000, aparelho: 'celular', origem: 'direto',
  paginas: 1, etapas: [1], usos: [], teste: false, ...extra,
});

function resposta(visitas: VisitaJornada[]): VisitanteJornada {
  return { visitante: ID, visitas, eventos: [], contratacoes: [] };
}

async function renderizar(visitas: VisitaJornada[]) {
  vi.mocked(jornadaService.visitante).mockResolvedValue(resposta(visitas));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <VisitantePage />
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { level: 1 });
}

describe('VisitantePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useParams).mockReturnValue({ visitante: ID });
  });

  test('a visita mostra Ramo, Resumo do pedido, Modelo e Tema', async () => {
    await renderizar([
      visita('v1', 1793909520000, { ramo: 'saude', resumo: RESUMO, montagem_modelo: 'clinica-calma', montagem_tema: 'verde-sereno' }),
    ]);
    const lista = screen.getByRole('list', { name: 'Dados da visita' });
    expect(within(lista).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Ramo: Saúde',
      `Resumo do pedido: ${RESUMO}`,
      'Modelo: clinica-calma',
      'Tema: verde-sereno',
    ]);
  });

  test('a visita sem os quatro campos não mostra as linhas', async () => {
    await renderizar([visita('v1', 1793909520000)]);
    const texto = document.body.textContent ?? '';
    for (const rotulo of ['Ramo:', 'Resumo do pedido', 'Modelo:', 'Tema:']) expect(texto).not.toContain(rotulo);
    expect(screen.queryByRole('list', { name: 'Dados da visita' })).toBeNull();
    expect(screen.queryByText('Não foi possível carregar', { exact: false })).toBeNull();
  });

  test('a visita sem sinal humano mostra o selo', async () => {
    await renderizar([visita('v1', 1793909520000, { sem_sinal_humano: true })]);
    expect(screen.getByText('Sem sinal humano')).toBeInTheDocument();
  });

  test('o selo aparece só na visita sem sinal humano', async () => {
    await renderizar([
      visita('marcada', 1793915468000, { sem_sinal_humano: true }),
      visita('comum', 1793909520000),
    ]);
    expect(screen.getAllByText('Sem sinal humano')).toHaveLength(1);
    const secaoMarcada = document.getElementById('visita-marcada') as HTMLElement;
    const secaoComum = document.getElementById('visita-comum') as HTMLElement;
    expect(within(secaoMarcada).getByText('Sem sinal humano')).toBeInTheDocument();
    expect(within(secaoComum).queryByText('Sem sinal humano')).toBeNull();
  });
});
