import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useRouter } from 'next/navigation';
import JornadaPage from './page';
import { jornadaService } from '@/services/jornadaService';
import { ApiError } from '@/lib/apiError';
import type { FunilJornada, VisitaJornada, VisitanteJornada } from '@/types/jornada';
// JSON real de GET /admin/dashboard/jornada/funil (L-071).
import fixtureFunilLeitura from '@/services/__fixtures__/funil-leitura.json';
// JSON real de GET /admin/dashboard/jornada/visitantes/{v} com segundos (CA-4-16, L-071).
import fixtureVisitanteComTempo from '@/services/__fixtures__/visitante-com-tempo.json';

// spec-2-painel RF-2-07, CA-2-07, CA-2-09, CA-2-10; blueprint §3.

vi.mock('@/services/jornadaService', () => ({
  jornadaService: { funil: vi.fn(), visitas: vi.fn(), visitante: vi.fn() },
}));
// O cartão "Uso do Tools" (medicao-de-uso) tem teste próprio em page.usoDoTools.test.tsx; aqui fica sem resposta.
vi.mock('@/services/toolsUsoService', () => ({ toolsUsoService: { resumo: vi.fn(() => new Promise(() => {})) } }));
vi.mock('@/services/jornadaModelosService', () => ({ jornadaModelosService: { resumo: vi.fn(() => new Promise(() => {})) } }));
vi.mock('@/services/jornadaOpinioesService', () => ({ jornadaOpinioesService: { resumo: vi.fn(() => new Promise(() => {})) } }));
vi.mock('next/navigation', () => ({ useRouter: vi.fn(), usePathname: vi.fn(() => '/dashboard/jornada') }));

const funil: FunilJornada = {
  etapas: [
    { etapa: 1, aparelho: 'celular', origem: 'google_ads', visitas: 60 },
    { etapa: 1, aparelho: 'computador', origem: 'google_ads', visitas: 20 },
    { etapa: 1, aparelho: 'celular', origem: 'direto', visitas: 40 },
    { etapa: 2, aparelho: 'celular', origem: 'google_ads', visitas: 30 },
    { etapa: 2, aparelho: 'celular', origem: 'direto', visitas: 18 },
    { etapa: 3, aparelho: 'computador', origem: 'google_ads', visitas: 10 },
    { etapa: 8, aparelho: 'computador', origem: 'google_ads', visitas: 2 },
  ],
  uso: [
    { evento: 'lp_menu_tema', aparelho: 'celular', origem: 'google_ads', visitas: 8 },
    { evento: 'lp_menu_tema', aparelho: 'computador', origem: 'direto', visitas: 4 },
    { evento: 'lp_menu_layout', aparelho: 'celular', origem: 'direto', visitas: 7 },
    { evento: 'lp_menu_dados', aparelho: 'celular', origem: 'direto', visitas: 4 },
    { evento: 'lp_menu_buscas', aparelho: 'celular', origem: 'direto', visitas: 2 },
    { evento: 'lp_menu_ia', aparelho: 'celular', origem: 'google_ads', visitas: 9 },
    { evento: 'lp_menu_guia', aparelho: 'celular', origem: 'direto', visitas: 3 },
    { evento: 'lp_ia_copiou', aparelho: 'celular', origem: 'google_ads', visitas: 9 },
    { evento: 'lp_ia_viu_mudancas', aparelho: 'celular', origem: 'google_ads', visitas: 5 },
    { evento: 'lp_ia_aplicou', aparelho: 'celular', origem: 'google_ads', visitas: 3 },
    { evento: 'lp_ia_resposta_invalida', aparelho: 'celular', origem: 'google_ads', visitas: 2 },
  ],
  pagou: [{ aparelho: 'computador', origem: 'google_ads', visitas: 1 }],
  leitura: [],
};

const visitaDireta: VisitaJornada = {
  visitante: '5b1f8a3c-2d4e-4f6a-8b9c-0d1e2f2da0b6',
  visita: '0c4b5a8e-1f2a-4b3c-9d8e-7f6a5b4c3d2e',
  inicio: 1793915468000 /* 2026-11-05T21:51:08Z */,
  fim: 1793915580000 /* 2026-11-05T21:53:00Z */,
  aparelho: 'celular',
  origem: 'direto',
  paginas: 3,
  etapas: [1, 2],
  usos: [],
  teste: false,
};

const visitaContratou: VisitaJornada = {
  visitante: '7c2e9b4d-3e5f-4a7b-9c0d-1e2f3a4b5c6d',
  visita: '1d5c6b9f-2a3b-4c4d-8e9f-8a7b6c5d4e3f',
  inicio: 1793909520000 /* 2026-11-05T20:12:00Z */,
  fim: 1793910660000 /* 2026-11-05T20:31:00Z */,
  aparelho: 'computador',
  origem: 'google_ads',
  campanha: 'vitrine-novembro',
  paginas: 4,
  etapas: [1, 2, 3, 4, 5, 6],
  usos: ['lp_menu_tema'],
  teste: false,
  contratacao: {
    tenant_id: 'a1b2c3d4-0000-4000-8000-000000000001',
    nome: 'Espaço Sereno',
    status: 'ATIVO',
    pago: true,
    plano: 'pagina',
    em: 1793910660000 /* 2026-11-05T20:31:00Z */,
  },
};

const visitaNaoPagou: VisitaJornada = {
  ...visitaContratou,
  visitante: '8d3f0c5e-4f6a-4b8c-8d1e-2f3a4b5c6d7e',
  visita: '2e6d7c0a-3b4c-4d5e-9f0a-9b8c7d6e5f4a',
  inicio: 1793883900000 /* 2026-11-05T13:05:00Z */,
  usos: [],
  contratacao: { ...visitaContratou.contratacao!, tenant_id: 'a1b2c3d4-0000-4000-8000-000000000002', nome: 'Clínica Aurora', status: 'PENDENTE', pago: false },
};

const visitaTeste: VisitaJornada = {
  ...visitaDireta,
  visitante: '9e4a1d6f-5a7b-4c9d-9e2f-3a4b5c6d7e8f',
  visita: '3f7e8d1b-4c5d-4e6f-8a1b-0c9d8e7f6a5b',
  inicio: 1793917800000 /* 2026-11-05T22:30:00Z */,
  teste: true,
};

const push = vi.fn();

// O mesmo JSON.parse do lib/api.ts; os eventos são atribuídos à visita aberta.
const visitanteComTempo = JSON.parse(JSON.stringify(fixtureVisitanteComTempo)) as VisitanteJornada;

// Relógio fixo dos testes: 2026-11-05T23:00:00Z (20:00 em Brasília).
const T = Date.UTC(2026, 10, 5, 23, 0, 0);
const DIA = 86_400_000;

function renderizar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <JornadaPage />
    </QueryClientProvider>,
  );
}

// A tela abre com a origem "Anúncio do Google"; os testes do total escolhem "Todas".
function renderizarComTodas() {
  renderizar();
  fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'todas' } });
}

function valoresDoFunil(secao: HTMLElement) {
  return within(secao).getAllByRole('listitem').map((li) => li.textContent);
}

describe('Página Jornada do visitante', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-05T23:00:00Z'));
    vi.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);
    vi.mocked(jornadaService.funil).mockResolvedValue(funil);
    vi.mocked(jornadaService.visitas).mockResolvedValue([visitaDireta, visitaContratou, visitaNaoPagou]);
    vi.mocked(jornadaService.visitante).mockImplementation(async (id) => ({
      ...visitanteComTempo,
      visitante: id,
      eventos: visitanteComTempo.eventos.map((e) => ({ ...e, visita: id === visitaDireta.visitante ? visitaDireta.visita : visitaContratou.visita })),
    }));
  });

  afterEach(() => vi.useRealTimers());

  test('cabeçalho do blueprint', () => {
    renderizarComTodas();
    expect(screen.getByRole('heading', { level: 1, name: 'Jornada do visitante' })).toBeInTheDocument();
    expect(
      screen.getByText('De onde vêm, onde param e o que usam no configurador. Visitas de teste ficam fora dos números.'),
    ).toBeInTheDocument();
  });

  // spec-4-detalhe RF-4-21, CA-4-17.
  // jornada-trajetoria T11 (RF-JT-40): título, descrição e filtros num único cartão.
  test('T11: título, descrição e filtros ficam no mesmo cartão do topo', () => {
    renderizarComTodas();
    const topo = screen.getByTestId('topo-da-jornada');
    expect(within(topo).getByRole('heading', { level: 1, name: 'Jornada do visitante' })).toBeInTheDocument();
    expect(
      within(topo).getByText('De onde vêm, onde param e o que usam no configurador. Visitas de teste ficam fora dos números.'),
    ).toBeInTheDocument();
    expect(within(topo).getByRole('group', { name: 'Período' })).toBeInTheDocument();
    expect(within(topo).getByRole('combobox', { name: 'Origem' })).toBeInTheDocument();
    expect(within(topo).getByRole('combobox', { name: 'Aparelho' })).toBeInTheDocument();
    expect(within(topo).getByRole('button', { name: 'Atualizar' })).toBeInTheDocument();
  });

  test('T11: depois de carregar, "Atualizado às" fica dentro do cartão do topo', async () => {
    renderizarComTodas();
    const aviso = await screen.findByText('Atualizado às 20:00');
    const topo = screen.getByTestId('topo-da-jornada');
    expect(within(topo).getByText('Atualizado às 20:00')).toBe(aviso);
  });

  test('períodos: os nove na ordem, 24 horas por padrão, sem "Hoje", e a janela de 24 h até agora', async () => {
    renderizarComTodas();
    const grupo = screen.getByRole('group', { name: 'Período' });
    expect(within(grupo).getAllByRole('button').map((b) => b.textContent)).toEqual([
      '1 h', '3 h', '6 h', '12 h', '24 horas', '3 dias', '7 dias', '15 dias', '30 dias',
    ]);
    expect(
      within(grupo).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent),
    ).toEqual(['24 horas']);
    expect(within(grupo).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'false')).toHaveLength(8);
    expect(within(grupo).queryByRole('button', { name: 'Hoje' })).not.toBeInTheDocument();
    await screen.findByRole('region', { name: 'Funil · 24 horas' });
    expect(jornadaService.funil).toHaveBeenLastCalledWith(T - DIA, T);
    expect(jornadaService.visitas).toHaveBeenLastCalledWith(T - DIA, T);
  });

  test('CA-4-17: "7 dias" pede funil e visitas com a janela de 7 dias, e o título usa o rótulo', async () => {
    renderizarComTodas();
    await screen.findByRole('region', { name: 'Funil · 24 horas' });
    fireEvent.click(within(screen.getByRole('group', { name: 'Período' })).getByRole('button', { name: '7 dias' }));
    await waitFor(() => expect(jornadaService.funil).toHaveBeenLastCalledWith(T - 7 * DIA, T));
    expect(jornadaService.visitas).toHaveBeenLastCalledWith(T - 7 * DIA, T);
    expect(screen.getByRole('button', { name: '7 dias' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('region', { name: 'Funil · 7 dias' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Páginas de entrada · 7 dias' })).toBeInTheDocument();
  });

  test('RF-4-22: trocar o período recalcula a janela até agora', async () => {
    renderizarComTodas();
    await screen.findByRole('region', { name: 'Funil · 24 horas' });
    vi.setSystemTime(T + 60_000);
    fireEvent.click(screen.getByRole('button', { name: '1 h' }));
    await waitFor(() => expect(jornadaService.funil).toHaveBeenLastCalledWith(T + 60_000 - 3_600_000, T + 60_000));
    expect(jornadaService.visitas).toHaveBeenLastCalledWith(T + 60_000 - 3_600_000, T + 60_000);
  });

  // spec-4-detalhe RF-4-22, CA-4-18. Rode também com TZ=Asia/Tokyo (L-054).
  test('CA-4-18: Atualizar busca de novo até agora e mostra "Atualizado às HH:MM" em Brasília', async () => {
    renderizarComTodas();
    const aviso = await screen.findByText('Atualizado às 20:00');
    expect(aviso.textContent).toBe('Atualizado às 20:00');
    expect(aviso).toHaveAttribute('aria-live', 'polite');
    expect(jornadaService.funil).toHaveBeenCalledTimes(1);
    expect(jornadaService.visitas).toHaveBeenCalledTimes(1);

    // Relógio parado em T: o clique busca de novo, com ate = T.
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => expect(jornadaService.funil).toHaveBeenCalledTimes(2));
    expect(jornadaService.funil).toHaveBeenLastCalledWith(T - DIA, T);
    await waitFor(() => expect(jornadaService.visitas).toHaveBeenCalledTimes(2));
    expect(jornadaService.visitas).toHaveBeenLastCalledWith(T - DIA, T);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Atualizar' })).toBeEnabled());

    vi.setSystemTime(T + 60_000);
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => expect(jornadaService.funil).toHaveBeenLastCalledWith(T + 60_000 - DIA, T + 60_000));
    expect(jornadaService.visitas).toHaveBeenLastCalledWith(T + 60_000 - DIA, T + 60_000);
    expect((await screen.findByText('Atualizado às 20:01')).textContent).toBe('Atualizado às 20:01');
    expect(screen.queryByText('Atualizado às 20:00')).not.toBeInTheDocument();
  });

  test('CA-4-18: durante a busca o Atualizar fica desabilitado, com aria-busy', async () => {
    renderizarComTodas();
    await screen.findByText('Atualizado às 20:00');
    const botao = screen.getByRole('button', { name: 'Atualizar' });
    expect(botao).toBeEnabled();
    expect(botao).toHaveAttribute('aria-busy', 'false');

    let responder: (f: FunilJornada) => void = () => {};
    vi.mocked(jornadaService.funil).mockReturnValueOnce(new Promise((r) => { responder = r; }));
    fireEvent.click(botao);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Atualizar' })).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Atualizar' })).toHaveAttribute('aria-busy', 'true');

    responder(funil);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Atualizar' })).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Atualizar' })).toHaveAttribute('aria-busy', 'false');
  });

  test('CA-2-07: funil sem filtro, com a taxa sobre a etapa anterior', async () => {
    renderizarComTodas();
    const secao = await screen.findByRole('region', { name: 'Funil · 24 horas' });
    await within(secao).findAllByRole('listitem');
    expect(valoresDoFunil(secao)).toEqual([
      'Visitou120',
      'Abriu o configurador4840% · 40% da anterior',
      'Escolheu modelo e tema108% · 21% da anterior',
      'Editoumaior queda00% · 0% da anterior',
      'Viu a página final00%',
      'Abriu a contrataçãoconta a chegada na tela desde 15/1100%',
      'Enviou a contratação00%',
      'Contratou22%',
      'Pagou11% · 50% da anterior',
    ]);
  });

  test('CA-2-07: filtros de origem e aparelho recalculam funil e uso sem nova chamada', async () => {
    renderizarComTodas();
    await screen.findByRole('region', { name: 'Funil · 24 horas' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'google' } });
    const secaoGoogle = screen.getByRole('region', { name: 'Funil · 24 horas · Anúncio do Google' });
    expect(valoresDoFunil(secaoGoogle)).toEqual([
      'Visitou80',
      'Abriu o configurador3038% · 38% da anterior',
      'Escolheu modelo e tema1013% · 33% da anterior',
      'Editoumaior queda00% · 0% da anterior',
      'Viu a página final00%',
      'Abriu a contrataçãoconta a chegada na tela desde 15/1100%',
      'Enviou a contratação00%',
      'Contratou23%',
      'Pagou11% · 50% da anterior',
    ]);

    fireEvent.change(screen.getByRole('combobox', { name: 'Aparelho' }), { target: { value: 'celular' } });
    const secao = screen.getByRole('region', { name: 'Funil · 24 horas · Anúncio do Google · Celular' });
    expect(valoresDoFunil(secao)).toEqual([
      'Visitou60',
      'Abriu o configurador3050% · 50% da anterior',
      'Escolheu modelo e temamaior queda00% · 0% da anterior',
      'Editou00%',
      'Viu a página final00%',
      'Abriu a contrataçãoconta a chegada na tela desde 15/1100%',
      'Enviou a contratação00%',
      'Contratou00%',
      'Pagou00%',
    ]);

    const menu = within(screen.getByRole('region', { name: 'Uso do editor' })).getByRole('list', { name: 'Menu "Editar"' });
    // jornada-trajetoria RF-JT-33: as opções sem uso ficam fora da lista.
    expect(within(menu).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Editar tema8',
      'Editar com IA9',
    ]);
    expect(jornadaService.funil).toHaveBeenCalledTimes(1);
  });

  test('origem oferece os grupos do blueprint e aparelho as três opções', () => {
    renderizarComTodas();
    const origem = screen.getByRole('combobox', { name: 'Origem' });
    // medicao-e-robustez MR-22: "Assinatura das páginas" entre "Outra campanha" e "Outro site".
    expect(within(origem).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Todas', 'Anúncio do Google', 'Outra campanha', 'Assinatura das páginas', 'Outro site', 'Direto',
    ]);
    const aparelho = screen.getByRole('combobox', { name: 'Aparelho' });
    expect(within(aparelho).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todos', 'Celular', 'Computador']);
  });

  // configurador-com-ia blueprint §9.2 (TASK-ADM-305): o rótulo da IA no menu e as linhas da IA
  // mudaram por contrato; os números são os mesmos de antes.
  test('CA-2-07: Uso do editor mostra as seis opções com uso e o funil da IA (RF-JT-33)', async () => {
    renderizarComTodas();
    const uso = await screen.findByRole('region', { name: 'Uso do editor' });
    const menu = await within(uso).findByRole('list', { name: 'Menu "Editar"' });
    expect(within(menu).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Editar tema12',
      'Editar layout7',
      'Dados da página4',
      'Buscas2',
      'Editar com IA9',
      'Como editar3',
    ]);
    const ia = within(uso).getByRole('list', { name: 'Editar com IA' });
    expect(within(ia).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'IA: copiou as instruções (copiar e colar)9',
      'IA: viu as mudanças (copiar e colar)556%',
      'IA: resposta não lida (copiar e colar)2',
      'IA: aplicou as mudanças (copiar e colar)333%',
    ]);
  });

  test('visitas do período: data e hora em Brasília, origem agrupada, até onde foi e o contratante com link', async () => {
    renderizarComTodas();
    await screen.findByRole('region', { name: 'Visitas · 24 horas' });
    fireEvent.click(screen.getByRole('button', { name: '7 dias' }));
    const visitas = await screen.findByRole('region', { name: 'Visitas · 7 dias' });
    expect(jornadaService.visitas).toHaveBeenCalledWith(T - 7 * DIA, T);
    const tabela = await within(visitas).findByRole('table');
    expect(within(tabela).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Hora', 'Aparelho', 'Origem', 'Tempo', 'Até onde foi', 'Contratou',
    ]);
    const [, linhaDireta, linhaContratou, linhaNaoPagou] = within(tabela).getAllByRole('row');

    expect(within(linhaDireta).getAllByRole('cell').map((td) => td.textContent)).toEqual([
      '5/11 18:51', 'Celular', 'Direto', '1 min 52 s', 'Abriu o configurador', '—',
    ]);
    expect(within(linhaDireta).getByRole('link', { name: '5/11 18:51' })).toHaveAttribute(
      'href', '/dashboard/jornada/5b1f8a3c-2d4e-4f6a-8b9c-0d1e2f2da0b6',
    );

    expect(within(linhaContratou).getAllByRole('cell').map((td) => td.textContent)).toEqual([
      '5/11 17:12', 'Computador', 'Anúncio do Google', '19 min', 'Abriu a contrataçãoUsou o editor', 'Espaço SerenoPagou',
    ]);
    expect(within(linhaContratou).getByRole('link', { name: 'Espaço Sereno' })).toHaveAttribute(
      'href', '/tenants/a1b2c3d4-0000-4000-8000-000000000001',
    );
    expect(within(linhaNaoPagou).getByText('Não pagou')).toBeInTheDocument();
    expect(within(linhaNaoPagou).getByRole('link', { name: 'Clínica Aurora' })).toHaveAttribute(
      'href', '/tenants/a1b2c3d4-0000-4000-8000-000000000002',
    );
  });

  // validation-fase2 L1: JSON real da API (instantes em ms Unix), com o mesmo JSON.parse do lib/api.ts.
  test('contrato real: visita com inicio e em em milissegundos', async () => {
    const real = JSON.parse(
      '[{"visitante":"3f2b8c1e-9d4a-4b7e-8a6f-1c2d3e4f5a6b","visita":"7a1b2c3d-4e5f-4a6b-9c8d-0e1f2a3b4c5d","inicio":1793880000000,"fim":1793880003000,"aparelho":"celular","origem":"google_ads","campanha":"c1","paginas":1,"etapas":[1,2,8],"usos":["lp_menu_ia"],"teste":false,"contratacao":{"tenant_id":"t-1","nome":"Espaço Sereno","status":"ATIVO","pago":true,"plano":"pagina","em":1793880004000}}]',
    ) as VisitaJornada[];
    vi.mocked(jornadaService.visitas).mockResolvedValue(real);
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    const [, linha] = within(tabela).getAllByRole('row');
    expect(within(linha).getAllByRole('cell').map((td) => td.textContent)).toEqual([
      '09:00', 'Celular', 'Anúncio do Google', '3 s', 'ContratouUsou o editor', 'Espaço SerenoPagou',
    ]);
  });

  // validation-fase2 L2: tenant removido chega com nome vazio.
  test('contratação de tenant removido mostra Empresa removida, sem link', async () => {
    vi.mocked(jornadaService.visitas).mockResolvedValue([
      { ...visitaContratou, contratacao: { ...visitaContratou.contratacao!, tenant_id: 't-sumiu', nome: '' } },
    ]);
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    const [, linha] = within(tabela).getAllByRole('row');
    const celula = within(linha).getAllByRole('cell')[5];
    expect(within(celula).getByText('Empresa removida')).toBeInTheDocument();
    expect(within(celula).getByText('t-sumiu')).toBeInTheDocument();
    expect(within(celula).queryByRole('link')).not.toBeInTheDocument();
  });

  // RF-4-24: cache por visitante (['jornada-visitante', visitante]), não por visita.
  test('CA-4-20: duas visitas do mesmo visitante buscam o visitante uma vez e cada área mostra a sua visita', async () => {
    const visitaEditor: VisitaJornada = { ...visitaDireta, visita: 'visita-editor' };
    const visitaPrevia: VisitaJornada = {
      ...visitaDireta,
      visita: 'visita-previa',
      inicio: visitaDireta.inicio - 3_600_000,
      fim: visitaDireta.fim - 3_600_000,
    };
    vi.mocked(jornadaService.visitas).mockResolvedValue([visitaEditor, visitaPrevia]);
    vi.mocked(jornadaService.visitante).mockResolvedValue({
      visitante: visitaDireta.visitante,
      visitas: [visitaEditor, visitaPrevia],
      eventos: [
        { em: visitaPrevia.inicio, nome: 'lp_page_view', caminho: '/configurar/preview', visita: 'visita-previa' },
        { em: visitaPrevia.inicio + 5_000, nome: 'lp_clique_previa_botao', caminho: '/configurar/preview', visita: 'visita-previa' },
        { em: visitaEditor.inicio, nome: 'lp_page_view', caminho: '/configurar/editar', visita: 'visita-editor' },
        { em: visitaEditor.inicio + 5_000, nome: 'lp_clique_editor_imagem', caminho: '/configurar/editar', visita: 'visita-editor' },
      ],
      contratacoes: [],
    });
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    fireEvent.click(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' }));
    fireEvent.click(within(tabela).getByRole('button', { name: 'Abrir a visita das 17:51' }));

    const areaDe = (hora: string) =>
      document.getElementById(
        within(tabela).getByRole('button', { name: `Fechar a visita das ${hora}` }).getAttribute('aria-controls')!,
      )!;
    const editor = areaDe('18:51');
    const previa = areaDe('17:51');
    expect(await within(editor).findByText('Pôs ou trocou imagem')).toBeInTheDocument();
    expect(within(editor).queryByText('Testou um botão da página')).not.toBeInTheDocument();
    expect(await within(previa).findByText('Testou um botão da página')).toBeInTheDocument();
    expect(within(previa).queryByText('Pôs ou trocou imagem')).not.toBeInTheDocument();

    expect(jornadaService.visitante).toHaveBeenCalledTimes(1);
    expect(vi.mocked(jornadaService.visitante).mock.calls).toEqual([[visitaDireta.visitante]]);
  });

  // jornada-higiene-e-qualidade (RF-JH-21, RF-JH-22; CA-JH-21): consolidação antes do filtro e detalhe unificado.
  test('CA-JH-21: consolida aberturas do mesmo visitante em <= 30 min com selo e timeline unificada', async () => {
    const primeira: VisitaJornada = {
      ...visitaDireta,
      visita: 'abertura-1',
      origem: 'google_ads',
      inicio: visitaDireta.inicio - 10 * 60_000,
      fim: visitaDireta.inicio - 8 * 60_000,
      paginas: 2,
      etapas: [1, 10],
    };
    const segunda: VisitaJornada = {
      ...visitaDireta,
      visita: 'abertura-2',
      origem: 'direto',
      paginas: 3,
      etapas: [1, 10, 11, 12],
      usos: ['lp_site_montado_reserva'],
    };
    vi.mocked(jornadaService.visitas).mockResolvedValue([segunda, primeira]);
    vi.mocked(jornadaService.visitante).mockResolvedValue({
      visitante: visitaDireta.visitante,
      visitas: [segunda, primeira],
      eventos: [
        { em: primeira.inicio, nome: 'lp_page_view', caminho: '/', visita: 'abertura-1' },
        { em: segunda.inicio, nome: 'lp_page_view', caminho: '/configurar/editar', visita: 'abertura-2' },
        { em: segunda.inicio + 5_000, nome: 'lp_clique_editor_imagem', caminho: '/configurar/editar', visita: 'abertura-2' },
      ],
      contratacoes: [],
    });
    // Tela abre filtrada em "Anúncio do Google": a sessão consolidada herda a origem da 1ª abertura (google_ads).
    renderizar();
    const tabela = await screen.findByRole('table');
    const linhas = within(tabela).getAllByRole('row').slice(1);
    expect(linhas).toHaveLength(1);
    expect(within(linhas[0]).getByText('2 aberturas')).toBeInTheDocument();
    expect(within(linhas[0]).getByText('Reserva (falha IA)')).toBeInTheDocument();
    expect(within(linhas[0]).getByText('11 min 52 s')).toBeInTheDocument();

    fireEvent.click(within(linhas[0]).getByRole('button', { name: /Abrir a visita/ }));
    expect(await screen.findByText('Pôs ou trocou imagem')).toBeInTheDocument();
  });

  // spec-4-detalhe RF-4-24, CA-4-20: a linha abre embaixo.
  test('CA-4-20: o botão abre a área da visita, busca o visitante uma vez e fecha', async () => {
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    const abrir = within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' });
    expect(abrir).toHaveAttribute('aria-expanded', 'false');
    expect(jornadaService.visitante).not.toHaveBeenCalled();

    fireEvent.click(abrir);
    const fechar = within(tabela).getByRole('button', { name: 'Fechar a visita das 18:51' });
    expect(fechar).toHaveAttribute('aria-expanded', 'true');
    const area = document.getElementById(fechar.getAttribute('aria-controls')!)!;
    expect(area).not.toBeNull();
    expect(await within(area).findByText('Pôs ou trocou imagem')).toBeInTheDocument();
    expect(within(area).getAllByRole('cell')).toHaveLength(1);
    expect(within(area).getByRole('cell')).toHaveAttribute('colspan', '6');
    expect(jornadaService.visitante).toHaveBeenCalledTimes(1);
    expect(jornadaService.visitante).toHaveBeenCalledWith(visitaDireta.visitante);

    fireEvent.click(fechar);
    expect(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' })).toHaveAttribute('aria-expanded', 'false');
    expect(within(tabela).queryByText('Pôs ou trocou imagem')).not.toBeInTheDocument();

    // Reabrir usa o cache do visitante.
    fireEvent.click(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' }));
    expect(await within(tabela).findByText('Pôs ou trocou imagem')).toBeInTheDocument();
    expect(jornadaService.visitante).toHaveBeenCalledTimes(1);
  });

  test('CA-4-20: o clique na linha, fora de links, abre a visita', async () => {
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    const [, linha] = within(tabela).getAllByRole('row');
    fireEvent.click(within(linha).getByText('Celular'));
    expect(within(tabela).getByRole('button', { name: 'Fechar a visita das 18:51' })).toHaveAttribute('aria-expanded', 'true');
    expect(await within(tabela).findByText('Pôs ou trocou imagem')).toBeInTheDocument();
    fireEvent.click(within(linha).getByText('Celular'));
    expect(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' })).toHaveAttribute('aria-expanded', 'false');
  });

  test('CA-4-20: o link da hora leva à página do visitante e não abre a linha', async () => {
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    const link = within(tabela).getByRole('link', { name: '18:51' });
    expect(link).toHaveAttribute('href', '/dashboard/jornada/5b1f8a3c-2d4e-4f6a-8b9c-0d1e2f2da0b6');
    fireEvent.click(link);
    expect(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' })).toHaveAttribute('aria-expanded', 'false');
    expect(jornadaService.visitante).not.toHaveBeenCalled();
  });

  test('CA-4-20: duas linhas podem ficar abertas', async () => {
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    fireEvent.click(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' }));
    fireEvent.click(within(tabela).getByRole('button', { name: 'Abrir a visita das 17:12' }));
    expect(within(tabela).getByRole('button', { name: 'Fechar a visita das 18:51' })).toHaveAttribute('aria-expanded', 'true');
    expect(within(tabela).getByRole('button', { name: 'Fechar a visita das 17:12' })).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(jornadaService.visitante).toHaveBeenCalledTimes(2));
  });

  test('CA-4-20: carregando, a área fica com aria-busy', async () => {
    vi.mocked(jornadaService.visitante).mockReturnValue(new Promise(() => {}));
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    fireEvent.click(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' }));
    const botao = within(tabela).getByRole('button', { name: 'Fechar a visita das 18:51' });
    const area = document.getElementById(botao.getAttribute('aria-controls')!)!;
    expect(within(area).getByRole('group', { name: 'Resumo da visita' })).toHaveAttribute('aria-busy', 'true');
    expect(within(area).queryByRole('list')).not.toBeInTheDocument();
    expect(within(area).queryByRole('link')).not.toBeInTheDocument();
  });

  test('CA-4-20: erro mostra a mensagem e "Tentar de novo", sem derrubar a tabela', async () => {
    vi.mocked(jornadaService.visitante).mockRejectedValueOnce(new ApiError('internal', 500));
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    fireEvent.click(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' }));
    expect(await within(tabela).findByText('Não foi possível carregar esta visita.')).toBeInTheDocument();
    expect(within(tabela).getAllByRole('button', { name: /a visita das/ })).toHaveLength(3);
    expect(within(tabela).getByText('Espaço Sereno')).toBeInTheDocument();

    fireEvent.click(within(tabela).getByRole('button', { name: 'Tentar de novo' }));
    expect(await within(tabela).findByText('Pôs ou trocou imagem')).toBeInTheDocument();
    expect(jornadaService.visitante).toHaveBeenCalledTimes(2);
  });

  test('CA-4-18: com uma visita aberta, Atualizar busca o visitante de novo', async () => {
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    fireEvent.click(within(tabela).getByRole('button', { name: 'Abrir a visita das 18:51' }));
    expect(await screen.findByText('Pôs ou trocou imagem')).toBeInTheDocument();
    await screen.findByText('Atualizado às 20:00');
    expect(jornadaService.visitante).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => expect(jornadaService.visitante).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Pôs ou trocou imagem')).toBeInTheDocument();
  });

  // spec-4-detalhe RF-4-23, CA-4-19.
  test('CA-4-19: em "24 horas" a linha mostra só a hora; em "7 dias", "d/m HH:MM"', async () => {
    renderizarComTodas();
    const tabela = await within(await screen.findByRole('region', { name: 'Visitas · 24 horas' })).findByRole('table');
    expect(within(tabela).getByRole('link', { name: '18:51' })).toBeInTheDocument();
    expect(within(tabela).queryByRole('link', { name: '5/11 18:51' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '7 dias' }));
    const visitas = await screen.findByRole('region', { name: 'Visitas · 7 dias' });
    expect(await within(visitas).findByRole('link', { name: '5/11 18:51' })).toBeInTheDocument();
  });

  test('CA-4-19: com 150 visitas, 100 linhas e "Mostrar mais 100"; depois, 150 e o botão some', async () => {
    const muitas: VisitaJornada[] = Array.from({ length: 150 }, (_, i) => ({
      ...visitaDireta,
      visitante: `visitante-${i}`,
      visita: `visita-${i}`,
      inicio: visitaDireta.inicio - i * 60_000,
    }));
    vi.mocked(jornadaService.visitas).mockResolvedValue(muitas);
    renderizarComTodas();
    const visitas = await screen.findByRole('region', { name: 'Visitas · 24 horas' });
    const tabela = await within(visitas).findByRole('table');
    expect(within(tabela).getAllByRole('row')).toHaveLength(101);
    fireEvent.click(within(visitas).getByRole('button', { name: 'Mostrar mais 100' }));
    expect(within(tabela).getAllByRole('row')).toHaveLength(151);
    expect(within(visitas).queryByRole('button', { name: 'Mostrar mais 100' })).not.toBeInTheDocument();
  });

  test('CA-4-19: com até 100 visitas, sem "Mostrar mais 100"', async () => {
    renderizarComTodas();
    const visitas = await screen.findByRole('region', { name: 'Visitas · 24 horas' });
    await within(visitas).findByRole('table');
    expect(within(visitas).queryByRole('button', { name: 'Mostrar mais 100' })).not.toBeInTheDocument();
  });

  // RF-4-19/RF-4-23: a API devolve as de teste sempre; a tela filtra sem nova chamada.
  test('Mostrar visitas de teste mostra a visita de teste com o selo, sem nova chamada', async () => {
    vi.mocked(jornadaService.visitas).mockResolvedValue([visitaTeste, visitaDireta]);
    renderizarComTodas();
    const tabela = await screen.findByRole('table');
    expect(within(tabela).getAllByRole('row')).toHaveLength(2);
    expect(within(tabela).queryByText('Teste')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mostrar visitas de teste' }));
    expect(within(tabela).getAllByRole('row')).toHaveLength(3);
    const [, linhaTeste] = within(tabela).getAllByRole('row');
    expect(within(linhaTeste).getByText('Teste')).toBeInTheDocument();
    expect(jornadaService.visitas).toHaveBeenCalledTimes(1);
  });

  // CA-4-19: a lista segue o período.
  test('a navegação por dia não existe', async () => {
    renderizarComTodas();
    const visitas = await screen.findByRole('region', { name: 'Visitas · 24 horas' });
    await within(visitas).findByRole('table');
    expect(within(visitas).queryByRole('button', { name: 'Dia anterior' })).not.toBeInTheDocument();
    expect(within(visitas).queryByRole('button', { name: 'Próximo dia' })).not.toBeInTheDocument();
  });

  test('CA-4-19: período sem visitas', async () => {
    vi.mocked(jornadaService.visitas).mockResolvedValue([]);
    renderizarComTodas();
    const visitas = await screen.findByRole('region', { name: 'Visitas · 24 horas' });
    expect(await within(visitas).findByText('Nenhuma visita neste período.')).toBeInTheDocument();
    expect(within(visitas).queryByRole('table')).not.toBeInTheDocument();
  });

  test('CA-2-09: erro do funil mostra Tentar de novo no funil e no uso; as visitas seguem', async () => {
    vi.mocked(jornadaService.funil).mockRejectedValue(new ApiError('internal', 500));
    renderizarComTodas();
    const funilSecao = await screen.findByRole('region', { name: 'Funil · 24 horas' });
    expect(await within(funilSecao).findByText('Não foi possível carregar.')).toBeInTheDocument();
    const uso = screen.getByRole('region', { name: 'Uso do editor' });
    expect(within(uso).getByText('Não foi possível carregar.')).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();

    vi.mocked(jornadaService.funil).mockResolvedValue(funil);
    fireEvent.click(within(uso).getByRole('button', { name: 'Tentar de novo' }));
    expect(await within(uso).findByRole('list', { name: 'Menu "Editar"' })).toBeInTheDocument();
  });

  test('CA-2-09: erro das visitas mostra Tentar de novo na seção de visitas', async () => {
    vi.mocked(jornadaService.visitas).mockRejectedValueOnce(new ApiError('internal', 500));
    renderizarComTodas();
    const visitas = await screen.findByRole('region', { name: 'Visitas · 24 horas' });
    expect(await within(visitas).findByText('Não foi possível carregar.')).toBeInTheDocument();
    fireEvent.click(within(visitas).getByRole('button', { name: 'Tentar de novo' }));
    expect(await within(visitas).findByRole('table')).toBeInTheDocument();
  });

  // Pedido de 06/11/2026: a origem começa em "Anúncio do Google".
  test('abre com a origem "Anúncio do Google": as seções vêm filtradas e dizem isso no título', async () => {
    renderizar();
    expect(screen.getByRole('combobox', { name: 'Origem' })).toHaveDisplayValue('Anúncio do Google');
    expect(screen.getByRole('combobox', { name: 'Aparelho' })).toHaveDisplayValue('Todos');
    const funilSecao = await screen.findByRole('region', { name: 'Funil · 24 horas · Anúncio do Google' });
    await within(funilSecao).findAllByRole('listitem');
    expect(valoresDoFunil(funilSecao)[0]).toBe('Visitou80');
    expect(screen.getByRole('region', { name: 'Páginas de entrada · 24 horas · Anúncio do Google' })).toBeInTheDocument();
    const visitas = screen.getByRole('region', { name: 'Visitas · 24 horas · Anúncio do Google' });
    const tabela = await within(visitas).findByRole('table');
    const linhas = within(tabela).getAllByRole('row').slice(1);
    expect(linhas.map((l) => within(l).getAllByRole('cell')[2].textContent)).toEqual([
      'Anúncio do Google', 'Anúncio do Google',
    ]);
  });

  test('Visitas obedecem a origem e o aparelho, sem nova chamada, e o título mostra os filtros', async () => {
    renderizarComTodas();
    const todas = await screen.findByRole('region', { name: 'Visitas · 24 horas' });
    expect(within(await within(todas).findByRole('table')).getAllByRole('row')).toHaveLength(4);

    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'direto' } });
    const diretas = screen.getByRole('region', { name: 'Visitas · 24 horas · Direto' });
    const linhasDiretas = within(within(diretas).getByRole('table')).getAllByRole('row').slice(1);
    expect(linhasDiretas.map((l) => within(l).getAllByRole('cell')[0].textContent)).toEqual(['18:51']);

    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'google' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Aparelho' }), { target: { value: 'computador' } });
    const googleComputador = screen.getByRole('region', { name: 'Visitas · 24 horas · Anúncio do Google · Computador' });
    const linhas = within(within(googleComputador).getByRole('table')).getAllByRole('row').slice(1);
    expect(linhas.map((l) => within(l).getAllByRole('cell')[0].textContent)).toEqual(['17:12', '10:05']);

    fireEvent.change(screen.getByRole('combobox', { name: 'Aparelho' }), { target: { value: 'celular' } });
    const vazia = screen.getByRole('region', { name: 'Visitas · 24 horas · Anúncio do Google · Celular' });
    expect(within(vazia).getByText('Nenhuma visita no período com esses filtros.')).toBeInTheDocument();
    expect(within(vazia).queryByText('Nenhuma visita neste período.')).not.toBeInTheDocument();
    expect(within(vazia).queryByRole('table')).not.toBeInTheDocument();
    expect(jornadaService.visitas).toHaveBeenCalledTimes(1);
  });

  // medicao-e-robustez MR-22 (T23): utm:assinatura tem grupo próprio; as outras utm:* seguem "Outra campanha".
  test('origem "Assinatura das páginas" deixa só a visita utm:assinatura', async () => {
    const visitaAssinatura: VisitaJornada = {
      ...visitaDireta,
      visitante: 'af5b2e7a-6b8c-4dae-8f3a-4b5c6d7e8f9a',
      visita: '4a8f9e2c-5d6e-4f7a-9b2c-1d0e9f8a7b6c',
      inicio: 1793912400000 /* 2026-11-05T21:00:00Z */,
      origem: 'utm:assinatura',
      campanha: 'clinica-ana',
    };
    const visitaNewsletter: VisitaJornada = {
      ...visitaDireta,
      visitante: 'b06c3f8b-7c9d-4ebf-9a4b-5c6d7e8f9a0b',
      visita: '5b9a0f3d-6e7f-4a8b-8c3d-2e1f0a9b8c7d',
      inicio: 1793905200000 /* 2026-11-05T19:00:00Z */,
      origem: 'utm:newsletter',
    };
    vi.mocked(jornadaService.visitas).mockResolvedValue([visitaDireta, visitaAssinatura, visitaNewsletter]);
    renderizarComTodas();
    await within(await screen.findByRole('region', { name: 'Visitas · 24 horas' })).findByRole('table');

    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'assinatura' } });
    expect(screen.getByRole('combobox', { name: 'Origem' })).toHaveDisplayValue('Assinatura das páginas');
    const assinatura = screen.getByRole('region', { name: 'Visitas · 24 horas · Assinatura das páginas' });
    const linhas = within(within(assinatura).getByRole('table')).getAllByRole('row').slice(1);
    expect(linhas.map((l) => within(l).getAllByRole('cell')[0].textContent)).toEqual(['18:00']);
    expect(linhas.map((l) => within(l).getAllByRole('cell')[2].textContent)).toEqual(['Assinatura das páginas']);

    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'campanha' } });
    const campanha = screen.getByRole('region', { name: 'Visitas · 24 horas · Outra campanha' });
    const linhasCampanha = within(within(campanha).getByRole('table')).getAllByRole('row').slice(1);
    expect(linhasCampanha.map((l) => within(l).getAllByRole('cell')[0].textContent)).toEqual(['16:00']);
    expect(jornadaService.visitas).toHaveBeenCalledTimes(1);
  });

  test('período sem nenhuma visita, com a origem padrão: "Nenhuma visita neste período."', async () => {
    vi.mocked(jornadaService.visitas).mockResolvedValue([]);
    renderizar();
    const visitas = await screen.findByRole('region', { name: 'Visitas · 24 horas · Anúncio do Google' });
    expect(await within(visitas).findByText('Nenhuma visita neste período.')).toBeInTheDocument();
    expect(within(visitas).queryByText('Nenhuma visita no período com esses filtros.')).not.toBeInTheDocument();
  });

  test('carregando: as seções ficam com aria-busy', () => {
    vi.mocked(jornadaService.funil).mockReturnValue(new Promise(() => {}));
    vi.mocked(jornadaService.visitas).mockReturnValue(new Promise(() => {}));
    renderizarComTodas();
    expect(screen.getByRole('region', { name: 'Funil · 24 horas' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('region', { name: 'Uso do editor' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('region', { name: 'Visitas · 24 horas' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('region', { name: 'Páginas de entrada · 24 horas' })).toHaveAttribute('aria-busy', 'true');
  });
});

// spec-3-leitura RF-3-13, CA-3-14: seção "Páginas de entrada" com o JSON real da API (L-071).
describe('Página Jornada: Páginas de entrada', () => {
  // O mesmo JSON.parse do lib/api.ts sobre o corpo real de GET /admin/dashboard/jornada/funil.
  const funilReal = JSON.parse(JSON.stringify(fixtureFunilLeitura)) as FunilJornada;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-05T23:00:00Z'));
    vi.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);
    vi.mocked(jornadaService.funil).mockResolvedValue(funilReal);
    vi.mocked(jornadaService.visitas).mockResolvedValue([visitaDireta]);
  });

  afterEach(() => vi.useRealTimers());

  async function secaoCarregada(nome = 'Páginas de entrada · 24 horas') {
    const secao = await screen.findByRole('region', { name: nome });
    await within(secao).findByRole('group', { name: 'Página de entrada' });
    return secao;
  }

  function linhas(secao: HTMLElement, bloco: string) {
    return within(within(secao).getByRole('list', { name: bloco }))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
  }

  function abaPressionada(secao: HTMLElement) {
    return within(within(secao).getByRole('group', { name: 'Página de entrada' }))
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true')
      .map((b) => b.textContent);
  }

  test('fica entre "Uso do editor" e "Visitas"', async () => {
    renderizarComTodas();
    await secaoCarregada();
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-labelledby'))).toEqual([
      'titulo-funil-jornada',
      'titulo-uso-editor',
      'titulo-paginas-entrada',
      'titulo-motivos-reserva', // medicao-de-mercado M2 (RF-MM-2d): o cartão novo na mesma grade
      'titulo-janela-campo-a-campo', // medicao-de-mercado M4 (RF-MM-48): o cartão ao lado
      'titulo-demo-do-crm', // crm-demonstracao-painel JDM-12: o cartão na mesma grade
      'titulo-uso-do-tools', // medicao-de-uso RF-MU-08: depois da grade, antes das visitas
      'titulo-modelos-da-jornada', // opiniao-e-modelos RF-OM-08: depois do Tools, antes das visitas
      'titulo-cores-da-jornada',
      'titulo-opinioes-da-jornada',
      'titulo-visitas',
    ]);
  });

  test('abas com aria-pressed e o número de visitas; a inicial é a de mais visitas (Saúde, 12)', async () => {
    renderizarComTodas();
    const secao = await secaoCarregada();
    const abas = within(within(secao).getByRole('group', { name: 'Página de entrada' })).getAllByRole('button');
    expect(abas.map((b) => b.textContent)).toEqual(['Início · 5', 'Saúde · 12', 'CRM · 3', 'Blog · 1']);
    expect(abaPressionada(secao)).toEqual(['Saúde · 12']);
    expect(within(secao).getByText('12 visitas viram esta página')).toBeInTheDocument();
  });

  test('números de cada bloco e porcentagens sobre as visitas da página, como taxa()', async () => {
    renderizarComTodas();
    const secao = await secaoCarregada();
    expect(linhas(secao, 'Rolagem')).toEqual(['25%758%', '50%433%', '75%217%', 'Até o fim18%']);
    // RF-JT-34: só as linhas com valor maior que 0.
    expect(linhas(secao, 'Tempo na página (aba visível)')).toEqual(['10 s650%', '30 s325%']);
    expect(linhas(secao, 'Seções vistas')).toEqual(['Caminho650%', 'Planos18%']);
  });

  test('cliques: só os botões com clique, do mais clicado ao menos', async () => {
    renderizarComTodas();
    const secao = await secaoCarregada();
    expect(linhas(secao, 'Cliques')).toEqual(['Topo: botão principal2', 'Topo: ver planos1']);
  });

  test('trocar de aba mostra a outra página', async () => {
    renderizarComTodas();
    const secao = await secaoCarregada();
    fireEvent.click(within(secao).getByRole('button', { name: 'CRM · 3' }));
    expect(abaPressionada(secao)).toEqual(['CRM · 3']);
    expect(within(secao).getByText('3 visitas viram esta página')).toBeInTheDocument();
    expect(linhas(secao, 'Rolagem')).toEqual(['50%133%']);
    expect(linhas(secao, 'Seções vistas')).toEqual(['Caminho267%']);
    expect(linhas(secao, 'Cliques')).toEqual(['Plano: conhecer o CRM1']);

    fireEvent.click(within(secao).getByRole('button', { name: 'Início · 5' }));
    expect(abaPressionada(secao)).toEqual(['Início · 5']);
    expect(within(secao).getByText('5 visitas viram esta página')).toBeInTheDocument();
    expect(linhas(secao, 'Seções vistas')).toEqual(['Modelos360%']);
    expect(linhas(secao, 'Cliques')).toEqual(['Galeria: escolheu um modelo1']);
  });

  test('filtros de origem e aparelho recalculam os números sem nova chamada', async () => {
    renderizarComTodas();
    await secaoCarregada();
    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'google' } });
    const google = screen.getByRole('region', { name: 'Páginas de entrada · 24 horas · Anúncio do Google' });
    expect(abaPressionada(google)).toEqual(['Saúde · 10']);
    expect(within(google).getByText('10 visitas viram esta página')).toBeInTheDocument();
    // Com o filtro, só Início e Saúde têm visita: CRM e Blog saem das abas.
    expect(within(google).getByText('CRM e Blog sem visitas no período não aparecem.')).toBeInTheDocument();
    expect(linhas(google, 'Rolagem')).toEqual(['25%770%', '50%440%', '75%220%', 'Até o fim110%']);

    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'todas' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Aparelho' }), { target: { value: 'computador' } });
    const computador = screen.getByRole('region', { name: 'Páginas de entrada · 24 horas · Computador' });
    // CRM tem 3 visitas no computador, Saúde tem 2: a aba inicial acompanha o filtro.
    expect(abaPressionada(computador)).toEqual(['CRM · 3']);
    expect(within(computador).getByText('3 visitas viram esta página')).toBeInTheDocument();
    fireEvent.click(within(computador).getByRole('button', { name: 'Saúde · 2' }));
    expect(within(computador).getByText('2 visitas viram esta página')).toBeInTheDocument();
    // Saúde no computador não tem rolagem, tempo, seção nem clique: nenhum bloco aparece.
    expect(within(computador).queryByRole('list')).not.toBeInTheDocument();
    expect(jornadaService.funil).toHaveBeenCalledTimes(1);
  });

  test('base no singular com 1 visita e no plural com 2 ou mais', async () => {
    renderizarComTodas();
    const secao = await secaoCarregada();
    expect(within(secao).getByText('12 visitas viram esta página')).toBeInTheDocument();
    fireEvent.click(within(secao).getByRole('button', { name: 'Blog · 1' }));
    expect(within(secao).getByText('1 visita viu esta página')).toBeInTheDocument();
    expect(within(secao).queryByText('1 visitas viram esta página')).not.toBeInTheDocument();
    fireEvent.click(within(secao).getByRole('button', { name: 'CRM · 3' }));
    expect(within(secao).getByText('3 visitas viram esta página')).toBeInTheDocument();
  });

  test('empate de visitas: vale a ordem das abas', async () => {
    vi.mocked(jornadaService.funil).mockResolvedValue({
      ...funilReal,
      leitura: [
        { pagina: 'blog', evento: 'visita', aparelho: 'celular', origem: 'direto', visitas: 4 },
        { pagina: 'crm', evento: 'visita', aparelho: 'celular', origem: 'direto', visitas: 4 },
        { pagina: 'inicio', evento: 'visita', aparelho: 'celular', origem: 'direto', visitas: 1 },
      ],
    });
    renderizarComTodas();
    const secao = await secaoCarregada();
    expect(abaPressionada(secao)).toEqual(['CRM · 4']);
  });

  test('sem visita em nenhuma página (filtro): a frase de vazio, sem abas nem blocos', async () => {
    renderizarComTodas();
    await secaoCarregada();
    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'campanha' } });
    const secao = screen.getByRole('region', { name: 'Páginas de entrada · 24 horas · Outra campanha' });
    expect(within(secao).getByText('Nenhuma visita entrou pelas páginas de entrada no período.')).toBeInTheDocument();
    expect(within(secao).queryByRole('group', { name: 'Página de entrada' })).not.toBeInTheDocument();
    expect(within(secao).queryByRole('list')).not.toBeInTheDocument();
  });

  test('leitura vazia da API ([]): a frase de vazio', async () => {
    vi.mocked(jornadaService.funil).mockResolvedValue(funil);
    renderizarComTodas();
    const secao = await screen.findByRole('region', { name: 'Páginas de entrada · 24 horas' });
    expect(
      await within(secao).findByText('Nenhuma visita entrou pelas páginas de entrada no período.'),
    ).toBeInTheDocument();
  });

  test('erro: "Tentar de novo" na seção, as visitas seguem, e tentar de novo carrega', async () => {
    vi.mocked(jornadaService.funil).mockRejectedValue(new ApiError('internal', 500));
    renderizarComTodas();
    const secao = await screen.findByRole('region', { name: 'Páginas de entrada · 24 horas' });
    expect(await within(secao).findByText('Não foi possível carregar.')).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();

    vi.mocked(jornadaService.funil).mockResolvedValue(funilReal);
    fireEvent.click(within(secao).getByRole('button', { name: 'Tentar de novo' }));
    expect(await within(secao).findByText('12 visitas viram esta página')).toBeInTheDocument();
  });
});
