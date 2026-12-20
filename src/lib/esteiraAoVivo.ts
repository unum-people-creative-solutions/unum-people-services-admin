import { instanteDoLog } from '@/lib/horarioDosLogs';
import type {
  AguardandoPublicacao,
  EtapaDaEsteira,
  ExecucaoViva,
  FotoDaEsteira,
  ItemDaFila,
  ItemDoDono,
  PapelDaSessao,
  PrDaEsteira,
  ResultadoDaTerminada,
  RespostaDaEsteira,
  Terminada,
} from '@/types/esteiraAoVivo';

// esteira-ao-vivo S1: o que o dono lê na tela Esteira. Tudo aqui é função pura: a página só monta o
// que estas funções devolvem. O tempo nunca vem do relógio do navegador: é o `lido_em` da API
// (o relógio da Lambda) mais os segundos que passaram desde que a resposta chegou.

export interface Relogio {
  lidoEm: string;
  desdeAChegadaS: number;
}

const ORG = 'https://github.com/unum-people-creative-solutions';
export const SEM_ACAO_NOVA_S = 600;

const ROTULOS_DA_ETAPA: Record<EtapaDaEsteira, string> = {
  preparando: 'preparando',
  checks: 'checks',
  construcao: 'construção',
  provas: 'provas',
  verifier: 'Verifier',
  correcao: 'correção',
  arbitro: 'árbitro',
  pr: 'PR e CI',
  judge: 'the-judge',
  publicacao: 'publicação em development',
};

export function rotuloDaEtapa(etapa: EtapaDaEsteira): string {
  return ROTULOS_DA_ETAPA[etapa] ?? etapa;
}

// Os papéis de sessão têm o rótulo da etapa de mesmo nome.
export function rotuloDoPapel(papel: PapelDaSessao): string {
  return rotuloDaEtapa(papel);
}

// ---- tempo e dinheiro ----

export function formatarTempo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  const minutos = Math.floor((s % 3600) / 60);
  return `${Math.floor(s / 3600)} h ${String(minutos).padStart(2, '0')} min`;
}

// Segundos de `instante` até agora, na conta da resposta: `lido_em` menos o instante, mais o que
// passou desde a chegada. null quando o instante não é uma data.
export function segundosDoCampo(instante: string, relogio: Relogio): number | null {
  const campo = instanteDoLog(instante);
  const lido = instanteDoLog(relogio.lidoEm);
  if (campo === null || lido === null) return null;
  return Math.max(0, Math.floor((lido - campo) / 1000 + relogio.desdeAChegadaS));
}

export function tempoDoCampo(instante: string, relogio: Relogio): string {
  const segundos = segundosDoCampo(instante, relogio);
  return segundos === null ? '—' : formatarTempo(segundos);
}

export function formatarDinheiro(valor: number): string {
  return `US$ ${valor.toFixed(2).replace('.', ',')}`;
}

// ---- horários de Brasília ----

const PARTES_DO_HORARIO = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function partes(instante: string) {
  const ms = instanteDoLog(instante);
  if (ms === null) return null;
  const dos: Record<string, string> = {};
  for (const p of PARTES_DO_HORARIO.formatToParts(ms)) dos[p.type] = p.value;
  return dos;
}

// HH:MM em Brasília.
export function horaDeBrasilia(instante: string): string {
  const p = partes(instante);
  return p ? `${p.hour}:${p.minute}` : '—';
}

// HH:MM:SS em Brasília, do instante em milissegundos (a hora da última falha de consulta).
export function horaComSegundos(ms: number): string {
  const p = partes(new Date(ms).toISOString());
  return p ? `${p.hour}:${p.minute}:${p.second}` : '—';
}

// DD/MM em Brasília.
export function diaDeBrasilia(instante: string): string {
  const p = partes(instante);
  return p ? `${p.day}/${p.month}` : '—';
}

// "desde 15:52 do dia 17/12"
export function desdeDe(instante: string | null): string | null {
  if (!instante) return null;
  const p = partes(instante);
  return p ? `desde ${p.hour}:${p.minute} do dia ${p.day}/${p.month}` : null;
}

// ---- links: sempre a org fixa, nunca uma URL que veio na resposta ----

export function linkDaIssue(issue: number): string {
  return `${ORG}/unum-people-docs/issues/${encodeURIComponent(String(issue))}`;
}

export function linkDoPr(pr: PrDaEsteira): string {
  return `${ORG}/${encodeURIComponent(pr.repo)}/pull/${encodeURIComponent(String(pr.numero))}`;
}

// ---- a faixa do sinal ----

export interface FaixaDoSinal {
  texto: string;
  // `nunca` e `ilegivel` não têm foto: a página mostra só a faixa.
  mostraSecoes: boolean;
  // `sem_sinal`: as seções são a última foto, em tom apagado.
  apagado: boolean;
}

export function faixaDoSinal(resposta: RespostaDaEsteira, desdeAChegadaS: number): FaixaDoSinal {
  const idade = formatarTempo((resposta.idade_s ?? 0) + desdeAChegadaS);
  switch (resposta.sinal) {
    case 'ao_vivo':
      return { texto: `Ao vivo · atualizado há ${idade}`, mostraSecoes: true, apagado: false };
    case 'atrasado':
      return { texto: `Atrasado: a máquina não manda nada há ${idade}`, mostraSecoes: true, apagado: false };
    case 'sem_sinal': {
      const hora = resposta.gerado_em ? horaDeBrasilia(resposta.gerado_em) : '—';
      return {
        texto: `Sem sinal da máquina desde ${hora} (desligada ou sem rede). Abaixo, a foto das ${hora}.`,
        mostraSecoes: true,
        apagado: true,
      };
    }
    case 'nunca':
      return { texto: 'A máquina ainda não mandou nada.', mostraSecoes: false, apagado: false };
    case 'ilegivel':
      return {
        texto: `A máquina mandou um arquivo que a API não entendeu: ${resposta.motivo ?? 'sem motivo'}`,
        mostraSecoes: false,
        apagado: false,
      };
    default:
      // A máquina se atualiza pelo instalador, fora do deploy do admin: um sinal novo não derruba a tela.
      return {
        texto: `A máquina mandou um sinal que esta tela não conhece: ${String(resposta.sinal)}`,
        mostraSecoes: false,
        apagado: false,
      };
  }
}

// ---- esperando você ----

export interface LinkDaEsteira {
  texto: string;
  href: string;
}

export interface ItemDoDonoVisto {
  titulo: string;
  motivo: string | null;
  acao: string;
  // O comando do instalador, para sair num bloco selecionável.
  comando: string | null;
  link: LinkDaEsteira | null;
  desde: string | null;
}

const COMANDO_DO_INSTALADOR =
  'cd ~/unum-people-workspace && git fetch origin main && bash <(git show origin/main:.github/esteira/instalar.sh)';

function tituloDaIssue(item: { issue: number | null; titulo: string | null }): string {
  const numero = item.issue === null ? '' : `#${item.issue}`;
  return [numero, item.titulo].filter(Boolean).join(' ');
}

function linkDaIssueDoItem(item: ItemDoDono, texto: string): LinkDaEsteira | null {
  return item.issue === null ? null : { texto, href: linkDaIssue(item.issue) };
}

function linkDoPrDoItem(item: ItemDoDono, texto: string): LinkDaEsteira | null {
  return item.pr ? { texto, href: linkDoPr(item.pr) } : null;
}

function motivoDoItem(item: ItemDoDono): string | null {
  const motivo = item.motivo?.trim();
  if (item.tipo === 'rodar_instalador') {
    return motivo ? `Muda: ${motivo.replace(/^muda /, '')}` : null;
  }
  if (motivo) return `Motivo: ${motivo}`;
  return item.tipo === 'precisa_do_dono' ? 'Motivo no comentário da esteira na issue.' : null;
}

export function itemDoDono(item: ItemDoDono): ItemDoDonoVisto {
  const comum = { motivo: motivoDoItem(item), comando: null, desde: desdeDe(item.desde) };
  switch (item.tipo) {
    case 'precisa_do_dono':
      return {
        ...comum,
        titulo: tituloDaIssue(item),
        acao: 'Leia o comentário da esteira na issue, resolva e devolva o card para Pronta.',
        link: linkDaIssueDoItem(item, 'Abrir a issue'),
      };
    case 'mesclar_pr':
      return {
        ...comum,
        titulo: tituloDaIssue(item),
        acao: `Revise e mescle o PR #${item.pr?.numero}. Depois a esteira se atualiza sozinha ou pede o instalador.`,
        link: linkDoPrDoItem(item, 'Abrir o PR'),
      };
    case 'aprovar_ficha':
      return {
        ...comum,
        titulo: `Ficha de produção #${item.pr?.numero}: ${item.titulo ?? ''}`,
        acao: 'Revise a ficha e aprove no GitHub (Approve ou /autorizo).',
        link: linkDoPrDoItem(item, 'Abrir a ficha'),
      };
    case 'rodar_instalador':
      return {
        ...comum,
        titulo: `A esteira precisa do instalador (${item.sha})`,
        acao: 'Rode na máquina, sem execução em andamento:',
        comando: COMANDO_DO_INSTALADOR,
        link: null,
      };
    case 'atualizacao_recusada':
      return {
        ...comum,
        titulo: `A esteira não se atualizou para ${item.sha}`,
        acao: 'Veja o comentário no card mesclado; a esteira segue na versão anterior.',
        link: null,
      };
    case 'problema_da_maquina':
      return {
        ...comum,
        titulo: `#${item.issue} não começa: problema da máquina`,
        acao: 'Corrija na máquina; a esteira tenta de novo a cada 5 minutos.',
        link: linkDaIssueDoItem(item, 'Abrir a issue'),
      };
    case 'card_sem_execucao':
      return {
        ...comum,
        titulo: `#${item.issue} está em ${item.motivo ?? 'um status'} sem execução na máquina`,
        acao: 'Veja "Rodar de novo uma issue" no README do workspace.',
        link: linkDaIssueDoItem(item, 'Abrir a issue'),
      };
    case 'distribuidor_desligado':
      return {
        ...comum,
        titulo: 'O distribuidor está desligado',
        acao: 'Na máquina: sudo systemctl enable --now esteira-distribuidor.timer',
        link: null,
      };
    default: {
      // A máquina se atualiza pelo instalador, fora do deploy do admin: um tipo novo sai com o nome cru.
      const tipo: string = (item as { tipo: string }).tipo;
      return {
        ...comum,
        titulo: tipo,
        acao: 'Tipo novo; veja no GitHub.',
        link: linkDaIssueDoItem(item, 'Abrir a issue') ?? linkDoPrDoItem(item, 'Abrir o PR'),
      };
    }
  }
}

// ---- rodando agora ----

export interface ExecucaoVista {
  titulo: string;
  repo: string | null;
  etapa: string;
  // `<papel> <fatia> · <nivel>`; null sem sessão.
  sessao: string | null;
  naExecucao: string;
  sessaoHa: string | null;
  custo: string;
  acao: { texto: string; ha: string } | null;
  // O destaque "Sem ação nova há <tempo>", só de sessão aberta.
  semAcaoNova: string | null;
}

export function execucaoViva(execucao: ExecucaoViva, relogio: Relogio): ExecucaoVista {
  const { sessao, acao } = execucao;
  let semAcaoNova: string | null = null;
  if (sessao) {
    // Conta a última ação; sem ação, o início da sessão (S1-6).
    const parado = segundosDoCampo(acao ? acao.em : sessao.inicio, relogio);
    if (parado !== null && parado >= SEM_ACAO_NOVA_S) semAcaoNova = `Sem ação nova há ${formatarTempo(parado)}`;
  }
  const sessoes = `${execucao.sessoes} ${execucao.sessoes === 1 ? 'sessão terminada' : 'sessões terminadas'}`;
  return {
    titulo: `#${execucao.issue} ${execucao.titulo}`,
    repo: execucao.repo_alvo,
    etapa: rotuloDaEtapa(execucao.etapa),
    sessao: sessao
      ? `${rotuloDoPapel(sessao.papel)}${sessao.fatia ? ` ${sessao.fatia}` : ''} · ${sessao.nivel}`
      : null,
    naExecucao: `na execução há ${tempoDoCampo(execucao.inicio, relogio)}`,
    sessaoHa: sessao ? `sessão há ${tempoDoCampo(sessao.inicio, relogio)}` : null,
    custo: `${formatarDinheiro(execucao.custo_usd)} em ${sessoes}`,
    acao: acao ? { texto: acao.texto, ha: `há ${tempoDoCampo(acao.em, relogio)}` } : null,
    semAcaoNova,
  };
}

// ---- na fila ----

export interface ItemDaFilaVisto {
  titulo: string;
  repo: string | null;
  espera: string;
}

export function esperaDaFila(item: ItemDaFila, indice: number): string {
  const espera = item.espera;
  if (!espera) return indice === 0 ? 'Próxima a começar' : 'Na fila';
  switch (espera.tipo) {
    case 'bloqueio':
      return `Espera ${espera.issues.map((n) => `#${n}`).join(', ')}`;
    case 'vaga':
      return `Espera uma vaga de ${espera.grupo}`;
    case 'limite_de_uso':
      return 'Parou pelo limite de uso da conta; recomeça sozinha';
    case 'maquina':
      return `Problema da máquina: ${espera.motivo}`;
  }
}

export function itemDaFila(item: ItemDaFila, indice: number): ItemDaFilaVisto {
  return { titulo: `#${item.issue} ${item.titulo}`, repo: item.repo_alvo, espera: esperaDaFila(item, indice) };
}

// ---- aguardando publicação e terminadas ----

export function itemAguardandoPublicacao(item: AguardandoPublicacao) {
  return { titulo: `#${item.issue} ${item.titulo}`, repo: item.repo_alvo, desde: desdeDe(item.desde) };
}

const INICIO_DO_RESULTADO: Record<Exclude<ResultadoDaTerminada, 'publicada_em_development' | 'interrompida'>, string> = {
  precisa_do_dono: 'Parou',
  devolvida_para_pronta: 'Voltou para Pronta',
  recusada: 'Recusada',
};

function textoDoResultado(t: Terminada): string {
  if (t.resultado === 'publicada_em_development') return 'Publicada em development';
  if (t.resultado === 'interrompida') return 'Interrompida: a execução parou sem terminar';
  const inicio = INICIO_DO_RESULTADO[t.resultado];
  return t.motivo ? `${inicio}: ${t.motivo}` : inicio;
}

export function terminada(t: Terminada) {
  return {
    titulo: `#${t.issue} ${t.titulo}`,
    repo: t.repo_alvo,
    hora: horaDeBrasilia(t.fim),
    resultado: textoDoResultado(t),
    custo: formatarDinheiro(t.custo_usd),
  };
}

// ---- máquina ----

function textoDoDistribuidor(maquina: FotoDaEsteira['maquina']): string {
  switch (maquina.distribuidor) {
    case 'rodando':
      return maquina.n_max === null
        ? 'Distribuidor rodando'
        : `Distribuidor rodando (até ${maquina.n_max} ao mesmo tempo)`;
    case 'esperando':
      return 'Distribuidor esperando a próxima rodada (a cada 5 min)';
    case 'desligado':
      return 'Distribuidor desligado';
    case 'desconhecido':
      return 'Estado do distribuidor desconhecido';
  }
}

export function linhasDaMaquina(foto: FotoDaEsteira) {
  return {
    distribuidor: textoDoDistribuidor(foto.maquina),
    esvaziando: foto.maquina.esvaziando_para
      ? `Esvaziando para se atualizar para ${foto.maquina.esvaziando_para}`
      : null,
    erros: foto.erros.map((erro) =>
      erro.secao === 'github'
        ? `Não li o GitHub: ${erro.motivo}. Quadro de ${foto.github_lido_em ? horaDeBrasilia(foto.github_lido_em) : 'nunca lido'}`
        : `Erro na máquina: ${erro.motivo}`,
    ),
  };
}
