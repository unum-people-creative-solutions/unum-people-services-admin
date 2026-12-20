/**
 * Variáveis que o app exige para subir e que o e2e não deve pedir ao `.env` da máquina.
 *
 * `src/lib/cognito.ts` derruba a página sem as duas do Cognito. Os specs simulam a sessão
 * (`mockAuthenticatedSession`) e a API (`page.route`), então o valor só precisa existir:
 * são os mesmos fictícios que o CI usa (`.github/workflows/ci.yml`). Um `.env` ou o ambiente
 * do processo, quando definem a variável, vencem; vazia conta como ausente, porque o
 * `cognito.ts` também a trata assim.
 */
const COGNITO_FICTICIO: Record<string, string> = {
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: 'us-east-1_CIFICTICIO',
  NEXT_PUBLIC_COGNITO_CLIENT_ID: 'ci-ficticio',
}

export function ambienteDoServidorDoE2E(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const saida: Record<string, string> = {}
  for (const [chave, ficticio] of Object.entries(COGNITO_FICTICIO)) {
    saida[chave] = env[chave] || ficticio
  }
  return saida
}
