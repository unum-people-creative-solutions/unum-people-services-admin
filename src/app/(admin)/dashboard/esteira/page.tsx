'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErroDaSecao, EsqueletoDaSecao } from '@/components/jornada/EstadoDaSecao';
import { ApiError } from '@/lib/apiError';
import { LinkExterno, Repo, TEXTO } from '@/components/esteira/PecasDaEsteira';
import { TrilhoDasIssues } from '@/components/esteira/TrilhoDasIssues';
import { faixaDoSinal, horaComSegundos, itemDoDono, linhasDaMaquina, terminada } from '@/lib/esteiraAoVivo';
import { aVista, contarPublicadas, esteiraEmEtapas } from '@/lib/esteiraEmEtapas';
import { textoDoErroDoN, textosDoN } from '@/lib/esteiraN';
import { cn } from '@/lib/utils';
import { esteiraService } from '@/services/esteiraService';
import type { FotoDaEsteira, PedidoDeN, RespostaDaEsteira, SinalDaEsteira } from '@/types/esteiraAoVivo';

// esteira-ao-vivo S1 e esteira-em-etapas S1: cada issue num trilho de 6 etapas e o que espera pelo
// dono, no PC e no celular. Os textos, os tempos e os links vêm de lib/esteiraAoVivo e de
// lib/esteiraEmEtapas; esta página só os monta e cuida da consulta.

const INTERVALO_MS = 15_000;
const CHAVE_DA_CONSULTA = ['esteira-ao-vivo'];
// A faixa do seletor de N (esteira-n-pelo-painel): o operador escolhe de 1 a 5.
const NUMEROS_DO_N = [1, 2, 3, 4, 5] as const;

const ehProibido = (erro: unknown) => erro instanceof ApiError && erro.status === 403;

const COR_DA_FAIXA: Record<SinalDaEsteira, string> = {
  ao_vivo: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  atrasado: 'border-amber-200 bg-amber-50 text-amber-800',
  sem_sinal: 'border-slate-200 bg-slate-100 text-slate-700',
  nunca: 'border-slate-200 bg-slate-100 text-slate-700',
  ilegivel: 'border-red-200 bg-red-50 text-red-800',
};

function Secao({
  titulo,
  apagado,
  acao,
  children,
}: {
  titulo: string;
  apagado: boolean;
  // O que fica no cabeçalho, ao lado do título (o seletor de N da seção Máquina).
  acao?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      data-apagado={apagado ? 'true' : undefined}
      className={cn('min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6', apagado && 'opacity-60')}
    >
      {acao ? (
        <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-2">
          <h2 id={id} className="text-lg font-bold text-slate-900">
            {titulo}
          </h2>
          {acao}
        </div>
      ) : (
        <h2 id={id} className="text-lg font-bold text-slate-900">
          {titulo}
        </h2>
      )}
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

// esteira-n-pelo-painel S1: o seletor de 1 a 5 ao lado do título. O toque grava na hora (PUT), e o
// botão pressionado é o do pedido do painel; o que vale, de onde veio e quando a máquina leu estão
// nas linhas de `textosDoN`, na região de status.
function SeletorDeN({
  pressionado,
  enviando,
  onEscolher,
}: {
  pressionado: number | null;
  enviando: boolean;
  onEscolher: (n: number) => void;
}) {
  return (
    <div role="group" aria-label="Issues ao mesmo tempo" className="inline-flex shrink-0 items-center">
      {NUMEROS_DO_N.map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={pressionado === n}
          // `aria-disabled` e não `disabled`: o Chromium tira o foco do botão que ganha `disabled`, e quem
          // usa o teclado perderia o lugar durante o envio. O clique é barrado em `escolher`.
          aria-disabled={enviando || undefined}
          onClick={() => onEscolher(n)}
          className={cn(
            'inline-flex h-11 min-w-11 items-center justify-center border border-slate-300 text-sm font-semibold',
            '-ml-px first:ml-0 first:rounded-l-lg last:rounded-r-lg',
            'focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600',
            'aria-disabled:cursor-wait aria-disabled:opacity-70',
            pressionado === n ? 'border-blue-700 bg-blue-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-50',
          )}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

function Maquina({ foto, pedido, apagado }: { foto: FotoDaEsteira; pedido: PedidoDeN | null; apagado: boolean }) {
  const linhas = linhasDaMaquina(foto);
  const queryClient = useQueryClient();
  // Dois toques antes de a tela redesenhar passam pelo `useMutation` duas vezes: a trava é a deste ref.
  const emVoo = useRef(false);
  const pedirN = useMutation({
    mutationFn: (n: number) => esteiraService.pedirN(n),
    // Uma consulta que já saiu volta com o pedido de antes e desfaria o de agora: sai da frente.
    onMutate: () => queryClient.cancelQueries({ queryKey: CHAVE_DA_CONSULTA }),
    onSuccess: async ({ n_pedido }) => {
      await queryClient.cancelQueries({ queryKey: CHAVE_DA_CONSULTA });
      // O "há X s" da tela conta de `dataUpdatedAt`: o pedido novo não é uma leitura nova da esteira,
      // então a hora da última chegada fica a mesma (sem isto a faixa e o trilho recuariam no tempo).
      queryClient.setQueryData<RespostaDaEsteira>(
        CHAVE_DA_CONSULTA,
        (atual) => (atual ? { ...atual, n_pedido } : atual),
        { updatedAt: queryClient.getQueryState(CHAVE_DA_CONSULTA)?.dataUpdatedAt },
      );
    },
    onSettled: () => {
      emVoo.current = false;
    },
  });
  const escolher = (n: number) => {
    if (emVoo.current) return;
    // O toque no botão já pressionado não manda PUT, mas é o próximo toque: a mensagem de erro some.
    if (n === pedido?.n) {
      pedirN.reset();
      return;
    }
    emVoo.current = true;
    pedirN.mutate(n);
  };
  const salvando = pedirN.isPending;
  const pressionado = salvando ? pedirN.variables : (pedido?.n ?? null);
  const textos = textosDoN(pedido, foto.maquina);
  return (
    <Secao
      titulo="Máquina"
      apagado={apagado}
      acao={<SeletorDeN pressionado={pressionado} enviando={salvando} onEscolher={escolher} />}
    >
      <div role="status" className="space-y-1 text-sm text-slate-700">
        {salvando && <p className={TEXTO}>{`Salvando ${pedirN.variables}…`}</p>}
        {textos.map((texto, i) => (
          <p key={i} className={TEXTO}>
            {texto}
          </p>
        ))}
      </div>
      {pedirN.isError && (
        <p role="alert" className={cn('mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700', TEXTO)}>
          {textoDoErroDoN(pedirN.error, pedirN.variables)}
        </p>
      )}
      <ul className="mt-2 space-y-1 text-sm text-slate-700">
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

function IssuesPorEtapa({
  foto,
  resposta,
  desdeAChegadaS,
  apagado,
  todasAsPublicadas,
  onAlternar,
}: {
  foto: FotoDaEsteira;
  resposta: RespostaDaEsteira;
  desdeAChegadaS: number;
  apagado: boolean;
  todasAsPublicadas: boolean;
  onAlternar: () => void;
}) {
  const { linhas, total } = esteiraEmEtapas(foto, { lidoEm: resposta.lido_em, desdeAChegadaS });
  return (
    <Secao titulo={`Issues por etapa (${total})`} apagado={apagado}>
      <TrilhoDasIssues
        linhas={aVista(linhas, todasAsPublicadas)}
        totalDePublicadas={contarPublicadas(linhas)}
        todasAsPublicadas={todasAsPublicadas}
        onAlternar={onAlternar}
      />
    </Secao>
  );
}

export default function EsteiraPage() {
  const consulta = useQuery({
    queryKey: CHAVE_DA_CONSULTA,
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

  // Ver todas as publicadas vale até sair da página: ela mora aqui, e não muda a cada consulta de 15 s.
  const [todasAsPublicadas, setTodasAsPublicadas] = useState(false);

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
    const apagado = faixa.apagado;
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
        {foto && (
          <>
            <IssuesPorEtapa
              foto={foto}
              resposta={resposta}
              desdeAChegadaS={desdeAChegadaS}
              apagado={apagado}
              todasAsPublicadas={todasAsPublicadas}
              onAlternar={() => setTodasAsPublicadas((todas) => !todas)}
            />
            <EsperandoVoce foto={foto} apagado={apagado} />
            <Terminadas foto={foto} apagado={apagado} />
            <Maquina foto={foto} pedido={resposta.n_pedido ?? null} apagado={apagado} />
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
