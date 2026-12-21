import {
  SEM_ACAO_NOVA_S,
  desdeDe,
  diaDeBrasilia,
  esperaDaFila,
  formatarDinheiro,
  formatarTempo,
  itemDoDono,
  linkDoPr,
  rotuloDaEtapa,
  rotuloDoPapel,
  segundosDoCampo,
  tempoDoCampo,
  type LinkDaEsteira,
  type Relogio,
} from '@/lib/esteiraAoVivo';
import type {
  EtapaDaEsteira,
  ExecucaoViva,
  FotoDaEsteira,
  ItemDaFila,
  ItemDoDono,
  Publicada,
  AguardandoPublicacao,
} from '@/types/esteiraAoVivo';

// esteira-em-etapas S1: o que o dono lê no trilho de 6 etapas. Tudo aqui é função pura: a página só
// monta o que estas funções devolvem. O tempo parte do `lido_em` da API, como em esteiraAoVivo.

export const ETAPAS_DO_TRILHO = ['fila', 'construindo', 'conferindo', 'revisao', 'development', 'publicado'] as const;
export type EtapaDoTrilho = (typeof ETAPAS_DO_TRILHO)[number];

export const NOMES_DAS_ETAPAS: Record<EtapaDoTrilho, string> = {
  fila: 'Fila',
  construindo: 'Construindo',
  conferindo: 'Conferindo',
  revisao: 'Revisão',
  development: 'Development',
  publicado: 'Publicado',
};

// Os rótulos curtos da legenda: os 6 nomes por extenso não cabem em 390 px.
export const ROTULOS_DA_LEGENDA: Record<EtapaDoTrilho, string> = {
  fila: 'Fila',
  construindo: 'Constr',
  conferindo: 'Conf',
  revisao: 'Rev',
  development: 'Dev',
  publicado: 'Publicado',
};

export type EstadoDaBolinha = 'feita' | 'agora' | 'parou' | 'futura';

export interface Bolinha {
  etapa: EtapaDoTrilho;
  estado: EstadoDaBolinha;
  // O nome acessível: `<etapa>: feita`, `agora`, `parou aqui` ou `ainda não`.
  nome: string;
}

export type OrigemDaLinha = 'execucoes' | 'esperando_o_dono' | 'fila' | 'aguardando_publicacao' | 'publicadas';

export interface LinhaDoTrilho {
  issue: number;
  repo: string | null;
  titulo: string;
  origem: OrigemDaLinha;
  etapa: EtapaDoTrilho;
  bolinhas: Bolinha[];
  // As linhas de texto à direita do trilho; a 1ª é a que a prévia do dono mostra.
  detalhe: string[];
  // O destaque "Sem ação nova há <tempo>", só de sessão aberta.
  semAcaoNova: string | null;
  // `Abrir o PR`, na linha de `mesclar_pr`; `Aprovar a ficha`, na de `aguardando_publicacao` que espera a
  // aprovação do dono.
  link: LinkDaEsteira | null;
}

export interface EsteiraEmEtapas {
  linhas: LinhaDoTrilho[];
  // O número do título `Issues por etapa (<k>)`: as linhas todas, inclusive as publicadas escondidas.
  total: number;
}

// Quantas publicadas a tela mostra antes de o dono pedir todas.
export const PUBLICADAS_A_VISTA = 10;

// ---- as 6 etapas ----

const ETAPA_DO_TRILHO_DE: Record<EtapaDaEsteira, EtapaDoTrilho> = {
  preparando: 'construindo',
  checks: 'construindo',
  construcao: 'construindo',
  provas: 'conferindo',
  verifier: 'conferindo',
  correcao: 'conferindo',
  arbitro: 'conferindo',
  pr: 'revisao',
  judge: 'revisao',
  publicacao: 'development',
};

// null quando a máquina não disse a etapa, ou disse uma que esta tela não conhece (a máquina se
// atualiza fora do deploy do admin).
function etapaDoTrilho(etapa: string | null | undefined): EtapaDoTrilho | null {
  if (!etapa || !Object.hasOwn(ETAPA_DO_TRILHO_DE, etapa)) return null;
  return ETAPA_DO_TRILHO_DE[etapa as EtapaDaEsteira];
}

const NOME_DO_ESTADO: Record<EstadoDaBolinha, string> = {
  feita: 'feita',
  agora: 'agora',
  parou: 'parou aqui',
  futura: 'ainda não',
};

// As bolinhas antes da etapa ficam `feita`, a da etapa leva o `estado` e as depois ficam `futura`.
export function bolinhasDaEtapa(etapa: EtapaDoTrilho, estado: Exclude<EstadoDaBolinha, 'futura'>): Bolinha[] {
  const posicao = ETAPAS_DO_TRILHO.indexOf(etapa);
  return ETAPAS_DO_TRILHO.map((daBolinha, i) => {
    const estadoDela: EstadoDaBolinha = i < posicao ? 'feita' : i === posicao ? estado : 'futura';
    return { etapa: daBolinha, estado: estadoDela, nome: `${NOMES_DAS_ETAPAS[daBolinha]}: ${NOME_DO_ESTADO[estadoDela]}` };
  });
}

// ---- uma linha por origem ----

type Comum = Pick<LinhaDoTrilho, 'issue' | 'repo' | 'titulo' | 'origem'>;

function linha(
  comum: Comum,
  etapa: EtapaDoTrilho,
  estado: Exclude<EstadoDaBolinha, 'futura'>,
  detalhe: string[],
  resto: Partial<Pick<LinhaDoTrilho, 'semAcaoNova' | 'link'>> = {},
): LinhaDoTrilho {
  return { ...comum, etapa, bolinhas: bolinhasDaEtapa(etapa, estado), detalhe, semAcaoNova: null, link: null, ...resto };
}

function custoDaExecucao(execucao: ExecucaoViva): string {
  const sessoes = `${execucao.sessoes} ${execucao.sessoes === 1 ? 'sessão terminada' : 'sessões terminadas'}`;
  return `${formatarDinheiro(execucao.custo_usd)} em ${sessoes}`;
}

function linhaDeExecucao(execucao: ExecucaoViva, relogio: Relogio): LinhaDoTrilho {
  const comum: Comum = { issue: execucao.issue, repo: execucao.repo_alvo, titulo: execucao.titulo, origem: 'execucoes' };
  // Uma etapa que a tela não conhece cai em Construindo: a linha aparece, com o valor cru no detalhe.
  const etapa = etapaDoTrilho(execucao.etapa) ?? 'construindo';
  const { sessao, acao } = execucao;
  if (!sessao) {
    const detalhe = [`${rotuloDaEtapa(execucao.etapa)} · ${tempoDoCampo(acao ? acao.em : execucao.inicio, relogio)}`];
    if (acao) detalhe.push(acao.texto);
    detalhe.push(custoDaExecucao(execucao));
    return linha(comum, etapa, 'agora', detalhe);
  }
  const detalhe = [`${rotuloDoPapel(sessao.papel)}${sessao.fatia ? ` ${sessao.fatia}` : ''} · ${tempoDoCampo(sessao.inicio, relogio)}`];
  if (acao) detalhe.push(`${acao.texto} · há ${tempoDoCampo(acao.em, relogio)}`);
  detalhe.push(`${sessao.nivel} · ${custoDaExecucao(execucao)}`);
  // Conta a última ação; sem ação, o início da sessão.
  const parado = segundosDoCampo(acao ? acao.em : sessao.inicio, relogio);
  const semAcaoNova = parado !== null && parado >= SEM_ACAO_NOVA_S ? `Sem ação nova há ${formatarTempo(parado)}` : null;
  return linha(comum, etapa, 'agora', detalhe, { semAcaoNova });
}

// Os itens do dono que não são uma issue andando pelas etapas: nunca viram linha, mesmo com `issue`.
const TIPOS_SEM_LINHA: ReadonlySet<string> = new Set([
  'aprovar_ficha',
  'rodar_instalador',
  'atualizacao_recusada',
  'distribuidor_desligado',
  'publicacao_falhou',
]);

function linhaDoDono(item: ItemDoDono, issue: number): LinhaDoTrilho {
  const comum: Comum = { issue, repo: item.repo_alvo ?? null, titulo: item.titulo ?? '', origem: 'esperando_o_dono' };
  const visto = itemDoDono(item);
  const motivo = visto.motivo ? [visto.motivo] : [];
  switch (item.tipo) {
    case 'problema_da_maquina':
      return linha(comum, 'fila', 'parou', ['parou: problema da máquina', ...motivo]);
    case 'card_sem_execucao': {
      const etapa = item.motivo === 'PR aberto' ? 'revisao' : 'construindo';
      const quando = item.motivo ? ` (${item.motivo})` : '';
      return linha(comum, etapa, 'parou', [`parou: sem execução na máquina${quando}`]);
    }
    default: {
      // `precisa_do_dono`, `mesclar_pr` e um tipo novo da máquina. Sem etapa conhecida, o ✖ vai para a
      // primeira etapa que a esteira sabe que a issue alcançou: Fila, ou Revisão quando há PR a mesclar.
      const etapa = etapaDoTrilho(item.etapa) ?? (item.tipo === 'mesclar_pr' ? 'revisao' : 'fila');
      const onde = item.etapa ? `parou: ${rotuloDaEtapa(item.etapa)}` : 'parou';
      return linha(comum, etapa, 'parou', [onde, ...motivo], { link: item.tipo === 'mesclar_pr' ? visto.link : null });
    }
  }
}

function linhaDaFila(item: ItemDaFila, indice: number): LinhaDoTrilho {
  const comum: Comum = { issue: item.issue, repo: item.repo_alvo, titulo: item.titulo, origem: 'fila' };
  return linha(comum, 'fila', 'agora', [esperaDaFila(item, indice)]);
}

// "a #469", "a #469 e a #470", "a #469, a #470 e a #471"
function listaDeIssues(issues: number[]): string {
  const todas = issues.map((n) => `a #${n}`);
  if (todas.length < 2) return todas.join('');
  return `${todas.slice(0, -1).join(', ')} e ${todas[todas.length - 1]}`;
}

// O "Instala quando…" da issue do workspace já mesclada, a partir do que a máquina disse que falta.
function textoDaInstalacao(instalacao: AguardandoPublicacao['instalacao']): string {
  if (!instalacao) return 'Mesclado: instala quando a máquina estiver livre';
  if (instalacao.instalador) return 'Precisa do instalador: veja em Esperando você';
  const { depois_de: antes } = instalacao;
  if (antes.length === 0) return 'Instala na próxima volta da máquina';
  return `Instala quando ${listaDeIssues(antes)} ${antes.length === 1 ? 'terminar' : 'terminarem'}`;
}

function linhaAguardando(item: AguardandoPublicacao): LinhaDoTrilho {
  const comum: Comum = { issue: item.issue, repo: item.repo_alvo, titulo: item.titulo, origem: 'aguardando_publicacao' };
  if (item.repo_alvo === 'workspace') return linha(comum, 'publicado', 'agora', [textoDaInstalacao(item.instalacao)]);
  if (item.publicando) {
    const desde = desdeDe(item.publicando.desde);
    return linha(comum, 'publicado', 'agora', ['Publicando…', `Ficha #${item.publicando.ficha}`, ...(desde ? [desde] : [])]);
  }
  if (item.aprovacao) {
    const desde = desdeDe(item.aprovacao.desde);
    // O repositório é sempre o do workspace, onde vive a ficha: nunca uma URL que veio na resposta.
    const link = { texto: 'Aprovar a ficha', href: linkDoPr({ repo: 'unum-people-workspace', numero: item.aprovacao.ficha }) };
    const detalhe = ['esperando sua aprovação', `Ficha #${item.aprovacao.ficha}`, ...(desde ? [desde] : [])];
    return linha(comum, 'development', 'agora', detalhe, { link });
  }
  const desde = desdeDe(item.desde);
  return linha(comum, 'development', 'agora', desde ? ['aguardando ficha', desde] : ['aguardando ficha']);
}

function linhaPublicada(item: Publicada): LinhaDoTrilho {
  const comum: Comum = { issue: item.issue, repo: item.repo_alvo, titulo: item.titulo, origem: 'publicadas' };
  return linha(comum, 'publicado', 'feita', [`Publicado ${diaDeBrasilia(item.desde)}`]);
}

// ---- a foto inteira ----

// Uma linha por issue, da primeira lista em que ela aparece, na ordem: execucoes, esperando_o_dono,
// fila, aguardando_publicacao, publicadas. Dentro de cada lista vale a ordem recebida.
export function esteiraEmEtapas(foto: FotoDaEsteira, relogio: Relogio): EsteiraEmEtapas {
  const linhas: LinhaDoTrilho[] = [];
  const vistas = new Set<number>();
  const juntar = (issue: number, fazer: () => LinhaDoTrilho) => {
    if (vistas.has(issue)) return;
    vistas.add(issue);
    linhas.push(fazer());
  };

  for (const execucao of foto.execucoes) juntar(execucao.issue, () => linhaDeExecucao(execucao, relogio));
  for (const item of foto.esperando_o_dono) {
    if (item.issue === null || TIPOS_SEM_LINHA.has(item.tipo)) continue;
    const issue = item.issue;
    juntar(issue, () => linhaDoDono(item, issue));
  }
  // O "Próxima a começar" é do primeiro card que sobra da fila: um card que já roda não é o próximo.
  let daFila = 0;
  for (const item of foto.fila) juntar(item.issue, () => linhaDaFila(item, daFila++));
  for (const item of foto.aguardando_publicacao) juntar(item.issue, () => linhaAguardando(item));
  // A API anterior ao door 2 não manda `publicadas`: vale lista vazia.
  for (const item of foto.publicadas ?? []) juntar(item.issue, () => linhaPublicada(item));

  return { linhas, total: linhas.length };
}

export function contarPublicadas(linhas: LinhaDoTrilho[]): number {
  return linhas.filter((l) => l.origem === 'publicadas').length;
}

// As linhas que a tela mostra: com `todas` falso, só as 10 publicadas mais recentes (a lista chega da
// mais recente para a mais antiga).
export function aVista(linhas: LinhaDoTrilho[], todas: boolean): LinhaDoTrilho[] {
  if (todas) return linhas;
  let publicadas = 0;
  return linhas.filter((l) => l.origem !== 'publicadas' || ++publicadas <= PUBLICADAS_A_VISTA);
}
