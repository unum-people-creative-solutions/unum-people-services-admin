// Resposta de GET /admin/dashboard/esteira (door 3 do plano da API, esteira-ao-vivo). O objeto em
// `esteira` é o da máquina (door 2 do plano do workspace) sem `versao` e sem `gerado_em`, que a API
// leva para o topo. Instantes vêm em UTC, `AAAA-MM-DDTHH:MM:SSZ`. Nenhum URL: quem mostra monta o link.

export const SINAIS = ['ao_vivo', 'atrasado', 'sem_sinal', 'nunca', 'ilegivel'] as const;
export type SinalDaEsteira = (typeof SINAIS)[number];

export const ETAPAS = [
  'preparando',
  'checks',
  'construcao',
  'provas',
  'verifier',
  'correcao',
  'arbitro',
  'pr',
  'judge',
  'publicacao',
] as const;
export type EtapaDaEsteira = (typeof ETAPAS)[number];

export const PAPEIS_DA_SESSAO = ['checks', 'construcao', 'correcao', 'verifier', 'judge', 'arbitro'] as const;
export type PapelDaSessao = (typeof PAPEIS_DA_SESSAO)[number];

export const TIPOS_DO_DONO = [
  'precisa_do_dono',
  'mesclar_pr',
  'aprovar_ficha',
  'rodar_instalador',
  'atualizacao_recusada',
  'problema_da_maquina',
  'card_sem_execucao',
  'distribuidor_desligado',
  'publicacao_falhou',
] as const;
export type TipoDoItemDoDono = (typeof TIPOS_DO_DONO)[number];

export type ResultadoDaTerminada =
  | 'publicada_em_development'
  | 'precisa_do_dono'
  | 'devolvida_para_pronta'
  | 'recusada'
  | 'interrompida';

// De onde veio o N que vale: o pedido do painel, o comando local da máquina ou o padrão da máquina.
export type FonteDoN = 'painel' | 'comando' | 'ambiente';

export type EstadoDoDistribuidor = 'rodando' | 'esperando' | 'desligado' | 'desconhecido';

export type TipoDaEspera = 'bloqueio' | 'vaga' | 'limite_de_uso' | 'maquina';

export type SecaoDoErro = 'github' | 'local' | 'systemd';

export interface PrDaEsteira {
  repo: string;
  numero: number;
}

export interface SessaoDaExecucao {
  papel: PapelDaSessao;
  fatia: string | null;
  nivel: string;
  inicio: string;
}

export interface AcaoDaExecucao {
  texto: string;
  em: string;
}

export interface ExecucaoViva {
  issue: number;
  titulo: string;
  repo_alvo: string | null;
  inicio: string;
  etapa: EtapaDaEsteira;
  sessao: SessaoDaExecucao | null;
  acao: AcaoDaExecucao | null;
  custo_usd: number;
  sessoes: number;
  pr: PrDaEsteira | null;
}

export interface Terminada {
  issue: number;
  titulo: string;
  repo_alvo: string | null;
  inicio: string;
  fim: string;
  resultado: ResultadoDaTerminada;
  motivo: string | null;
  custo_usd: number;
  sessoes: number;
  pr: PrDaEsteira | null;
}

export interface EsperaDaFila {
  tipo: TipoDaEspera;
  issues: number[];
  grupo: string | null;
  motivo: string | null;
}

export interface ItemDaFila {
  issue: number;
  titulo: string;
  repo_alvo: string | null;
  ordem: number | null;
  espera: EsperaDaFila | null;
}

export interface ItemDoDono {
  tipo: TipoDoItemDoDono;
  issue: number | null;
  titulo: string | null;
  desde: string | null;
  motivo: string | null;
  pr: PrDaEsteira | null;
  sha: string | null;
  // Onde a execução parou (esteira-em-etapas, door 2 da API). Ausente numa API anterior; null quando a
  // máquina não sabe a etapa. Quem lê trata ausente como null.
  etapa?: EtapaDaEsteira | null;
  // A chave do quadro do repositório da issue (`workspace`, `bio`), como em `fila` e `execucoes`.
  // Ausente numa API ou máquina que ainda não a mandam; quem lê trata ausente como null.
  repo_alvo?: string | null;
}

export interface AguardandoPublicacao {
  issue: number;
  titulo: string;
  repo_alvo: string | null;
  desde: string | null;
  // esteira-status-na-hora (door 2 da API): a ficha aprovada que está publicando. Ausente numa API
  // anterior; quem lê trata ausente como null.
  publicando?: { ficha: number; desde: string } | null;
  // esteira-link-da-ficha (door 2 da API): a ficha de produção que espera a aprovação do dono, e desde
  // quando. Ausente numa API anterior; quem lê trata ausente como null.
  aprovacao?: { ficha: number; desde: string } | null;
  // O que falta para a issue do workspace mesclado se instalar: as issues em execução que seguram a
  // instalação e se a máquina precisa do instalador. Ausente numa API ou máquina anteriores; quem lê
  // trata ausente como null.
  instalacao?: { depois_de: number[]; instalador: boolean } | null;
}

// Issue em Publicada há até 7 dias (esteira-em-etapas, door 2 da API). `desde` é o instante em que o
// card foi para Publicada.
export interface Publicada {
  issue: number;
  titulo: string;
  repo_alvo: string | null;
  desde: string;
}

export interface ErroDaMaquina {
  secao: SecaoDoErro;
  motivo: string;
}

export interface MaquinaDaEsteira {
  distribuidor: EstadoDoDistribuidor;
  n_max: number | null;
  esvaziando_para: string | null;
  // esteira-n-pelo-painel (door 4 da API): de onde veio o `n_max`, quando a máquina o leu e o aviso
  // dela. Ausentes numa API ou máquina anteriores; quem lê trata ausente como null.
  n_fonte?: FonteDoN | null;
  n_lido_em?: string | null;
  n_aviso?: string | null;
}

export interface FotoDaEsteira {
  github_lido_em: string | null;
  maquina: MaquinaDaEsteira;
  execucoes: ExecucaoViva[];
  terminadas: Terminada[];
  fila: ItemDaFila[];
  esperando_o_dono: ItemDoDono[];
  aguardando_publicacao: AguardandoPublicacao[];
  // Ausente numa API anterior ao door 2: quem lê trata como lista vazia.
  publicadas?: Publicada[];
  erros: ErroDaMaquina[];
}

// O N que o painel pediu (door 5 da API), com a hora do pedido em UTC.
export interface PedidoDeN {
  n: number;
  em: string;
}

export interface RespostaDaEsteira {
  lido_em: string;
  sinal: SinalDaEsteira;
  gerado_em: string | null;
  idade_s: number | null;
  motivo: string | null;
  // Ausente numa API anterior ao plano esteira-n-pelo-painel: quem lê trata como null.
  n_pedido?: PedidoDeN | null;
  esteira: FotoDaEsteira | null;
}
