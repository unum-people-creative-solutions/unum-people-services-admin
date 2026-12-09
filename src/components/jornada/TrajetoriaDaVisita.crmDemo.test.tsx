import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { EventoJornada } from '@/types/jornada';
import { trajetoriaDaVisita } from '@/lib/trajetoria';
import { TrajetoriaDaVisita } from './TrajetoriaDaVisita';
import { rotuloDoNo } from '@/test/trajetoria';

// crm-demonstracao-painel S1: a demo na trajetória, modo completo.
const T0 = Date.parse('2026-12-08T14:31:00-03:00');
const V = 'visita-1';

function ev(seg: number, nome: string, caminho: string): EventoJornada {
  return { em: T0 + seg * 1000, nome, caminho, visita: V };
}

function renderizar(eventos: EventoJornada[]) {
  const t = trajetoriaDaVisita(eventos, V)!;
  render(<TrajetoriaDaVisita trajetoria={t} modo="completo" visitante="visitante-9" ancora={V} pagou={false} />);
}

const ROTULOS_DOS_12 = [
  'Abriu a demonstração', 'Criou um lead', 'Moveu um card', 'Abriu a ficha de um lead', 'Registrou uma venda',
  'Registrou no histórico', 'Criou uma atividade', 'Agendou um lead', 'Salvou o funil',
  'Abriu uma integração desligada', 'Recomeçou a demonstração', 'Foi aos planos pela demonstração',
];

const NOMES_DOS_12 = [
  'crm_demo_aberta', 'crm_demo_lead_criado', 'crm_demo_card_movido', 'crm_demo_ficha_aberta',
  'crm_demo_venda_registrada', 'crm_demo_historico_registrado', 'crm_demo_atividade_criada', 'crm_demo_agendado',
  'crm_demo_funil_salvo', 'crm_demo_integracao_aberta', 'crm_demo_recomecada', 'crm_demo_planos',
];

describe('TrajetoriaDaVisita: demonstração do CRM', () => {
  it('C2 o nó da rota /demo se chama Demonstração do CRM', () => {
    renderizar([ev(0, 'lp_page_view', '/'), ev(10, 'lp_page_view', '/demo'), ev(11, 'crm_demo_aberta', '/demo')]);
    const lista = screen.getByRole('list', { name: 'Trajetória da visita' });
    const nos = within(lista).getAllByRole('listitem').filter((li) => li.parentElement === lista);
    const rotulos = nos.map((li) => rotuloDoNo(li));
    expect(rotulos).toContain('Demonstração do CRM');
    expect(screen.queryByText('/demo')).not.toBeInTheDocument();
  });

  it('C4 os 12 eventos da demo aparecem em português e nenhum nome técnico', () => {
    renderizar([
      ev(0, 'lp_page_view', '/demo'),
      ...NOMES_DOS_12.map((nome, i) => ev(1 + i, nome, '/demo')),
    ]);
    for (const rotulo of ROTULOS_DOS_12) {
      expect(screen.getAllByText(rotulo), rotulo).toHaveLength(1);
    }
    expect(screen.queryByText(/crm_demo_/)).not.toBeInTheDocument();
  });

  it('C6 o clique da vitrine aparece como Clicou: Experimentar o CRM', () => {
    renderizar([ev(0, 'lp_page_view', '/'), ev(4, 'lp_clique_crm_demo', '/')]);
    expect(screen.getByText('Clicou: Experimentar o CRM')).toBeInTheDocument();
    expect(screen.queryByText('lp_clique_crm_demo')).not.toBeInTheDocument();
  });
});
