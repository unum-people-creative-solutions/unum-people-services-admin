import type { DadosDaDemoCrm } from '@/lib/jornada';
import { EsqueletoDaSecao, ErroDaSecao } from './EstadoDaSecao';

interface DemoDoCrmProps {
  // Contagens já filtradas por origem e aparelho; undefined enquanto carrega ou no erro.
  dados: DadosDaDemoCrm | undefined;
  carregando: boolean;
  erro: boolean;
  onTentar: () => void;
}

// crm-demonstracao-painel JDM-12: quantos visitantes abriram a demonstração do CRM e quantos foram aos planos.
export function DemoDoCrm({ dados, carregando, erro, onTentar }: DemoDoCrmProps) {
  return (
    <section
      aria-labelledby="titulo-demo-do-crm"
      aria-busy={carregando}
      className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden"
    >
      <div className="p-4 border-b border-slate-100 bg-slate-50/50">
        <h2 id="titulo-demo-do-crm" className="font-bold text-slate-900">
          Demonstração do CRM
        </h2>
      </div>
      <div className="p-4">
        {carregando ? (
          <EsqueletoDaSecao linhas={2} />
        ) : erro || dados === undefined ? (
          <ErroDaSecao onTentar={onTentar} />
        ) : (
          <div className="flex flex-col gap-2 text-sm text-slate-700">
            <p>Abriram a demonstração: {dados.abriram}</p>
            <p>Foram aos planos: {dados.foramAosPlanos}</p>
          </div>
        )}
      </div>
    </section>
  );
}
