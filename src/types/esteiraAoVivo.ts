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
] as const;
export type TipoDoItemDoDono = (typeof TIPOS_DO_DONO)[number];

export type ResultadoDaTerminada =
  | 'publicada_em_development'
  | 'precisa_do_dono'
  | 'devolvida_para_pronta'
  | 'recusada'
  | 'interrompida';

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
}

export interface AguardandoPublicacao {
  issue: number;
  titulo: string;
  repo_alvo: string | null;
  desde: string | null;
}

export interface ErroDaMaquina {
  secao: SecaoDoErro;
  motivo: string;
}

export interface MaquinaDaEsteira {
  distribuidor: EstadoDoDistribuidor;
  n_max: number | null;
  esvaziando_para: string | null;
}

export interface FotoDaEsteira {
  github_lido_em: string | null;
  maquina: MaquinaDaEsteira;
  execucoes: ExecucaoViva[];
  terminadas: Terminada[];
  fila: ItemDaFila[];
  esperando_o_dono: ItemDoDono[];
  aguardando_publicacao: AguardandoPublicacao[];
  erros: ErroDaMaquina[];
}

export interface RespostaDaEsteira {
  lido_em: string;
  sinal: SinalDaEsteira;
  gerado_em: string | null;
  idade_s: number | null;
  motivo: string | null;
  esteira: FotoDaEsteira | null;
}
