import { api } from '@/lib/api';
import type { PedidoDeN, RespostaDaEsteira } from '@/types/esteiraAoVivo';

// esteira-ao-vivo S1-2: só o operador da plataforma lê (outro papel recebe 403); 502 quando a API
// não conseguiu ler o S3. A resposta vem como a API manda; as regras de texto ficam em lib/esteiraAoVivo.
export const esteiraService = {
  aoVivo: (): Promise<RespostaDaEsteira> => api.get('/admin/dashboard/esteira'),
  // esteira-n-pelo-painel S1-9 (door 5 da API): 400 fora de 1 a 5, 403 fora do operador, 502 sem gravar.
  pedirN: (n: number): Promise<{ n_pedido: PedidoDeN }> => api.put('/admin/dashboard/esteira/n', { n }),
};
