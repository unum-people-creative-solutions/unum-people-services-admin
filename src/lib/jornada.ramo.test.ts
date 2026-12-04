import { describe, expect, it } from 'vitest';
import { consolidarVisitas, dadosDaVisita, rotuloDoRamo } from './jornada';
import type { VisitaJornada } from '@/types/jornada';

// ramo-e-resumo-na-visita S1: ramo, resumo, modelo e tema da montagem na visita (C1 a C7).

const RAMOS: Array<[string, string]> = [
  ['alimentacao', 'Alimentação'],
  ['beleza', 'Beleza'],
  ['saude', 'Saúde'],
  ['fitness', 'Fitness'],
  ['servicos_para_casa', 'Serviços para casa'],
  ['automotivo', 'Automotivo'],
  ['juridico_e_contabil', 'Jurídico e contábil'],
  ['educacao', 'Educação'],
  ['loja_e_moda', 'Loja e moda'],
  ['eventos', 'Eventos'],
  ['pet', 'Pet'],
  ['imoveis', 'Imóveis'],
  ['tecnologia', 'Tecnologia'],
  ['outros', 'Outros'],
  ['sem_negocio', 'Sem negócio'],
];

const visita: VisitaJornada = {
  visitante: '6f1c2a9e-3b7d-4c51-9a2e-8d4f0b6c1e27',
  visita: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  inicio: 1794745800000,
  fim: 1794745860000,
  aparelho: 'celular',
  origem: 'google_ads',
  paginas: 1,
  etapas: [1],
  usos: [],
  teste: false,
};

describe('rotuloDoRamo', () => {
  it('traduz cada um dos 15 ramos', () => {
    expect(RAMOS).toHaveLength(15);
    for (const [ramo, nome] of RAMOS) expect(rotuloDoRamo(ramo)).toBe(nome);
  });

  it('devolve o valor recebido quando o ramo não está na lista', () => {
    expect(rotuloDoRamo('veterinaria')).toBe('veterinaria');
    expect(rotuloDoRamo('constructor')).toBe('constructor');
    expect(rotuloDoRamo('toString')).toBe('toString');
  });
});

describe('dadosDaVisita com a montagem', () => {
  it('acrescenta Ramo, Resumo do pedido, Modelo e Tema depois dos itens da visita, nessa ordem', () => {
    const resumo = 'Clínica de psicologia em Curitiba, "atendimento" & <online>';
    expect(
      dadosDaVisita({
        ...visita,
        campanha: 'pagina',
        ramo: 'saude',
        resumo,
        montagem_modelo: 'clinica-calma',
        montagem_tema: 'verde-sereno',
      }),
    ).toEqual([
      'Campanha: pagina',
      'Ramo: Saúde',
      `Resumo do pedido: ${resumo}`,
      'Modelo: clinica-calma',
      'Tema: verde-sereno',
    ]);
  });

  it('cada um dos quatro só aparece quando existe', () => {
    expect(dadosDaVisita({ ...visita, ramo: 'beleza' })).toEqual(['Ramo: Beleza']);
    expect(dadosDaVisita({ ...visita, resumo: 'Salão' })).toEqual(['Resumo do pedido: Salão']);
    expect(dadosDaVisita({ ...visita, montagem_modelo: 'm1' })).toEqual(['Modelo: m1']);
    expect(dadosDaVisita({ ...visita, montagem_tema: 't1' })).toEqual(['Tema: t1']);
    expect(dadosDaVisita({ ...visita, ramo: '', resumo: '', montagem_modelo: '', montagem_tema: '' })).toEqual([]);
  });

  it('sem nenhum dos quatro devolve os mesmos itens de antes', () => {
    expect(dadosDaVisita({ ...visita, campanha: 'pagina' })).toEqual(['Campanha: pagina']);
    expect(dadosDaVisita(visita)).toEqual([]);
  });

  it('ramo fora da lista vira Ramo com o valor recebido', () => {
    expect(dadosDaVisita({ ...visita, ramo: 'veterinaria' })).toEqual(['Ramo: veterinaria']);
  });
});

describe('consolidarVisitas com a montagem', () => {
  const MIN = 60_000;
  const abertura = (id: string, minutos: number, extra: Partial<VisitaJornada> = {}): VisitaJornada => ({
    ...visita,
    visita: id,
    inicio: visita.inicio + minutos * MIN,
    fim: visita.inicio + (minutos + 1) * MIN,
    ...extra,
  });

  it('a linha fundida fica com os quatro da primeira abertura que os tem', () => {
    const [soASegunda] = consolidarVisitas([
      abertura('a', 0),
      abertura('b', 5, { ramo: 'pet', resumo: 'Pet shop', montagem_modelo: 'm2', montagem_tema: 't2' }),
    ]);
    expect(soASegunda).toMatchObject({ ramo: 'pet', resumo: 'Pet shop', montagem_modelo: 'm2', montagem_tema: 't2' });

    const [asDuas] = consolidarVisitas([
      abertura('a', 0, { ramo: 'saude', resumo: 'Clínica', montagem_modelo: 'm1', montagem_tema: 't1' }),
      abertura('b', 5, { ramo: 'pet', resumo: 'Pet shop', montagem_modelo: 'm2', montagem_tema: 't2' }),
    ]);
    expect(asDuas).toMatchObject({ ramo: 'saude', resumo: 'Clínica', montagem_modelo: 'm1', montagem_tema: 't1' });
  });
});
