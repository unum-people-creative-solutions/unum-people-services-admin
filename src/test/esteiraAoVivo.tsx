import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import type { ItemDoDono, RespostaDaEsteira } from '@/types/esteiraAoVivo';
// O exemplo de resposta do plano da API (door 3), completado com o objeto do plano do workspace.
import fixtureJson from '@/services/__fixtures__/esteira-ao-vivo-resposta.json';

export const RESPOSTA = fixtureJson as RespostaDaEsteira;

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
export function respostaCom(
  foto: Partial<NonNullable<RespostaDaEsteira['esteira']>> = {},
  topo: Partial<RespostaDaEsteira> = {},
): RespostaDaEsteira {
  const copia = structuredClone(RESPOSTA);
  return { ...copia, ...topo, esteira: topo.esteira === null ? null : { ...copia.esteira!, ...foto } };
}

// A tela pede 15 s, não confia em retry nem em cache: o cliente do teste não guarda nada depois de sair.
export function clienteDeTeste(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
}

export function renderizar(tela: ReactElement, client: QueryClient = clienteDeTeste()) {
  return render(<QueryClientProvider client={client}>{tela}</QueryClientProvider>);
}
