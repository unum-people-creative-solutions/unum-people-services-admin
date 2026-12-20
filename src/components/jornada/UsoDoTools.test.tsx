import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResumoToolsUso } from '@/types/toolsUso';
import { UsoDoTools } from './UsoDoTools';
// Resposta real de GET /admin/dashboard/tools-uso (api), copiada sem edição (L-071).
import fixtureToolsUso from '@/services/__fixtures__/tools-uso-resposta.json';

// medicao-de-uso RF-MU-08, RF-MU-09 e CA-MU-04.

afterEach(cleanup);

const resumo = fixtureToolsUso as ResumoToolsUso;

function renderizar(
  extra: {
    dados?: ResumoToolsUso | undefined;
    carregando?: boolean;
    erro?: boolean;
    onTentar?: () => void;
    chegaramPeloTools?: number | undefined;
  } = {},
) {
  render(
    <UsoDoTools
      dados={'dados' in extra ? extra.dados : resumo}
      carregando={extra.carregando ?? false}
      erro={extra.erro ?? false}
      onTentar={extra.onTentar ?? (() => {})}
      chegaramPeloTools={extra.chegaramPeloTools}
    />,
  );
  return screen.getByRole('region', { name: 'Uso do Tools' });
}

// Texto das células de uma linha, na ordem das colunas.
function celulas(linha: HTMLElement) {
  return within(linha).getAllByRole('cell').map((c) => c.textContent);
}

describe('UsoDoTools', () => {
  it('mostra as onze ferramentas, o gerador de orçamento e o de recibo depois do gerador de assinatura de e-mail', () => {
    const secao = renderizar();
    const tabela = within(secao).getByRole('table');
    expect(within(tabela).getAllByRole('columnheader').map((c) => c.textContent)).toEqual([
      'Ferramenta', 'Visitas', 'Começaram', 'Viram o resultado', 'Clicaram no convite', 'Abriram o guia', 'Baixaram a planilha', 'Copiaram ou baixaram',
    ]);
    const linhas = within(tabela).getAllByRole('row').slice(1);
    expect(linhas.map((l) => within(l).getByRole('rowheader').textContent)).toEqual([
      'Home', 'Quanto cobrar pelo serviço', 'Vale a pena anunciar?', 'Quais serviços compensam', 'Gerador de QR code', 'Gerador de link do WhatsApp',
      'Link na bio', 'Cartão de visita digital', 'Gerador de assinatura de e-mail', 'Gerador de orçamento', 'Gerador de recibo',
    ]);
  });

  it('cada linha traz os números da resposta real', () => {
    // A resposta real traz as duas páginas novas zeradas; as visitas delas vêm de um resumo local.
    const comVisitas: ResumoToolsUso = {
      ...resumo,
      ferramentas: resumo.ferramentas.map((f) =>
        f.ferramenta === 'link-na-bio' ? { ...f, visita: 3 } : f.ferramenta === 'cartao-de-visita' ? { ...f, visita: 2 } : f,
      ),
    };
    const secao = renderizar({ dados: comVisitas });
    const linha = (nome: string) => within(secao).getByRole('row', { name: new RegExp(`^${nome.replace('?', '\\?')}`) });
    expect(celulas(linha('Home'))).toEqual(['5', '0', '0', '0', '0', '—', '—']);
    expect(celulas(linha('Quanto cobrar pelo serviço'))).toEqual(['7', '2', '1', '1', '0', '—', '—']);
    expect(celulas(linha('Vale a pena anunciar?'))).toEqual(['0', '0', '0', '0', '0', '—', '—']);
    expect(celulas(linha('Quais serviços compensam'))).toEqual(['2', '0', '0', '0', '0', '1', '—']);
    expect(celulas(linha('Gerador de QR code'))).toEqual(['0', '0', '0', '0', '0', '—', '5']);
    expect(celulas(linha('Gerador de link do WhatsApp'))).toEqual(['0', '0', '0', '0', '0', '—', '4']);
    expect(celulas(linha('Link na bio'))).toEqual(['3', '0', '0', '0', '0', '—', '—']);
    expect(celulas(linha('Cartão de visita digital'))).toEqual(['2', '0', '0', '0', '0', '—', '—']);
    expect(celulas(linha('Gerador de orçamento'))).toEqual(['0', '0', '0', '0', '0', '—', '0']);
    expect(celulas(linha('Gerador de recibo'))).toEqual(['0', '0', '0', '0', '0', '—', '0']);
  });

  it('com planilha e baixou diferentes de zero na resposta, as duas páginas novas mostram —', () => {
    const comNumeros: ResumoToolsUso = {
      ...resumo,
      ferramentas: resumo.ferramentas.map((f) =>
        f.ferramenta === 'link-na-bio' || f.ferramenta === 'cartao-de-visita' ? { ...f, planilha: 3, baixou: 4 } : f,
      ),
    };
    const secao = renderizar({ dados: comNumeros });
    for (const nome of ['Link na bio', 'Cartão de visita digital']) {
      const cs = celulas(within(secao).getByRole('row', { name: new RegExp(`^${nome}`) }));
      expect(cs.slice(-2)).toEqual(['—', '—']);
    }
  });

  it('o gerador de assinatura de e-mail mostra visitas 9, copiaram ou baixaram 4 e — em baixaram a planilha', () => {
    const comAssinatura: ResumoToolsUso = {
      ...resumo,
      ferramentas: resumo.ferramentas.map((f) => (f.ferramenta === 'assinatura-email' ? { ...f, visita: 9, baixou: 4 } : f)),
    };
    const secao = renderizar({ dados: comAssinatura });
    const cs = celulas(within(secao).getByRole('row', { name: /^Gerador de assinatura de e-mail/ }));
    expect(cs[0]).toBe('9');
    expect(cs.slice(-2)).toEqual(['—', '4']);
  });

  it('o gerador de assinatura de e-mail mostra — em baixaram a planilha mesmo com planilha diferente de zero', () => {
    const comPlanilha: ResumoToolsUso = {
      ...resumo,
      ferramentas: resumo.ferramentas.map((f) => (f.ferramenta === 'assinatura-email' ? { ...f, planilha: 3, baixou: 4 } : f)),
    };
    const secao = renderizar({ dados: comPlanilha });
    const cs = celulas(within(secao).getByRole('row', { name: /^Gerador de assinatura de e-mail/ }));
    expect(cs.slice(-2)).toEqual(['—', '4']);
  });

  it('o gerador de assinatura de e-mail aparece na posição em que a resposta o traz', () => {
    const por = (nome: string) => resumo.ferramentas.find((f) => f.ferramenta === nome)!;
    const trocada: ResumoToolsUso = {
      ...resumo,
      ferramentas: [por('assinatura-email'), por('home'), por('qr-code')],
    };
    const secao = renderizar({ dados: trocada });
    expect(within(secao).getAllByRole('rowheader').map((c) => c.textContent)).toEqual([
      'Gerador de assinatura de e-mail', 'Home', 'Gerador de QR code',
    ]);
  });

  it('o gerador de orçamento mostra visitas 9, copiaram ou baixaram 7 e — em baixaram a planilha', () => {
    const comOrcamento: ResumoToolsUso = {
      ...resumo,
      ferramentas: resumo.ferramentas.map((f) => (f.ferramenta === 'orcamento' ? { ...f, visita: 9, baixou: 7 } : f)),
    };
    const secao = renderizar({ dados: comOrcamento });
    const cs = celulas(within(secao).getByRole('row', { name: /^Gerador de orçamento/ }));
    expect(cs[0]).toBe('9');
    expect(cs.slice(-2)).toEqual(['—', '7']);
  });

  it('o gerador de recibo mostra visitas 6, copiaram ou baixaram 5 e — em baixaram a planilha', () => {
    const comRecibo: ResumoToolsUso = {
      ...resumo,
      ferramentas: resumo.ferramentas.map((f) => (f.ferramenta === 'recibo' ? { ...f, visita: 6, baixou: 5 } : f)),
    };
    const secao = renderizar({ dados: comRecibo });
    const cs = celulas(within(secao).getByRole('row', { name: /^Gerador de recibo/ }));
    expect(cs[0]).toBe('6');
    expect(cs.slice(-2)).toEqual(['—', '5']);
  });

  it('o gerador de orçamento e o de recibo mostram — em baixaram a planilha mesmo com planilha diferente de zero', () => {
    const comPlanilha: ResumoToolsUso = {
      ...resumo,
      ferramentas: resumo.ferramentas.map((f) =>
        f.ferramenta === 'orcamento' || f.ferramenta === 'recibo' ? { ...f, planilha: 3, baixou: 4 } : f,
      ),
    };
    const secao = renderizar({ dados: comPlanilha });
    for (const nome of ['Gerador de orçamento', 'Gerador de recibo']) {
      const cs = celulas(within(secao).getByRole('row', { name: new RegExp(`^${nome}`) }));
      expect(cs.slice(-2)).toEqual(['—', '4']);
    }
  });

  it('o gerador de orçamento e o de recibo aparecem na posição em que a resposta os traz', () => {
    const por = (nome: string) => resumo.ferramentas.find((f) => f.ferramenta === nome)!;
    const trocada: ResumoToolsUso = {
      ...resumo,
      ferramentas: [por('recibo'), por('orcamento'), por('home')],
    };
    const secao = renderizar({ dados: trocada });
    expect(within(secao).getAllByRole('rowheader').map((c) => c.textContent)).toEqual([
      'Gerador de recibo', 'Gerador de orçamento', 'Home',
    ]);
  });

  it('ferramenta desconhecida mostra o nome cru da API', () => {
    const desconhecida = {
      ...resumo,
      ferramentas: [{ ...resumo.ferramentas[0], ferramenta: 'nova-ferramenta' }],
    } as unknown as ResumoToolsUso;
    const secao = renderizar({ dados: desconhecida });
    const cabecalhos = within(secao).getAllByRole('rowheader').map((c) => c.textContent);
    expect(cabecalhos).toEqual(['nova-ferramenta']);
  });

  it('as linhas seguem a ordem da resposta', () => {
    const por = (nome: string) => resumo.ferramentas.find((f) => f.ferramenta === nome)!;
    const trocada: ResumoToolsUso = {
      ...resumo,
      ferramentas: [por('cartao-de-visita'), por('link-na-bio'), por('home')],
    };
    const secao = renderizar({ dados: trocada });
    expect(within(secao).getAllByRole('rowheader').map((c) => c.textContent)).toEqual([
      'Cartão de visita digital', 'Link na bio', 'Home',
    ]);
  });

  it('com a tabela dentro de uma área rolável no celular', () => {
    const secao = renderizar();
    expect(within(secao).getByRole('region', { name: 'Tabela do uso do Tools' })).toContainElement(
      within(secao).getByRole('table'),
    );
  });

  it('estado vazio literal quando todos os números são zero, sem tabela', () => {
    const zerado: ResumoToolsUso = {
      ...resumo,
      ferramentas: resumo.ferramentas.map((f) => ({
        ...f, visita: 0, comecou: 0, resultado: 0, convite: 0, guia: 0, planilha: 0, baixou: 0,
      })),
      dias: [],
    };
    const secao = renderizar({ dados: zerado });
    expect(within(secao).getByText('Ainda não há uso do Tools neste período.')).toBeInTheDocument();
    expect(within(secao).queryByRole('table')).toBeNull();
  });

  it('com dados não mostra o estado vazio', () => {
    const secao = renderizar();
    expect(within(secao).queryByText('Ainda não há uso do Tools neste período.')).toBeNull();
  });

  it('a linha "Chegaram ao unumpeople.app pelo Tools" mostra N visitas; 1 vai no singular', () => {
    const secao = renderizar({ chegaramPeloTools: 12 });
    expect(within(secao).getByText('Chegaram ao unumpeople.app pelo Tools: 12 visitas')).toBeInTheDocument();
    cleanup();
    const outra = renderizar({ chegaramPeloTools: 1 });
    expect(within(outra).getByText('Chegaram ao unumpeople.app pelo Tools: 1 visita')).toBeInTheDocument();
  });

  it('com 0 visitas a linha aparece com 0; sem o dado (undefined) a linha some', () => {
    const secao = renderizar({ chegaramPeloTools: 0 });
    expect(within(secao).getByText('Chegaram ao unumpeople.app pelo Tools: 0 visitas')).toBeInTheDocument();
    cleanup();
    const semDado = renderizar({ chegaramPeloTools: undefined });
    expect(within(semDado).queryByText(/Chegaram ao unumpeople\.app/)).toBeNull();
  });

  it('carregando: esqueleto, sem tabela, sem erro', () => {
    const secao = renderizar({ dados: undefined, carregando: true });
    expect(secao).toHaveAttribute('aria-busy', 'true');
    expect(within(secao).queryByRole('table')).toBeNull();
    expect(within(secao).queryByRole('alert')).toBeNull();
  });

  it('erro: alerta visível com "Tentar de novo", que chama onTentar', () => {
    const onTentar = vi.fn();
    const secao = renderizar({ dados: undefined, erro: true, onTentar });
    const alerta = within(secao).getByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível carregar.');
    expect(within(secao).queryByRole('table')).toBeNull();
    fireEvent.click(within(alerta).getByRole('button', { name: 'Tentar de novo' }));
    expect(onTentar).toHaveBeenCalledTimes(1);
  });
});
