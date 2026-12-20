import { api } from '@/lib/api';
import type { RespostaDaEsteira } from '@/types/esteiraAoVivo';

// esteira-ao-vivo S1-2: só o operador da plataforma lê (outro papel recebe 403); 502 quando a API
// não conseguiu ler o S3. A resposta vem como a API manda; as regras de texto ficam em lib/esteiraAoVivo.
export const esteiraService = {
  aoVivo: (): Promise<RespostaDaEsteira> => api.get('/admin/dashboard/esteira'),
};
