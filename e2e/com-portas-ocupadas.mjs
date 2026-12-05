#!/usr/bin/env node
// Auxiliar da prova C5: ocupa portas com um servidor HTTP que responde 200, roda o comando,
// confere o resultado e o texto na saída, e derruba o servidor.
//
// node e2e/com-portas-ocupadas.mjs --ocupar <porta,...> --espera ok|falha
//   [--saida <texto>] [--sem-saida <texto>] -- <comando> [args...]
import http from 'node:http'
import { spawn } from 'node:child_process'

const argv = process.argv.slice(2)
const corte = argv.indexOf('--')
if (corte === -1 || corte === argv.length - 1) {
  console.error('uso: --ocupar <porta,...> --espera ok|falha [--saida t] [--sem-saida t] -- <comando>')
  process.exit(2)
}
const opcoes = argv.slice(0, corte)
const comando = argv.slice(corte + 1)

const valor = (nome) => {
  const i = opcoes.indexOf(nome)
  return i === -1 ? undefined : opcoes[i + 1]
}
const portas = (valor('--ocupar') ?? '').split(',').filter(Boolean).map(Number)
const espera = valor('--espera')
const saida = valor('--saida')
const semSaida = valor('--sem-saida')
if (espera !== 'ok' && espera !== 'falha') {
  console.error('--espera deve ser ok ou falha')
  process.exit(2)
}

const servidores = await Promise.all(
  portas.map(
    (porta) =>
      new Promise((resolve, reject) => {
        const servidor = http.createServer((_req, res) => res.writeHead(200).end('ocupada'))
        servidor.once('error', reject)
        servidor.listen(porta, () => resolve(servidor))
      }),
  ),
)

let texto = ''
const codigo = await new Promise((resolve) => {
  const filho = spawn(comando[0], comando.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] })
  for (const fluxo of [filho.stdout, filho.stderr]) {
    fluxo.on('data', (parte) => {
      texto += parte
      process.stdout.write(parte)
    })
  }
  filho.on('close', (c) => resolve(c ?? 1))
})
await Promise.all(servidores.map((s) => new Promise((r) => s.close(r))))

const erros = []
if (espera === 'ok' && codigo !== 0) erros.push(`esperava sair com 0, saiu com ${codigo}`)
if (espera === 'falha' && codigo === 0) erros.push('esperava sair com erro, saiu com 0')
if (saida !== undefined && !texto.includes(saida)) erros.push(`a saída deveria ter "${saida}"`)
if (semSaida !== undefined && texto.includes(semSaida)) erros.push(`a saída não deveria ter "${semSaida}"`)
if (erros.length) {
  console.error(`com-portas-ocupadas: ${erros.join('; ')}`)
  process.exit(1)
}
