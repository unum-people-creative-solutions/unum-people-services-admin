import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { DadosDaVisita } from './DadosDaVisita';
import { VisitasDoPeriodo } from './VisitasDoPeriodo';
import { jornadaService } from '@/services/jornadaService';
import type { VisitaJornada } from '@/types/jornada';

// ramo-e-resumo-na-visita S1: o ramo na linha e os quatro dados no detalhe (C8 a C13).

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
  paginas: 1,
  etapas: [1, 2],
  usos: [],
  teste: false,
};
const NOMES_DE_RAMO = [
  'Alimentação', 'Beleza', 'Saúde', 'Fitness', 'Serviços para casa', 'Automotivo', 'Jurídico e contábil',
  'Educação', 'Loja e moda', 'Eventos', 'Pet', 'Imóveis', 'Tecnologia', 'Outros', 'Sem negócio',
];
const RESUMO = 'Clínica de psicologia em Curitiba';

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
}

function linha() {
  return screen.getAllByRole('row')[1];
}

function abrir() {
  fireEvent.click(screen.getByRole('button', { name: /^Abrir a visita/ }));
}

function itens() {
  const lista = screen.getByRole('list', { name: 'Dados da visita' });
  return within(lista).getAllByRole('listitem').map((li) => li.textContent);
}

describe('VisitasDoPeriodo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(jornadaService.visitante).mockResolvedValue({
      visitante: base.visitante, visitas: [], eventos: [], contratacoes: [],
    });
  });

  test('a linha da visita mostra o ramo com o nome em português', () => {
    renderizar([{ ...base, ramo: 'saude' }]);
    expect(within(linha()).getByText('Saúde')).toBeInTheDocument();
  });

  test('ramo fora da lista aparece como veio, sem erro', () => {
    renderizar([{ ...base, ramo: 'veterinaria' }]);
    expect(within(linha()).getByText('veterinaria')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  test('visita sem ramo não mostra nome de ramo na linha', () => {
    for (const ramo of [undefined, '']) {
      renderizar([{ ...base, ramo }]);
      const texto = linha().textContent ?? '';
      for (const nome of NOMES_DE_RAMO) expect(texto).not.toContain(nome);
      expect(texto).not.toContain('undefined');
      cleanup();
    }
  });

  test('ao abrir a visita mostra Ramo, Resumo do pedido, Modelo e Tema', () => {
    renderizar([{ ...base, ramo: 'saude', resumo: RESUMO, montagem_modelo: 'clinica-calma', montagem_tema: 'verde-sereno' }]);
    abrir();
    expect(itens()).toEqual([
      'Ramo: Saúde',
      `Resumo do pedido: ${RESUMO}`,
      'Modelo: clinica-calma',
      'Tema: verde-sereno',
    ]);
  });

  test('ao abrir a visita sem os quatro campos não mostra as linhas', () => {
    renderizar([base]);
    abrir();
    const texto = document.body.textContent ?? '';
    for (const rotulo of ['Ramo:', 'Resumo do pedido', 'Modelo:', 'Tema:']) expect(texto).not.toContain(rotulo);
    expect(screen.queryByRole('list', { name: 'Dados da visita' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('DadosDaVisita', () => {
  test('o resumo do pedido é texto, nunca HTML', () => {
    const resumo = '<b>oi</b><img src=x onerror=alert(1)>';
    render(<DadosDaVisita visita={{ ...base, resumo }} />);
    expect(itens()).toEqual([`Resumo do pedido: ${resumo}`]);
    const lista = screen.getByRole('list', { name: 'Dados da visita' });
    expect(lista.querySelector('b')).toBeNull();
    expect(lista.querySelector('img')).toBeNull();
  });
});
