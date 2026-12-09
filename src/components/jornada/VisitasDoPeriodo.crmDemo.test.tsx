import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, test, vi } from 'vitest';
import { VisitasDoPeriodo } from './VisitasDoPeriodo';
import type { VisitaJornada } from '@/types/jornada';

vi.mock('@/services/jornadaService', () => ({
  jornadaService: { funil: vi.fn(), visitas: vi.fn(), visitante: vi.fn() },
}));

const base: VisitaJornada = {
  visitante: '6f1c2a9e-3b7d-4c51-9a2e-8d4f0b6c1e27',
  visita: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  inicio: 1794745800000,
  fim: 1794745860000,
  aparelho: 'celular',
  origem: 'google_ads',
  paginas: 2,
  etapas: [],
  usos: [],
  teste: false,
};

function renderizar(lista: VisitaJornada[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <VisitasDoPeriodo
        titulo="Visitas"
        textoVazio="Nada"
        comData={false}
        visitas={lista}
        carregando={false}
        erro={false}
        onTentar={() => {}}
        mostrarTeste={false}
        onMostrarTeste={() => {}}
      />
    </QueryClientProvider>,
  );
  return screen.getAllByRole('row').slice(1);
}

describe('VisitasDoPeriodo: demonstração do CRM', () => {
  test('C11 visita só com uso da demo não ganha o selo Usou o editor', () => {
    const linhas = renderizar([{ ...base, usos: ['crm_demo_lead_criado'] }]);
    expect(within(linhas[0]).queryByText('Usou o editor')).toBeNull();
  });

  test('C12 visita com uso da demo e do editor continua com o selo', () => {
    const linhas = renderizar([{ ...base, usos: ['crm_demo_lead_criado', 'lp_menu_tema'] }]);
    expect(within(linhas[0]).getByText('Usou o editor')).toBeInTheDocument();
  });
});
