import type { LinkDaEsteira } from '@/lib/esteiraAoVivo';

// Peças que a página Esteira e o trilho usam igual.

// Texto da resposta que não tem espaço (um caminho, uma URL) quebra em qualquer ponto, e não estoura a tela.
export const TEXTO = 'wrap-anywhere';

export function LinkExterno({ link }: { link: LinkDaEsteira }) {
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

export function Repo({ nome }: { nome: string | null }) {
  return nome ? <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{nome}</span> : null;
}
