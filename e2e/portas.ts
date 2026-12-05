/**
 * Porta do e2e do admin (`npm run test:e2e`).
 *
 * Vem de `E2E_DEV_PORT` (a mesma variável que a esteira entrega a toda vaga)
 * e, sem ela, vale o padrão abaixo. 3000 e 3150 são portas proibidas no projeto.
 */
const PORTA_PADRAO = 3400
const PORTAS_PROIBIDAS = [3000, 3150]

export function portaDoE2E(env: NodeJS.ProcessEnv = process.env): number {
  const valor = env.E2E_DEV_PORT
  if (valor === undefined || valor === '') return PORTA_PADRAO

  const porta = /^\d+$/.test(valor) ? Number(valor) : NaN
  if (!Number.isInteger(porta) || porta < 1024 || porta > 65535 || PORTAS_PROIBIDAS.includes(porta)) {
    throw new Error(
      `E2E_DEV_PORT inválida: "${valor}" (use um inteiro de 1024 a 65535, fora de 3000 e 3150)`,
    )
  }
  return porta
}
