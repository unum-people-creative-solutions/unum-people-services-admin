import { linkDaIssue } from '@/lib/esteiraAoVivo';
import {
  ETAPAS_DO_TRILHO,
  PUBLICADAS_A_VISTA,
  ROTULOS_DA_LEGENDA,
  type EstadoDaBolinha,
  type LinhaDoTrilho,
} from '@/lib/esteiraEmEtapas';
import { cn } from '@/lib/utils';
import { LinkExterno, Repo, TEXTO } from './PecasDaEsteira';

// esteira-em-etapas S1: uma linha por issue, com o trilho das 6 etapas. As regras (etapa, estado das
// bolinhas, detalhe) vêm prontas de lib/esteiraEmEtapas; aqui só se desenha.

// Abaixo de 768 px a linha empilha em três partes. De 768 px para cima ela é uma faixa só: a issue e o
// título, o trilho, o detalhe. A legenda usa o mesmo molde, para cada rótulo ficar sob a sua coluna.
const MOLDE = 'md:grid md:grid-cols-[minmax(0,12rem)_minmax(15rem,20rem)_minmax(0,1fr)] md:items-center md:gap-4';

const GLIFO: Record<EstadoDaBolinha, string> = { feita: '●', agora: '◉', parou: '✖', futura: '○' };
const COR: Record<EstadoDaBolinha, string> = {
  feita: 'text-primary-700',
  agora: 'text-primary-700 font-bold',
  parou: 'text-red-600 font-bold',
  futura: 'text-slate-400',
};

function Trilho({ linha }: { linha: LinhaDoTrilho }) {
  const { bolinhas } = linha;
  return (
    <div role="group" aria-label={`Etapas de #${linha.issue}`} className="grid min-w-0 grid-cols-6">
      {bolinhas.map((bolinha, i) => (
        <div key={bolinha.etapa} className="relative flex h-7 items-center justify-center">
          {/* O traço que liga a bolinha à anterior e à seguinte: cheio até onde a issue já andou. */}
          {i > 0 && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute top-1/2 right-1/2 left-0 h-0.5 -translate-y-1/2',
                bolinhas[i - 1].estado === 'feita' ? 'bg-primary-500' : 'bg-slate-200',
              )}
            />
          )}
          {i < bolinhas.length - 1 && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute top-1/2 right-0 left-1/2 h-0.5 -translate-y-1/2',
                bolinha.estado === 'feita' ? 'bg-primary-500' : 'bg-slate-200',
              )}
            />
          )}
          <span
            role="img"
            aria-label={bolinha.nome}
            data-estado={bolinha.estado}
            className={cn(
              'relative z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white text-base leading-none',
              COR[bolinha.estado],
            )}
          >
            {GLIFO[bolinha.estado]}
          </span>
        </div>
      ))}
    </div>
  );
}

function Linha({ linha }: { linha: LinhaDoTrilho }) {
  const parou = linha.bolinhas.some((b) => b.estado === 'parou');
  const [primeira, ...demais] = linha.detalhe;
  return (
    <li className={cn('min-w-0 space-y-2 border-t border-slate-100 py-3 first:border-t-0 md:space-y-0', MOLDE)}>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <LinkExterno link={{ texto: `#${linha.issue}`, href: linkDaIssue(linha.issue) }} />
          <Repo nome={linha.repo} />
        </div>
        {linha.titulo && <p className={cn('text-xs text-slate-600', TEXTO)}>{linha.titulo}</p>}
      </div>
      <Trilho linha={linha} />
      <div className="min-w-0 space-y-0.5 text-sm">
        <p className={cn('font-semibold', parou ? 'text-red-700' : 'text-slate-900', TEXTO)}>{primeira}</p>
        {demais.map((texto, i) => (
          <p key={i} className={cn('text-slate-600', TEXTO)}>
            {texto}
          </p>
        ))}
        {linha.semAcaoNova && (
          <p className="rounded-md bg-amber-100 px-2 py-1 font-semibold text-amber-900">{linha.semAcaoNova}</p>
        )}
        {linha.link && <LinkExterno link={linha.link} />}
      </div>
    </li>
  );
}

function Legenda() {
  return (
    <div className={cn('mt-1 border-t border-slate-100 pt-2', MOLDE)}>
      <div className="hidden md:block" />
      <div role="group" aria-label="Legenda das etapas" className="grid min-w-0 grid-cols-6 text-center text-[10px] leading-4 text-slate-500 sm:text-xs">
        {ETAPAS_DO_TRILHO.map((etapa) => (
          <span key={etapa} className="whitespace-nowrap">
            {ROTULOS_DA_LEGENDA[etapa]}
          </span>
        ))}
      </div>
    </div>
  );
}

interface Props {
  // As linhas que a tela mostra: as publicadas além das 10 mais recentes já ficaram de fora.
  linhas: LinhaDoTrilho[];
  // As publicadas todas, à vista ou não.
  totalDePublicadas: number;
  todasAsPublicadas: boolean;
  onAlternar: () => void;
}

export function TrilhoDasIssues({ linhas, totalDePublicadas, todasAsPublicadas, onAlternar }: Props) {
  if (linhas.length === 0) {
    return <p className="text-sm text-slate-500">Nenhuma issue na esteira agora nem publicada nos últimos 7 dias.</p>;
  }
  return (
    <div>
      <ul>
        {linhas.map((linha) => (
          <Linha key={linha.issue} linha={linha} />
        ))}
      </ul>
      <Legenda />
      {totalDePublicadas > PUBLICADAS_A_VISTA && (
        <button
          type="button"
          onClick={onAlternar}
          className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-primary-700 hover:bg-slate-50"
        >
          {todasAsPublicadas ? `Mostrar só as ${PUBLICADAS_A_VISTA} mais recentes` : `Mostrar as ${totalDePublicadas} publicadas`}
        </button>
      )}
    </div>
  );
}
