import fs from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const raiz = path.resolve(__dirname, '../..')

type ConfigDoE2E = {
  use: { baseURL: string }
  webServer: { url: string; command: string; reuseExistingServer: boolean }
}

const arquivoDotEnv = path.join(raiz, '.env')

/**
 * Carrega o `playwright.config` com `env` no processo. O `.env` real da máquina
 * nunca é lido: sem `dotEnv` ele não existe; com `dotEnv` tem esse conteúdo.
 */
async function carregarConfig(
  env: Record<string, string | undefined>,
  dotEnv?: string,
): Promise<ConfigDoE2E> {
  vi.restoreAllMocks()
  const existsSync = fs.existsSync
  const readFileSync = fs.readFileSync
  vi.spyOn(fs, 'existsSync').mockImplementation((arquivo) =>
    arquivo === arquivoDotEnv ? dotEnv !== undefined : existsSync(arquivo),
  )
  vi.spyOn(fs, 'readFileSync').mockImplementation(((arquivo: fs.PathOrFileDescriptor, opcoes?: unknown) =>
    arquivo === arquivoDotEnv && dotEnv !== undefined
      ? dotEnv
      : readFileSync(arquivo, opcoes as BufferEncoding)) as typeof fs.readFileSync)
  vi.resetModules()
  for (const chave of ['E2E_DEV_PORT', 'CI']) vi.stubEnv(chave, undefined as unknown as string)
  for (const [chave, valor] of Object.entries(env)) {
    vi.stubEnv(chave, valor as string)
  }
  const modulo = await import('../../playwright.config')
  return modulo.default as unknown as ConfigDoE2E
}

function esperarPorta(config: ConfigDoE2E, porta: number) {
  expect(config.use.baseURL).toBe(`http://localhost:${porta}`)
  expect(config.webServer.url).toBe(`http://localhost:${porta}`)
  expect(config.webServer.command).toBe(`npm run dev -- --port ${porta}`)
}

describe('porta do e2e do admin', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('sem E2E_DEV_PORT, ausente ou vazia, o playwright.config usa 3400 no baseURL, na url do webServer e no --port', async () => {
    esperarPorta(await carregarConfig({}), 3400)
    esperarPorta(await carregarConfig({ E2E_DEV_PORT: '' }), 3400)
    // A porta vem do ambiente do processo, não do `.env`.
    esperarPorta(await carregarConfig({}, 'E2E_DEV_PORT=4460\n'), 3400)
  })

  it('com E2E_DEV_PORT=4430, com e sem CI, o playwright.config usa 4430 no baseURL, na url do webServer e no --port', async () => {
    esperarPorta(await carregarConfig({ E2E_DEV_PORT: '4430' }), 4430)
    esperarPorta(await carregarConfig({ E2E_DEV_PORT: '4430', CI: '1' }), 4430)
  })

  it.each(['abc', '3000', '3150', '1023', '65536', '4430.5', ' 4430'])(
    'E2E_DEV_PORT inválida faz carregar o playwright.config falhar com o nome da variável e o valor: %j',
    async (valor) => {
      await expect(carregarConfig({ E2E_DEV_PORT: valor })).rejects.toThrow(
        `E2E_DEV_PORT inválida: "${valor}" (use um inteiro de 1024 a 65535, fora de 3000 e 3150)`,
      )
    },
  )

  it('E2E_DEV_PORT 1024 e 65535 valem', async () => {
    esperarPorta(await carregarConfig({ E2E_DEV_PORT: '1024' }), 1024)
    esperarPorta(await carregarConfig({ E2E_DEV_PORT: '65535' }), 65535)
  })

  it('webServer.reuseExistingServer é false com e sem CI', async () => {
    expect((await carregarConfig({})).webServer.reuseExistingServer).toBe(false)
    expect((await carregarConfig({ CI: '1' })).webServer.reuseExistingServer).toBe(false)
  })

  it('o playwright.config não escreve 3000 nem 3400 e o módulo de porta escreve 3400 uma vez', () => {
    const config = fs.readFileSync(path.join(raiz, 'playwright.config.ts'), 'utf-8')
    expect(config).not.toMatch(/\b3000\b/)
    expect(config).not.toMatch(/\b3400\b/)
    const modulo = fs.readFileSync(path.join(raiz, 'e2e/portas.ts'), 'utf-8')
    expect(modulo.match(/\b3400\b/g)).toHaveLength(1)
  })

  it('o README diz a porta padrão do e2e, E2E_DEV_PORT e sua regra, a falha com porta ocupada e que o test:e2e:real fica em 3000', () => {
    const readme = fs.readFileSync(path.join(raiz, 'README.md'), 'utf-8')
    const secao = readme.split(/^## /m).find((s) => /^E2E/i.test(s))
    expect(secao).toBeDefined()
    expect(secao).toMatch(/npm run test:e2e\b[^\n]*3400/)
    expect(secao).toContain('E2E_DEV_PORT')
    expect(secao).toMatch(/1024 a 65535/)
    expect(secao).toMatch(/3000 e 3150/)
    expect(secao).toMatch(/porta ocupada[^\n]*falha/i)
    expect(secao).toMatch(/test:e2e:real[^\n]*3000/)
  })
})
