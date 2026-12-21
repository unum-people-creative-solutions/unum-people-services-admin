import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import type { ItemDoDono, RespostaDaEsteira } from '@/types/esteiraAoVivo';
// O exemplo de resposta do plano da API (door 3), completado com o objeto do plano do workspace.
import fixtureJson from '@/services/__fixtures__/esteira-ao-vivo-resposta.json';
// A resposta com as 4 issues da prévia do dono (esteira-em-etapas, door 2 da API).
import fixtureEmEtapasJson from '@/services/__fixtures__/esteira-em-etapas-resposta.json';
// A resposta com o pedido de N pelo painel (esteira-n-pelo-painel, door 4 da API).
import fixtureNJson from '@/services/__fixtures__/esteira-n-resposta.json';

export const RESPOSTA = fixtureJson as RespostaDaEsteira;
export const RESPOSTA_N = fixtureNJson as RespostaDaEsteira;
export const RESPOSTA_EM_ETAPAS = fixtureEmEtapasJson as RespostaDaEsteira;

// O 2º item de "esperando você" do exemplo do plano do workspace (#426).
export const ITEM_426: ItemDoDono = {
  tipo: 'precisa_do_dono',
  issue: 426,
  titulo: 'Unum Bio: a página ganha a aba Cartão, com Salvar contato',
  desde: '2026-12-17T19:32:13Z',
  motivo: 'as provas seguem vermelhas depois de 3 correções',
  pr: null,
  sha: null,
};

// Uma cópia da resposta com a foto trocada em parte (a fixture nunca é alterada).
function copiaCom(
  base: RespostaDaEsteira,
  foto: Partial<NonNullable<RespostaDaEsteira['esteira']>>,
  topo: Partial<RespostaDaEsteira>,
): RespostaDaEsteira {
  const copia = structuredClone(base);
  return { ...copia, ...topo, esteira: topo.esteira === null ? null : { ...copia.esteira!, ...foto } };
}

export const respostaCom = (
  foto: Partial<NonNullable<RespostaDaEsteira['esteira']>> = {},
  topo: Partial<RespostaDaEsteira> = {},
) => copiaCom(RESPOSTA, foto, topo);

export const respostaEmEtapasCom = (
  foto: Partial<NonNullable<RespostaDaEsteira['esteira']>> = {},
  topo: Partial<RespostaDaEsteira> = {},
) => copiaCom(RESPOSTA_EM_ETAPAS, foto, topo);

export const respostaNCom = (
  foto: Partial<NonNullable<RespostaDaEsteira['esteira']>> = {},
  topo: Partial<RespostaDaEsteira> = {},
) => copiaCom(RESPOSTA_N, foto, topo);

// A tela pede 15 s, não confia em retry nem em cache: o cliente do teste não guarda nada depois de sair.
export function clienteDeTeste(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
}

export function renderizar(tela: ReactElement, client: QueryClient = clienteDeTeste()) {
  return render(<QueryClientProvider client={client}>{tela}</QueryClientProvider>);
}
