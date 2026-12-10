import { describe, expect, it } from 'vitest';
import type { EventoJornada, FunilJornada } from '@/types/jornada';
import { BOTOES_DA_PAGINA, ROTULOS_CLIQUE, calcularDemoCrm, rotuloDaRota, rotuloDoEvento, usouOEditor } from './jornada';

// crm-demonstracao-painel S1 (rótulos e selo).
const EVENTOS_DA_DEMO: ReadonlyArray<[string, string]> = [
  ['crm_demo_aberta', 'Abriu a demonstração'],
  ['crm_demo_lead_criado', 'Criou um lead'],
  ['crm_demo_card_movido', 'Moveu um card'],
  ['crm_demo_ficha_aberta', 'Abriu a ficha de um lead'],
  ['crm_demo_venda_registrada', 'Registrou uma venda'],
  ['crm_demo_historico_registrado', 'Registrou no histórico'],
  ['crm_demo_atividade_criada', 'Criou uma atividade'],
  ['crm_demo_agendado', 'Agendou um lead'],
  ['crm_demo_funil_salvo', 'Salvou o funil'],
  ['crm_demo_integracao_aberta', 'Abriu uma integração desligada'],
  ['crm_demo_recomecada', 'Recomeçou a demonstração'],
  ['crm_demo_planos', 'Foi aos planos pela demonstração'],
];

function ev(nome: string): EventoJornada {
  return { em: 0, nome, caminho: '/demo', visita: 'v' };
}

describe('crm-demonstração: rótulos e selo', () => {
  it('C1 a rota /demo tem o rótulo Demonstração do CRM', () => {
    expect(rotuloDaRota('/demo')).toBe('Demonstração do CRM');
    expect(rotuloDaRota('/crm')).toBe('CRM');
  });

  it('C3 os 12 eventos da demo têm o rótulo da tabela', () => {
    expect(EVENTOS_DA_DEMO).toHaveLength(12);
    for (const [nome, rotulo] of EVENTOS_DA_DEMO) {
      expect(rotuloDoEvento(ev(nome)), nome).toBe(rotulo);
    }
  });

  it('C5 lp_clique_crm_demo tem o rótulo Clicou: Experimentar o CRM', () => {
    expect(rotuloDoEvento(ev('lp_clique_crm_demo'))).toBe('Clicou: Experimentar o CRM');
    expect(ROTULOS_CLIQUE.crm_demo).toBe('Experimentar o CRM');
  });

  it('C7 Experimentar o CRM é botão da home e do CRM e de nenhuma outra página', () => {
    expect(BOTOES_DA_PAGINA.inicio).toContain('crm_demo');
    expect(BOTOES_DA_PAGINA.crm).toContain('crm_demo');
    expect(BOTOES_DA_PAGINA.saude).not.toContain('crm_demo');
    expect(BOTOES_DA_PAGINA.blog).not.toContain('crm_demo');
  });

  it('C9 usouOEditor ignora cada uso crm_demo_ e qualquer outro com o prefixo', () => {
    for (const [nome] of EVENTOS_DA_DEMO) {
      expect(usouOEditor([nome]), nome).toBe(false);
    }
    expect(usouOEditor(['crm_demo_outro_que_ainda_nao_existe'])).toBe(false);
  });

  it('C10 usouOEditor continua acendendo com um uso do editor ao lado da demo', () => {
    expect(usouOEditor(['crm_demo_lead_criado', 'lp_menu_tema'])).toBe(true);
    expect(usouOEditor(['lp_menu_tema'])).toBe(true);
  });

  it('C13 as contagens da demo somam as linhas e respeitam o filtro', () => {
    const funil: FunilJornada = {
      etapas: [],
      uso: [
        { evento: 'crm_demo_aberta', aparelho: 'celular', origem: 'direto', visitas: 1 },
        { evento: 'crm_demo_aberta', aparelho: 'computador', origem: 'direto', visitas: 1 },
        { evento: 'crm_demo_planos', aparelho: 'celular', origem: 'direto', visitas: 1 },
      ],
      pagou: [],
      leitura: [],
    };
    expect(calcularDemoCrm(funil, { origem: 'todas', aparelho: 'todos' })).toEqual({ abriram: 2, foramAosPlanos: 1 });
    expect(calcularDemoCrm(funil, { origem: 'todas', aparelho: 'celular' }).abriram).toBe(1);
    expect(calcularDemoCrm(funil, { origem: 'todas', aparelho: 'computador' }).foramAosPlanos).toBe(0);
  });
});
