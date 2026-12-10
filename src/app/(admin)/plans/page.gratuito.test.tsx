import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import PlansPage from './page'
import { useAuthStore } from '@/store/useAuthStore'
import type { Plan } from '@/types/tenant'

// spec: blog-gratuito BGR-41, BGR-42 (admin: cadastrar plano gratuito, slice S1).
// A tela passa pelo planService e pelo apiFetch de verdade; só o fetch é trocado.

const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)
vi.mock('amazon-cognito-identity-js', () => ({ CognitoUser: vi.fn(), CognitoUserPool: vi.fn(), CognitoRefreshToken: vi.fn() }))

const OPCAO = 'Plano gratuito'

function plano(slug: string, nome: string, extra: Record<string, unknown> = {}): Plan {
  return {
    slug,
    nome,
    descricao: '',
    cycle: 'mensal',
    activation_fee: 14.9,
    monthly_value: 14.9,
    included_services: ['site'],
    product: 'landing-page',
    pages_included: 1,
    max_usuarios: 0,
    destaques: [],
    sem_marca: false,
    sem_dominio_proprio: false,
    is_active: true,
    term_id: 'termo-contratacao',
    plano_anual: '',
    created_at: '2026-11-09T12:00:00Z',
    updated_at: '2026-11-09T12:00:00Z',
    tenant_count: 0,
    ...extra,
  } as Plan
}

// `livre` e `livre_anual` lidos com gratuito true; `falso` com false; `antigo` sem a chave (plano gravado antes do campo).
const livre: Plan = plano('livre', 'Plano Livre', { gratuito: true, activation_fee: 0, monthly_value: 0 })
const PLANOS = {
  active: [
    plano('pago', 'Plano Pago'),
    livre,
    plano('falso', 'Plano Falso', { gratuito: false }),
    plano('antigo', 'Plano Antigo'),
    plano('pago_anual', 'Plano Pago Anual', { cycle: 'anual', activation_fee: 149, monthly_value: 0 }),
    plano('pareado', 'Plano Pareado', { plano_anual: 'pago_anual' }),
    plano('livre_incoerente', 'Plano Livre Incoerente', { gratuito: true, cycle: 'anual', plano_anual: 'pago_anual', activation_fee: 14.9, monthly_value: 14.9 }),
  ],
  inactive: [] as Plan[],
}

const TERMOS = [
  { id: 'termo-contratacao', name: 'Termo de contratação', description: '', type: 'contratacao_servico', is_active: true, current_version: 4, created_at: '', updated_at: '' },
]

function resposta(status: number, corpo?: unknown) {
  return { ok: status < 300, status, json: async () => corpo, text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)) }
}

function api(escrita?: { status: number; corpo: unknown }) {
  mockFetch.mockImplementation(async (url: string, opcoes: RequestInit = {}) => {
    const metodo = opcoes.method ?? 'GET'
    const caminho = new URL(String(url)).pathname
    if (metodo === 'GET' && caminho.endsWith('/admin/plans')) return resposta(200, PLANOS)
    if (metodo === 'GET' && caminho.endsWith('/admin/terms')) return resposta(200, TERMOS)
    if (metodo === 'PUT' || metodo === 'POST') {
      if (escrita) return resposta(escrita.status, escrita.corpo)
      return resposta(metodo === 'POST' ? 201 : 200, JSON.parse(String(opcoes.body)))
    }
    return resposta(404, { error: 'rota fora do teste' })
  })
}

function escritas() {
  return mockFetch.mock.calls
    .filter(([, opcoes]) => opcoes?.method === 'PUT' || opcoes?.method === 'POST')
    .map(([url, opcoes]) => ({ metodo: opcoes.method as string, caminho: new URL(String(url)).pathname, corpo: JSON.parse(String(opcoes.body)) }))
}

function renderizar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(<QueryClientProvider client={qc}><PlansPage /></QueryClientProvider>)
}

async function editar(nome: string) {
  renderizar()
  fireEvent.click(await screen.findByRole('button', { name: `Editar ${nome}` }))
  await screen.findByRole('heading', { name: `Editar Plano — ${nome}` })
}

async function novo() {
  renderizar()
  fireEvent.click(await screen.findByRole('button', { name: 'Novo Plano' }))
  await screen.findByRole('heading', { name: 'Criar Novo Plano' })
}

function preencherBasico() {
  fireEvent.change(screen.getByPlaceholderText('ex: basico_mensal'), { target: { value: 'novo' } })
  fireEvent.change(screen.getByPlaceholderText('ex: Básico Mensal'), { target: { value: 'Novo' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Termo de Contratação' }), { target: { value: 'termo-contratacao' } })
}

const opcao = () => screen.getByRole('checkbox', { name: OPCAO })
const taxa = () => screen.getByLabelText('Taxa de Adesão')
const mensalidade = () => screen.getByLabelText('Mensalidade')
const par = () => screen.getByRole('combobox', { name: 'Plano anual do mesmo degrau' })
const ciclo = () => screen.getByRole('combobox', { name: 'Ciclo' })
const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar Plano' }))

describe('Planos — plano gratuito', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    useAuthStore.setState({ user: { email: 'op@unum.com', groups: ['GlobalAdmin'] }, token: 't', refreshToken: 'r', isAuthenticated: true, isAdmin: true, hasHydrated: true })
    api()
  })

  test('novo plano abre com Plano gratuito desmarcado', async () => {
    await novo()
    expect(opcao()).not.toBeChecked()
  })

  test('editar plano com gratuito true abre marcado', async () => {
    await editar('Plano Livre')
    expect(opcao()).toBeChecked()
  })

  test('editar plano com gratuito false abre desmarcado', async () => {
    await editar('Plano Falso')
    expect(opcao()).not.toBeChecked()
  })

  test('editar plano sem a chave gratuito abre desmarcado', async () => {
    await editar('Plano Antigo')
    expect(opcao()).not.toBeChecked()
  })

  test('marcar zera e desliga taxa e mensalidade já digitadas', async () => {
    await novo()
    fireEvent.change(taxa(), { target: { value: '5000' } })
    fireEvent.change(mensalidade(), { target: { value: '10000' } })
    fireEvent.click(opcao())
    await waitFor(() => expect(taxa()).toHaveValue('0,00'))
    expect(mensalidade()).toHaveValue('0,00')
    expect(taxa()).toBeDisabled()
    expect(mensalidade()).toBeDisabled()
  })

  test('criar gratuito envia POST com gratuito true e valores 0', async () => {
    await novo()
    preencherBasico()
    fireEvent.change(taxa(), { target: { value: '5000' } })
    fireEvent.change(mensalidade(), { target: { value: '10000' } })
    fireEvent.click(opcao())
    salvar()
    await waitFor(() => expect(escritas()).toHaveLength(1))
    const [post] = escritas()
    expect(post.metodo).toBe('POST')
    expect(post.caminho).toMatch(/\/admin\/plans$/)
    expect(post.corpo.gratuito).toBe(true)
    expect(post.corpo.monthly_value).toBe(0)
    expect(post.corpo.activation_fee).toBe(0)
  })

  test('editar plano pago e marcar gratuito envia PUT com gratuito true e valores 0', async () => {
    await editar('Plano Pago')
    fireEvent.click(opcao())
    salvar()
    await waitFor(() => expect(escritas()).toHaveLength(1))
    const [put] = escritas()
    expect(put.metodo).toBe('PUT')
    expect(put.caminho).toMatch(/\/admin\/plans\/pago$/)
    expect(put.corpo.gratuito).toBe(true)
    expect(put.corpo.monthly_value).toBe(0)
    expect(put.corpo.activation_fee).toBe(0)
  })

  test('desmarcado, taxa 0 mostra Obrigatório e não envia', async () => {
    await novo()
    preencherBasico()
    fireEvent.change(mensalidade(), { target: { value: '10000' } })
    salvar()
    expect(await screen.findAllByText('Obrigatório')).toHaveLength(1)
    expect(escritas()).toHaveLength(0)
  })

  test('desmarcado, mensalidade 0 mostra Obrigatório e não envia', async () => {
    await novo()
    preencherBasico()
    fireEvent.change(taxa(), { target: { value: '5000' } })
    salvar()
    expect(await screen.findAllByText('Obrigatório')).toHaveLength(1)
    expect(escritas()).toHaveLength(0)
  })

  test('criar pago envia POST com gratuito false e os valores', async () => {
    await novo()
    preencherBasico()
    fireEvent.change(taxa(), { target: { value: '5000' } })
    fireEvent.change(mensalidade(), { target: { value: '10000' } })
    salvar()
    await waitFor(() => expect(escritas()).toHaveLength(1))
    const [post] = escritas()
    expect(post.metodo).toBe('POST')
    expect(post.corpo.gratuito).toBe(false)
    expect(post.corpo.activation_fee).toBe(50)
    expect(post.corpo.monthly_value).toBe(100)
  })

  test('salvar plano sem a chave gratuito envia gratuito false', async () => {
    await editar('Plano Antigo')
    salvar()
    await waitFor(() => expect(escritas()).toHaveLength(1))
    const [put] = escritas()
    expect(put.metodo).toBe('PUT')
    expect(put.corpo).toHaveProperty('gratuito', false)
  })

  test('desmarcar libera taxa e mensalidade para digitação', async () => {
    await editar('Plano Livre')
    expect(taxa()).toBeDisabled()
    fireEvent.click(opcao())
    await waitFor(() => expect(taxa()).toBeEnabled())
    expect(mensalidade()).toBeEnabled()
    fireEvent.change(taxa(), { target: { value: '1490' } })
    fireEvent.change(mensalidade(), { target: { value: '1490' } })
    expect(taxa()).toHaveValue('14,90')
    expect(mensalidade()).toHaveValue('14,90')
  })

  test('desmarcar volta a exigir valor maior que zero', async () => {
    await editar('Plano Livre')
    fireEvent.click(opcao())
    salvar()
    expect(await screen.findAllByText('Obrigatório')).toHaveLength(2)
    expect(escritas()).toHaveLength(0)
  })

  test('a lista mostra Gratuito no lugar do valor', async () => {
    renderizar()
    const botao = await screen.findByRole('button', { name: 'Editar Plano Livre' })
    const cartaoLivre = botao.parentElement as HTMLElement
    expect(cartaoLivre).toHaveTextContent('Gratuito')
    expect(cartaoLivre).not.toHaveTextContent('Taxa de ativação')
    expect(cartaoLivre).not.toHaveTextContent('Mensalidade')
    const cartaoPago = (await screen.findByRole('button', { name: 'Editar Plano Pago' })).parentElement as HTMLElement
    expect(cartaoPago).toHaveTextContent('Taxa de ativação: R$ 14,9 · Mensalidade: R$ 14,9')
    expect(cartaoPago).not.toHaveTextContent('Gratuito')
  })

  test('recusa da API aparece no alerta do formulário', async () => {
    api({ status: 400, corpo: { error: 'plano gratuito recusado' } })
    await editar('Plano Livre')
    salvar()
    expect(await screen.findByRole('alert')).toHaveTextContent('plano gratuito recusado')
    expect(screen.getByRole('heading', { name: 'Editar Plano — Plano Livre' })).toBeInTheDocument()
  })

  test('marcar num plano anual deixa o ciclo mensal e desligado', async () => {
    await editar('Plano Pago Anual')
    expect(ciclo()).toHaveValue('anual')
    fireEvent.click(opcao())
    await waitFor(() => expect(ciclo()).toHaveValue('mensal'))
    expect(ciclo()).toBeDisabled()
    salvar()
    await waitFor(() => expect(escritas()).toHaveLength(1))
    const [put] = escritas()
    expect(put.corpo.cycle).toBe('mensal')
    expect(put.corpo.gratuito).toBe(true)
  })

  test('marcar num plano pareado deixa o plano anual vazio e desligado', async () => {
    await editar('Plano Pareado')
    expect(par()).toHaveValue('pago_anual')
    expect(par()).toBeEnabled()
    fireEvent.click(opcao())
    await waitFor(() => expect(par()).toBeDisabled())
    expect(par()).toHaveValue('')
    salvar()
    await waitFor(() => expect(escritas()).toHaveLength(1))
    const [put] = escritas()
    expect(put.corpo.gratuito).toBe(true)
    expect(put.corpo.plano_anual).toBe('')
  })

  test('desmarcar libera o plano anual', async () => {
    await editar('Plano Pareado')
    fireEvent.click(opcao())
    await waitFor(() => expect(par()).toBeDisabled())
    fireEvent.click(opcao())
    await waitFor(() => expect(par()).toBeEnabled())
    fireEvent.change(par(), { target: { value: 'pago_anual' } })
    expect(par()).toHaveValue('pago_anual')
  })

  test('plano gratuito lido com ciclo, par e valores incoerentes abre desmarcado e zerado', async () => {
    await editar('Plano Livre Incoerente')
    expect(opcao()).toBeChecked()
    expect(ciclo()).toHaveValue('mensal')
    expect(par()).toHaveValue('')
    expect(taxa()).toHaveValue('0,00')
    expect(mensalidade()).toHaveValue('0,00')
    salvar()
    await waitFor(() => expect(escritas()).toHaveLength(1))
    const [put] = escritas()
    expect(put.corpo.plano_anual).toBe('')
    expect(put.corpo.cycle).toBe('mensal')
  })

  test('desmarcar libera o ciclo', async () => {
    await editar('Plano Livre')
    expect(ciclo()).toBeDisabled()
    fireEvent.click(opcao())
    await waitFor(() => expect(ciclo()).toBeEnabled())
    fireEvent.change(ciclo(), { target: { value: 'anual' } })
    await waitFor(() => expect(screen.queryByLabelText('Mensalidade')).toBeNull())
  })
})
