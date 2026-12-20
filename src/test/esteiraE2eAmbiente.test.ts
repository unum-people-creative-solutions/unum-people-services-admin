import fs from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const raiz = path.resolve(__dirname, '../..')
const arquivoDotEnv = path.join(raiz, '.env')

const POOL = 'NEXT_PUBLIC_COGNITO_USER_POOL_ID'
const CLIENTE = 'NEXT_PUBLIC_COGNITO_CLIENT_ID'

type ConfigDoE2E = { webServer: { env?: Record<string, string> } }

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
  for (const chave of [POOL, CLIENTE, 'E2E_DEV_PORT', 'CI']) vi.stubEnv(chave, undefined as unknown as string)
  for (const [chave, valor] of Object.entries(env)) {
    vi.stubEnv(chave, valor as string)
  }
  const modulo = await import('../../playwright.config')
  return modulo.default as unknown as ConfigDoE2E
}

describe('ambiente do e2e da esteira', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('sem as variáveis do Cognito, o webServer leva os valores fictícios do CI', async () => {
    const config = await carregarConfig({})

    expect(config.webServer.env).toMatchObject({
      [POOL]: 'us-east-1_CIFICTICIO',
      [CLIENTE]: 'ci-ficticio',
    })
  })

  it('com as variáveis do Cognito definidas, o webServer leva as definidas', async () => {
    const doAmbiente = await carregarConfig({ [POOL]: 'us-east-1_DoAmbiente', [CLIENTE]: 'cliente-do-ambiente' })
    expect(doAmbiente.webServer.env).toMatchObject({
      [POOL]: 'us-east-1_DoAmbiente',
      [CLIENTE]: 'cliente-do-ambiente',
    })

    const doDotEnv = await carregarConfig({}, `${POOL}=us-east-1_DoDotEnv\n${CLIENTE}='cliente-do-dotenv'\n`)
    expect(doDotEnv.webServer.env).toMatchObject({
      [POOL]: 'us-east-1_DoDotEnv',
      [CLIENTE]: 'cliente-do-dotenv',
    })

    // Uma só definida: a outra continua com o fictício.
    const so1 = await carregarConfig({ [POOL]: 'us-east-1_DoAmbiente' })
    expect(so1.webServer.env).toMatchObject({ [POOL]: 'us-east-1_DoAmbiente', [CLIENTE]: 'ci-ficticio' })
  })

  it('variável do Cognito vazia conta como ausente', async () => {
    // `src/lib/cognito.ts` trata '' como ausente e derruba a página.
    const config = await carregarConfig({ [POOL]: '', [CLIENTE]: '' })

    expect(config.webServer.env).toMatchObject({
      [POOL]: 'us-east-1_CIFICTICIO',
      [CLIENTE]: 'ci-ficticio',
    })
  })
})
