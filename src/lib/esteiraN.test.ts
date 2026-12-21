import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/apiError';
import { textoDoErroDoN, textosDoN } from './esteiraN';
import type { MaquinaDaEsteira, PedidoDeN } from '@/types/esteiraAoVivo';

// esteira-n-pelo-painel S1-3 e S1-4: as linhas do N e o texto de cada erro do PUT. As horas dos
// exemplos são do plano: 21:03Z é o pedido, e Brasília está 3 h antes (UTC-3).

const PEDIDO_4: PedidoDeN = { n: 4, em: '2026-12-20T21:03:00Z' };

function maquina(parte: Partial<MaquinaDaEsteira>): MaquinaDaEsteira {
  return { distribuidor: 'rodando', n_max: 3, esvaziando_para: null, ...parte };
}

describe('textosDoN', () => {
  it('pedido 4 lido às 18:05 pelo painel: linha 1 do painel e nenhuma linha 2', () => {
    const linhas = textosDoN(
      PEDIDO_4,
      maquina({ n_max: 4, n_fonte: 'painel', n_lido_em: '2026-12-20T21:05:00Z' }),
    );
    expect(linhas).toEqual(['Issues ao mesmo tempo: 4 (pedido pelo painel) · lido às 18:05']);
  });

  it('pedido 4 e máquina com 3 do ambiente lida às 18:00: Pedido: 4 (vale na próxima volta)', () => {
    const linhas = textosDoN(
      PEDIDO_4,
      maquina({ n_max: 3, n_fonte: 'ambiente', n_lido_em: '2026-12-20T21:00:00Z' }),
    );
    expect(linhas).toEqual([
      'Issues ao mesmo tempo: 3 (padrão da máquina) · lido às 18:00',
      'Pedido: 4 (vale na próxima volta)',
    ]);
  });

  it('máquina com 6 pelo comando lida às 18:10, depois do pedido 4: vale o comando local', () => {
    const linhas = textosDoN(
      PEDIDO_4,
      maquina({ n_max: 6, n_fonte: 'comando', n_lido_em: '2026-12-20T21:10:00Z' }),
    );
    expect(linhas).toEqual([
      'Issues ao mesmo tempo: 6 (comando local na máquina) · lido às 18:10',
      'Pedido do painel: 4. Vale o comando local, que é mais recente.',
    ]);
  });

  it('pedido e leitura no mesmo segundo: lido, sem vale na próxima volta', () => {
    const linhas = textosDoN(
      PEDIDO_4,
      maquina({ n_max: 4, n_fonte: 'painel', n_lido_em: '2026-12-20T21:03:00Z' }),
    );
    expect(linhas).toEqual(['Issues ao mesmo tempo: 4 (pedido pelo painel) · lido às 18:03']);
    expect(linhas.join('\n')).not.toContain('vale na próxima volta');
  });

  it('sem pedido: só a linha 1 do padrão da máquina', () => {
    expect(
      textosDoN(null, maquina({ n_max: 3, n_fonte: 'ambiente', n_lido_em: '2026-12-20T21:00:00Z' })),
    ).toEqual(['Issues ao mesmo tempo: 3 (padrão da máquina) · lido às 18:00']);
    // Pedido ausente (API anterior) conta como sem pedido.
    expect(
      textosDoN(undefined, maquina({ n_max: 3, n_fonte: 'ambiente', n_lido_em: '2026-12-20T21:00:00Z' })),
    ).toEqual(['Issues ao mesmo tempo: 3 (padrão da máquina) · lido às 18:00']);
  });

  it('n_aviso vira a linha Aviso da máquina', () => {
    const aviso = 'não li o pedido do painel (AccessDenied)';
    const sem = textosDoN(null, maquina({ n_fonte: 'ambiente', n_lido_em: '2026-12-20T21:00:00Z' }));
    const com = textosDoN(null, maquina({ n_fonte: 'ambiente', n_lido_em: '2026-12-20T21:00:00Z', n_aviso: aviso }));
    expect(com).toEqual([...sem, `Aviso da máquina: ${aviso}`]);
    // Depois das outras: com pedido pendente, o aviso é a última linha.
    const pendente = textosDoN(
      PEDIDO_4,
      maquina({ n_fonte: 'ambiente', n_lido_em: '2026-12-20T21:00:00Z', n_aviso: aviso }),
    );
    expect(pendente).toHaveLength(3);
    expect(pendente[1]).toBe('Pedido: 4 (vale na próxima volta)');
    expect(pendente[2]).toBe(`Aviso da máquina: ${aviso}`);
  });

  it('n_fonte e n_lido_em nulos: Issues ao mesmo tempo: 3', () => {
    expect(textosDoN(null, maquina({ n_max: 3, n_fonte: null, n_lido_em: null }))).toEqual(['Issues ao mesmo tempo: 3']);
    // As chaves ausentes (máquina anterior) dão o mesmo.
    expect(textosDoN(null, maquina({ n_max: 3 }))).toEqual(['Issues ao mesmo tempo: 3']);
  });

  it('n_max nulo: a máquina ainda não informou', () => {
    expect(textosDoN(null, maquina({ n_max: null }))).toEqual(['Issues ao mesmo tempo: a máquina ainda não informou']);
  });

  it('lido um segundo antes do pedido ainda é pendente', () => {
    const linhas = textosDoN(
      PEDIDO_4,
      maquina({ n_max: 3, n_fonte: 'painel', n_lido_em: '2026-12-20T21:02:59Z' }),
    );
    expect(linhas).toEqual([
      'Issues ao mesmo tempo: 3 (pedido pelo painel) · lido às 18:02',
      'Pedido: 4 (vale na próxima volta)',
    ]);
  });

  it('n_max nulo com pedido: informa que a máquina não informou e mantém o pedido pendente', () => {
    expect(textosDoN(PEDIDO_4, maquina({ n_max: null, n_lido_em: null }))).toEqual([
      'Issues ao mesmo tempo: a máquina ainda não informou',
      'Pedido: 4 (vale na próxima volta)',
    ]);
  });

  it('comando lido antes do pedido: o pedido está pendente, não vale o comando', () => {
    const linhas = textosDoN(
      PEDIDO_4,
      maquina({ n_max: 6, n_fonte: 'comando', n_lido_em: '2026-12-20T21:00:00Z' }),
    );
    expect(linhas).toEqual([
      'Issues ao mesmo tempo: 6 (comando local na máquina) · lido às 18:00',
      'Pedido: 4 (vale na próxima volta)',
    ]);
    expect(linhas.join('\n')).not.toContain('Vale o comando local');
  });

  it('pedido sem leitura da máquina (n_lido_em nulo) é pendente', () => {
    expect(textosDoN(PEDIDO_4, maquina({ n_max: 3, n_fonte: 'ambiente', n_lido_em: null }))).toEqual([
      'Issues ao mesmo tempo: 3 (padrão da máquina)',
      'Pedido: 4 (vale na próxima volta)',
    ]);
  });
});

describe('textoDoErroDoN', () => {
  it('400 diz O número vai de 1 a 5.', () => {
    expect(textoDoErroDoN(new ApiError('bad', 400), 7)).toBe('O número vai de 1 a 5.');
  });

  it('403 diz Só o operador da plataforma muda o número.', () => {
    expect(textoDoErroDoN(new ApiError('forbidden', 403), 2)).toBe('Só o operador da plataforma muda o número.');
  });

  it('502 diz Não consegui salvar o pedido de 5. Tente de novo.', () => {
    expect(textoDoErroDoN(new ApiError('bad gateway', 502), 5)).toBe('Não consegui salvar o pedido de 5. Tente de novo.');
  });

  it('outro status diz o mesmo texto do 502 com o número tocado', () => {
    expect(textoDoErroDoN(new ApiError('boom', 500), 3)).toBe('Não consegui salvar o pedido de 3. Tente de novo.');
  });

  it('falha de rede diz o mesmo texto do 502 com o número tocado', () => {
    expect(textoDoErroDoN(new TypeError('Failed to fetch'), 4)).toBe('Não consegui salvar o pedido de 4. Tente de novo.');
  });
});
