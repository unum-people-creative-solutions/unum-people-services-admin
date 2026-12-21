import { ApiError } from '@/lib/apiError';
import { horaDeBrasilia } from '@/lib/esteiraAoVivo';
import type { FonteDoN, MaquinaDaEsteira, PedidoDeN } from '@/types/esteiraAoVivo';

// esteira-n-pelo-painel S1: o que a seção Máquina diz do N de issues ao mesmo tempo. Funções puras;
// a página só monta o que elas devolvem.

const FONTE: Record<FonteDoN, string> = {
  painel: 'pedido pelo painel',
  comando: 'comando local na máquina',
  ambiente: 'padrão da máquina',
};

// Os instantes vêm em segundos: a máquina leu o pedido quando `n_lido_em` é igual ou depois de `em`.
function leuDepoisDe(lidoEm: string | null | undefined, pedidoEm: string): boolean {
  if (!lidoEm) return false;
  return Date.parse(lidoEm) >= Date.parse(pedidoEm);
}

function linhaDoMaquina(maquina: MaquinaDaEsteira): string {
  if (maquina.n_max === null) return 'Issues ao mesmo tempo: a máquina ainda não informou';
  const fonte = maquina.n_fonte ? FONTE[maquina.n_fonte] : undefined;
  const lido = maquina.n_lido_em ? ` · lido às ${horaDeBrasilia(maquina.n_lido_em)}` : '';
  return `Issues ao mesmo tempo: ${maquina.n_max}${fonte ? ` (${fonte})` : ''}${lido}`;
}

// As linhas do N, na ordem da tabela "Os estados do N": o que vale, o pedido pendente ou o comando
// local mais recente, e o aviso da máquina.
export function textosDoN(pedido: PedidoDeN | null | undefined, maquina: MaquinaDaEsteira): string[] {
  const linhas = [linhaDoMaquina(maquina)];
  if (pedido) {
    if (!leuDepoisDe(maquina.n_lido_em, pedido.em)) {
      linhas.push(`Pedido: ${pedido.n} (vale na próxima volta)`);
    } else if (maquina.n_fonte === 'comando' && maquina.n_max !== null) {
      linhas.push(`Pedido do painel: ${pedido.n}. Vale o comando local, que é mais recente.`);
    }
  }
  if (maquina.n_aviso) linhas.push(`Aviso da máquina: ${maquina.n_aviso}`);
  return linhas;
}

// O que dizer quando o PUT falha: 400 e 403 têm texto próprio; 502, outro status ou falha de rede
// pedem para tentar de novo.
export function textoDoErroDoN(erro: unknown, n: number): string {
  if (erro instanceof ApiError) {
    if (erro.status === 400) return 'O número vai de 1 a 5.';
    if (erro.status === 403) return 'Só o operador da plataforma muda o número.';
  }
  return `Não consegui salvar o pedido de ${n}. Tente de novo.`;
}
