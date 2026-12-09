import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PaginaDeEntrada } from '@/types/jornada';
import { PaginasDeEntrada } from './PaginasDeEntrada';

type Leitura = Record<PaginaDeEntrada, Record<string, number>>;

function renderizar(leitura: Leitura) {
  render(<PaginasDeEntrada titulo="Páginas de entrada" leitura={leitura} carregando={false} erro={false} onTentar={() => {}} />);
  return screen.getByRole('region', { name: 'Páginas de entrada' });
}

function textos(secao: HTMLElement): string[] {
  return within(secao).getAllByRole('listitem').map((li) => li.textContent ?? '');
}

describe('PaginasDeEntrada: demonstração do CRM', () => {
  it('C8 Experimentar o CRM aparece nos cliques da home e do CRM', () => {
    const secao = renderizar({
      inicio: { visita: 5, clique_crm_demo: 3 },
      saude: {},
      crm: { visita: 5, clique_crm_demo: 3 },
      blog: {},
    });
    // Aba inicial: empate em visitas, a primeira (Início).
    expect(textos(secao).filter((t) => t.includes('Experimentar o CRM'))).toEqual([expect.stringMatching(/Experimentar o CRM.*3/)]);
    fireEvent.click(within(secao).getByRole('button', { name: 'CRM · 5' }));
    expect(textos(secao).filter((t) => t.includes('Experimentar o CRM'))).toEqual([expect.stringMatching(/Experimentar o CRM.*3/)]);
  });

  it('C8 a linha não aparece na aba Início quando clique_crm_demo é 0', () => {
    const secao = renderizar({ inicio: { visita: 5, clique_crm_demo: 0 }, saude: {}, crm: {}, blog: {} });
    expect(within(secao).queryByText(/Experimentar o CRM/)).toBeNull();
  });
});
