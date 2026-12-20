'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErroDaSecao, EsqueletoDaSecao } from '@/components/jornada/EstadoDaSecao';
import { ApiError } from '@/lib/apiError';
import {
  execucaoViva,
  faixaDoSinal,
  horaComSegundos,
  itemAguardandoPublicacao,
  itemDaFila,
  itemDoDono,
  linhasDaMaquina,
  terminada,
  type LinkDaEsteira,
} from '@/lib/esteiraAoVivo';
import { cn } from '@/lib/utils';
import { esteiraService } from '@/services/esteiraService';
import type { FotoDaEsteira, RespostaDaEsteira, SinalDaEsteira } from '@/types/esteiraAoVivo';

// esteira-ao-vivo S1: o que roda agora e o que espera pelo dono, no PC e no celular. Os textos, os
// tempos e os links vêm de lib/esteiraAoVivo; esta página só os monta e cuida da consulta.

const INTERVALO_MS = 15_000;

const ehProibido = (erro: unknown) => erro instanceof ApiError && erro.status === 403;

const COR_DA_FAIXA: Record<SinalDaEsteira, string> = {
  ao_vivo: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  atrasado: 'border-amber-200 bg-amber-50 text-amber-800',
  sem_sinal: 'border-slate-200 bg-slate-100 text-slate-700',
  nunca: 'border-slate-200 bg-slate-100 text-slate-700',
  ilegivel: 'border-red-200 bg-red-50 text-red-800',
};

const TEXTO = 'wrap-anywhere';

function LinkExterno({ link }: { link: LinkDaEsteira }) {
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-sm font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-900"
    >
      {link.texto}
    </a>
  );
}

function Secao({ titulo, apagado, children }: { titulo: string; apagado: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      data-apagado={apagado ? 'true' : undefined}
      className={cn('min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6', apagado && 'opacity-60')}
    >
      <h2 id={id} className="text-lg font-bold text-slate-900">
        {titulo}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Lista({ vazia, children }: { vazia: string | null; children: ReactNode }) {
  if (vazia) return <p className="text-sm text-slate-500">{vazia}</p>;
  return <ul className="space-y-3">{children}</ul>;
}

const CARTAO = 'min-w-0 space-y-1 rounded-xl border border-slate-200 p-3';
const MIUDO = 'flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500';

function Repo({ nome }: { nome: string | null }) {
  return nome ? <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{nome}</span> : null;
}

function EsperandoVoce({ foto, apagado }: { foto: FotoDaEsteira; apagado: boolean }) {
  const itens = foto.esperando_o_dono;
  return (
    <Secao titulo={`Esperando você (${itens.length})`} apagado={apagado}>
      <Lista vazia={itens.length === 0 ? 'Nada esperando você.' : null}>
        {itens.map((item, i) => {
          const visto = itemDoDono(item);
          return (
            <li key={i} className={CARTAO}>
              <p className={cn('font-semibold text-slate-900', TEXTO)}>{visto.titulo}</p>
              {visto.desde && <p className="text-xs text-slate-500">{visto.desde}</p>}
              {visto.motivo && <p className={cn('text-sm text-slate-700', TEXTO)}>{visto.motivo}</p>}
              <p className={cn('text-sm text-slate-700', TEXTO)}>{visto.acao}</p>
              {visto.comando && (
                <pre className="select-all whitespace-pre-wrap break-all rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
                  {visto.comando}
                </pre>
              )}
              {visto.link && <LinkExterno link={visto.link} />}
            </li>
          );
        })}
      </Lista>
    </Secao>
  );
}

function RodandoAgora({ foto, resposta, desdeAChegadaS, apagado }: Contexto) {
  const relogio = { lidoEm: resposta.lido_em, desdeAChegadaS };
  const execucoes = foto.execucoes;
  return (
    <Secao titulo={`Rodando agora (${execucoes.length})`} apagado={apagado}>
      <Lista vazia={execucoes.length === 0 ? 'Nada rodando agora.' : null}>
        {execucoes.map((execucao) => {
          const visto = execucaoViva(execucao, relogio);
          return (
            <li key={execucao.issue} className={CARTAO}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className={cn('font-semibold text-slate-900', TEXTO)}>{visto.titulo}</p>
                <Repo nome={visto.repo} />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700">{visto.etapa}</span>
                {visto.sessao && <span className={cn('text-slate-700', TEXTO)}>{visto.sessao}</span>}
              </div>
              <div className={MIUDO}>
                <span>{visto.naExecucao}</span>
                {visto.sessaoHa && <span>{visto.sessaoHa}</span>}
                <span>{visto.custo}</span>
              </div>
              {visto.acao && (
                <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className={cn('text-slate-800', TEXTO)}>{visto.acao.texto}</span>
                  <span className="text-slate-500">{visto.acao.ha}</span>
                </div>
              )}
              {visto.semAcaoNova && (
                <p className="rounded-md bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-900">{visto.semAcaoNova}</p>
              )}
            </li>
          );
        })}
      </Lista>
    </Secao>
  );
}

function NaFila({ foto, apagado }: { foto: FotoDaEsteira; apagado: boolean }) {
  const fila = foto.fila;
  return (
    <Secao titulo={`Na fila (${fila.length})`} apagado={apagado}>
      <Lista vazia={fila.length === 0 ? 'Fila vazia.' : null}>
        {fila.map((card, indice) => {
          const visto = itemDaFila(card, indice);
          return (
            <li key={card.issue} className={CARTAO}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className={cn('font-semibold text-slate-900', TEXTO)}>{visto.titulo}</p>
                <Repo nome={visto.repo} />
              </div>
              <p className={cn('text-sm text-slate-600', TEXTO)}>{visto.espera}</p>
            </li>
          );
        })}
      </Lista>
    </Secao>
  );
}

function AguardandoPublicacao({ foto, apagado }: { foto: FotoDaEsteira; apagado: boolean }) {
  const itens = foto.aguardando_publicacao;
  return (
    <Secao titulo={`Aguardando publicação (${itens.length})`} apagado={apagado}>
      <Lista vazia={itens.length === 0 ? 'Nada aguardando publicação.' : null}>
        {itens.map((item) => {
          const visto = itemAguardandoPublicacao(item);
          return (
            <li key={item.issue} className={CARTAO}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className={cn('font-semibold text-slate-900', TEXTO)}>{visto.titulo}</p>
                <Repo nome={visto.repo} />
              </div>
              {visto.desde && <p className="text-sm text-slate-500">{visto.desde}</p>}
            </li>
          );
        })}
      </Lista>
    </Secao>
  );
}

function Terminadas({ foto, apagado }: { foto: FotoDaEsteira; apagado: boolean }) {
  const itens = foto.terminadas;
  return (
    <Secao titulo={`Terminadas nas últimas 24 h (${itens.length})`} apagado={apagado}>
      <Lista vazia={itens.length === 0 ? 'Nada terminou nas últimas 24 h.' : null}>
        {itens.map((item) => {
          const visto = terminada(item);
          return (
            <li key={`${item.issue}-${item.fim}`} className={CARTAO}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className={cn('font-semibold text-slate-900', TEXTO)}>{visto.titulo}</p>
                <Repo nome={visto.repo} />
              </div>
              <div className={MIUDO}>
                <span>{visto.hora}</span>
                <span className={TEXTO}>{visto.resultado}</span>
                <span>{visto.custo}</span>
              </div>
            </li>
          );
        })}
      </Lista>
    </Secao>
  );
}

function Maquina({ foto, apagado }: { foto: FotoDaEsteira; apagado: boolean }) {
  const linhas = linhasDaMaquina(foto);
  return (
    <Secao titulo="Máquina" apagado={apagado}>
      <ul className="space-y-1 text-sm text-slate-700">
        <li className={TEXTO}>{linhas.distribuidor}</li>
        {linhas.esvaziando && <li className={TEXTO}>{linhas.esvaziando}</li>}
        {linhas.erros.map((erro, i) => (
          <li key={i} className={cn('text-red-700', TEXTO)}>
            {erro}
          </li>
        ))}
      </ul>
    </Secao>
  );
}

interface Contexto {
  foto: FotoDaEsteira;
  resposta: RespostaDaEsteira;
  desdeAChegadaS: number;
  apagado: boolean;
}

export default function EsteiraPage() {
  const consulta = useQuery({
    queryKey: ['esteira-ao-vivo'],
    queryFn: esteiraService.aoVivo,
    // A tela consulta a cada 15 s com a aba visível e mais uma vez ao voltar a ela. Sem 403: quem
    // não é o operador não ganha nada de consultar de novo.
    refetchInterval: (query) => (ehProibido(query.state.error) ? false : INTERVALO_MS),
    refetchOnWindowFocus: (query) => !ehProibido(query.state.error),
    staleTime: 0,
    retry: false,
  });

  // O relógio de 1 s só redesenha os tempos; não consulta nada.
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const resposta = consulta.data;
  const proibido = ehProibido(consulta.error);
  // Segundos desde que a resposta chegou: uma diferença de relógios do mesmo aparelho, então a data
  // errada de um celular não entra na conta (a idade parte do `lido_em` da API).
  const desdeAChegadaS = Math.max(0, (agora - consulta.dataUpdatedAt) / 1000);

  let corpo: ReactNode;
  if (proibido) {
    corpo = (
      <p role="alert" className="rounded-lg border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-700">
        Só o operador da plataforma vê a esteira.
      </p>
    );
  } else if (!resposta) {
    corpo = consulta.isError ? (
      <ErroDaSecao mensagem="Não consegui ler a esteira." onTentar={() => void consulta.refetch()} />
    ) : (
      <div role="status" aria-label="Carregando a esteira">
        <EsqueletoDaSecao linhas={8} />
      </div>
    );
  } else {
    const faixa = faixaDoSinal(resposta, desdeAChegadaS);
    const foto = faixa.mostraSecoes ? resposta.esteira : null;
    const contexto = foto && { foto, resposta, desdeAChegadaS, apagado: faixa.apagado };
    corpo = (
      <>
        <p
          data-sinal={resposta.sinal}
          className={cn('rounded-lg border px-4 py-3 text-sm font-medium', COR_DA_FAIXA[resposta.sinal], TEXTO)}
        >
          {faixa.texto}
        </p>
        {consulta.isError && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
            {`Falha ao atualizar às ${horaComSegundos(consulta.errorUpdatedAt)}; tento de novo em 15 s.`}
          </p>
        )}
        {contexto && (
          <>
            <EsperandoVoce foto={contexto.foto} apagado={contexto.apagado} />
            <RodandoAgora {...contexto} />
            <NaFila foto={contexto.foto} apagado={contexto.apagado} />
            <AguardandoPublicacao foto={contexto.foto} apagado={contexto.apagado} />
            <Terminadas foto={contexto.foto} apagado={contexto.apagado} />
            <Maquina foto={contexto.foto} apagado={contexto.apagado} />
          </>
        )}
      </>
    );
  }

  return (
    <div className="min-w-0 p-4 pt-16 lg:p-8">
      <div className="mx-auto flex max-w-4xl min-w-0 flex-col gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Esteira</h1>
        {corpo}
      </div>
    </div>
  );
}
