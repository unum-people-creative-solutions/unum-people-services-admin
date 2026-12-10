"use client";

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { planService } from '@/services/planService';
import { termService } from '@/services/termService';
import { Plan } from '@/types/tenant';
import { Term } from '@/types/term';
import * as Dialog from '@radix-ui/react-dialog';
import { ApiError } from '@/lib/apiError';
import { CurrencyInputBR } from '@/components/forms/CurrencyInputBR';
import { termosDeContratacaoAtivos } from '@/lib/termos';

// Campos de texto do formulário que o backend recebe como lista/string tratada.
// `destaques` é um textarea (uma linha = um item) e vira lista só no envio.
// `ia_teto_diario_centavos` é texto no formulário para o campo poder ficar
// vazio; vira número só no envio (vazio = 0).
type PlanFormValues = Omit<Plan, 'tenant_count' | 'created_at' | 'updated_at' | 'destaques' | 'ia_teto_diario_centavos'> & {
  destaques: string;
  ia_teto_diario_centavos: string;
};

// Uma linha = um destaque (vírgula não separa: o texto pode tê-la). Linha em
// branco é descartada; o limite de itens/tamanho é do backend.
function parseDestaques(texto: string | undefined): string[] {
  return (texto ?? '').split('\n').map((linha) => linha.trim()).filter(Boolean);
}

// configurador-com-ia RF-C-51: vazio vira 0 (plano sem IA). O limite de 0 a
// 1000 é da API, que recusa com 400; a tela só converte.
function parseTetoIa(texto: string | undefined): number {
  const limpo = (texto ?? '').trim();
  if (limpo === '') return 0;
  const valor = Number(limpo);
  return Number.isFinite(valor) ? valor : 0;
}

// Selo da lista (blueprint §9.4): 20 centavos = "R$ 0,20".
function reaisDoTeto(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function PlansPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['plans'],
    queryFn: planService.listPlans,
  });
  const { data: termsData } = useQuery({
    queryKey: ['terms'],
    queryFn: termService.list,
  });
  // Defensivo: components que ainda não conhecem a query de termos (ex.: testes
  // legados desta tela) retornam o mock de ['plans'] para toda chamada de
  // useQuery — tratamos qualquer shape que não seja um array como "sem termos".
  const activeTerms: Term[] = Array.isArray(termsData) ? termosDeContratacaoAtivos(termsData) : [];

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const defaultPlanValues: PlanFormValues = {
    slug: '',
    nome: '',
    descricao: '',
    activation_fee: 0,
    monthly_value: 0,
    included_services: [],
    is_active: true,
    cycle: 'mensal',
    term_id: '',
    product: 'plataforma',
    pages_included: 0,
    max_usuarios: 0,
    destaques: '',
    selo: '',
    sem_marca: false,
    sem_dominio_proprio: false,
    plano_anual: '',
    ia_teto_diario_centavos: '',
    metricas_de_visitas: false,
    gratuito: false,
  };

  const { register, handleSubmit, reset, control, setValue, formState: { errors } } = useForm<PlanFormValues>({
    defaultValues: defaultPlanValues,
  });

  const cycle = useWatch({ control, name: 'cycle' });
  const product = useWatch({ control, name: 'product' });
  const gratuito = useWatch({ control, name: 'gratuito' });
  const isAnual = cycle === 'anual';
  const isLandingPage = product === 'landing-page';

  const createMutation = useMutation({
    mutationFn: (newPlan: Omit<Plan, 'tenant_count' | 'created_at' | 'updated_at'>) => planService.createPlan(newPlan),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['plans'] });
      setIsDrawerOpen(false);
      reset(defaultPlanValues);
    },
    onError: (error: Error) => {
      setFormError(error?.message || 'Falha ao criar o plano. Tente novamente.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ slug, plan }: { slug: string; plan: Partial<Plan> }) => planService.updatePlan(slug, plan),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['plans'] });
      setIsDrawerOpen(false);
      setEditingPlan(null);
      reset(defaultPlanValues);
    },
    onError: (error: Error) => {
      setFormError(error?.message || 'Falha ao salvar o plano. Tente novamente.');
    },
  });

  const handleDrawerOpenChange = (open: boolean) => {
    setIsDrawerOpen(open);
    if (!open) {
      setEditingPlan(null);
      setFormError(null);
      reset(defaultPlanValues);
    }
  };

  const openCreateDrawer = () => {
    setEditingPlan(null);
    setFormError(null);
    reset(defaultPlanValues);
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (plan: Plan) => {
    setEditingPlan(plan);
    setFormError(null);
    reset({
      slug: plan.slug,
      nome: plan.nome,
      descricao: plan.descricao,
      activation_fee: plan.gratuito ? 0 : plan.activation_fee,
      monthly_value: plan.gratuito ? 0 : plan.monthly_value,
      included_services: plan.included_services,
      is_active: plan.is_active,
      cycle: plan.gratuito ? 'mensal' : plan.cycle,
      term_id: plan.term_id ?? '',
      product: plan.product || 'plataforma',
      pages_included: plan.pages_included ?? 0,
      max_usuarios: plan.max_usuarios ?? 0,
      destaques: (plan.destaques ?? []).join('\n'),
      selo: plan.selo ?? '',
      sem_marca: plan.sem_marca ?? false,
      sem_dominio_proprio: plan.sem_dominio_proprio ?? false,
      plano_anual: plan.gratuito ? '' : (plan.plano_anual ?? ''),
      ia_teto_diario_centavos: plan.ia_teto_diario_centavos ? String(plan.ia_teto_diario_centavos) : '',
      metricas_de_visitas: plan.metricas_de_visitas ?? false,
      gratuito: plan.gratuito ?? false,
    });
    setIsDrawerOpen(true);
  };

  const onSubmit = (data: PlanFormValues) => {
    setFormError(null);
    const payload = {
      ...data,
      activation_fee: Number(data.activation_fee),
      monthly_value: Number(data.monthly_value),
      pages_included: Number(data.pages_included) || 0,
      // gestao-de-acesso-f2 RF-01: 0 = sem limite.
      max_usuarios: Number(data.max_usuarios) || 0,
      // Sempre presentes, mesmo vazios: o PUT do backend substitui o item
      // inteiro, então omitir apagaria o que o formulário não mostrou.
      destaques: parseDestaques(data.destaques),
      selo: (data.selo ?? '').trim(),
      sem_marca: Boolean(data.sem_marca),
      sem_dominio_proprio: Boolean(data.sem_dominio_proprio),
      // OF-303: o par anual só vale no mensal; o anual envia ''.
      plano_anual: data.cycle === 'anual' || data.gratuito ? '' : (data.plano_anual ?? ''),
      // Sempre presente pelo mesmo motivo dos destaques: o PUT substitui o item.
      ia_teto_diario_centavos: parseTetoIa(data.ia_teto_diario_centavos),
      // metricas-de-visitas MV-80: sempre presente (o PUT substitui o item).
      metricas_de_visitas: Boolean(data.metricas_de_visitas),
      // blog-gratuito BGR-41: sempre presente (o PUT substitui o item).
      gratuito: Boolean(data.gratuito),
    };
    if (payload.gratuito) {
      // Plano gratuito não tem valor nem ciclo de cobrança.
      payload.activation_fee = 0;
      payload.monthly_value = 0;
      payload.cycle = 'mensal';
    }
    if (payload.cycle === 'anual') {
      payload.monthly_value = 0;
    }
    if (typeof payload.included_services === 'string') {
      payload.included_services = (payload.included_services as string).split(',').map(s => s.trim()).filter(Boolean);
    }
    if (editingPlan) {
      // Preserva created_at original: o backend não o gera de novo no Update,
      // só sobrescreve updated_at (plan_service.go:42).
      updateMutation.mutate({ slug: editingPlan.slug, plan: { ...payload, created_at: editingPlan.created_at } });
    } else {
      createMutation.mutate(payload);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: (slug: string) => planService.deletePlan(slug),
    onSuccess: () => {
      setDeleteError(null);
      queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (error: Error) => {
      if (error instanceof ApiError && error.status === 409) {
        setDeleteError('Não é possível excluir um plano com tenants vinculados.');
      } else {
        setDeleteError('Falha ao excluir o plano. Tente novamente.');
      }
    },
  });

  if (isLoading) return <div>Carregando...</div>;

  const activePlans: Plan[] = data?.active ?? [];
  const inactivePlans: Plan[] = data?.inactive ?? [];
  // OF-302: opções do par = planos anuais, ativos e desativados.
  const annualPlans: Plan[] = [...activePlans, ...inactivePlans].filter((p) => p.cycle === 'anual');
  // Par gravado que não está mais entre os anuais (anual excluído ou que virou
  // mensal): aparece como opção marcada, senão o campo abre vazio e o PUT
  // reenvia o valor escondido, que a API recusa com 400.
  const parSalvo = editingPlan?.plano_anual ?? '';
  const parForaDasOpcoes = parSalvo !== '' && !annualPlans.some((p) => p.slug === parSalvo) ? parSalvo : '';

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold">Planos</h1>
        <Dialog.Root open={isDrawerOpen} onOpenChange={handleDrawerOpenChange}>
          <button onClick={openCreateDrawer} className="bg-primary-600 text-white px-4 py-2 rounded-lg">Novo Plano</button>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 bg-black/50" />
            <Dialog.Content className="fixed right-0 top-0 bottom-0 w-[400px] bg-white p-6 shadow-xl overflow-y-auto" role="dialog">
              <Dialog.Title asChild>
                <h2 className="text-xl font-bold mb-4">{editingPlan ? `Editar Plano — ${editingPlan.nome}` : 'Criar Novo Plano'}</h2>
              </Dialog.Title>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">Slug do Plano</label>
                  <input
                    {...register('slug', { required: true })}
                    readOnly={!!editingPlan}
                    className="w-full border p-2 rounded read-only:bg-slate-100 read-only:text-slate-500"
                    placeholder="ex: basico_mensal"
                  />
                  {errors.slug && <span className="text-red-500 text-xs">Obrigatório</span>}
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">Nome</label>
                  <input {...register('nome', { required: true })} className="w-full border p-2 rounded" placeholder="ex: Básico Mensal" />
                  {errors.nome && <span className="text-red-500 text-xs">Obrigatório</span>}
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">Descrição</label>
                  <textarea {...register('descricao')} className="w-full border p-2 rounded" placeholder="Descrição comercial" />
                </div>
                <div>
                  <label htmlFor="destaques" className="block text-sm font-semibold mb-1">Destaques (um por linha)</label>
                  <textarea
                    id="destaques"
                    rows={4}
                    {...register('destaques')}
                    className="w-full border p-2 rounded"
                    placeholder="Um destaque por linha"
                  />
                </div>
                <div>
                  <label htmlFor="selo" className="block text-sm font-semibold mb-1">Selo (opcional)</label>
                  <input id="selo" maxLength={30} {...register('selo')} className="w-full border p-2 rounded" placeholder="ex: Mais escolhido" />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="gratuito"
                    {...register('gratuito', {
                      onChange: (e) => {
                        if (e.target.checked) {
                          setValue('activation_fee', 0);
                          setValue('monthly_value', 0);
                          setValue('cycle', 'mensal');
                          setValue('plano_anual', '');
                        }
                      },
                    })}
                  />
                  <label htmlFor="gratuito" className="text-sm font-semibold">Plano gratuito</label>
                </div>
                <div>
                  <label htmlFor="cycle" className="block text-sm font-semibold mb-1">Ciclo</label>
                  <select id="cycle" disabled={Boolean(gratuito)} {...register('cycle')} className="w-full border p-2 rounded">
                    <option value="mensal">Mensal</option>
                    <option value="anual">Anual</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="product" className="block text-sm font-semibold mb-1">Produto</label>
                  <select id="product" {...register('product')} className="w-full border p-2 rounded">
                    <option value="plataforma">Plataforma</option>
                    <option value="landing-page">Landing Page</option>
                  </select>
                </div>
                {isLandingPage && (
                  <div>
                    <label htmlFor="pages_included" className="block text-sm font-semibold mb-1">Páginas inclusas</label>
                    <input
                      id="pages_included"
                      type="number"
                      {...register('pages_included', {
                        valueAsNumber: true,
                        // Exigido quando visível (landing-page). 0 é valor
                        // válido na UI — a cota mínima é regra do backend.
                        validate: (v) => (typeof v === 'number' && !Number.isNaN(v)) || 'Obrigatório',
                      })}
                      className="w-full border p-2 rounded"
                    />
                    {errors.pages_included && <span className="text-red-500 text-xs">Obrigatório</span>}
                  </div>
                )}
                <div>
                  <label htmlFor="max_usuarios" className="block text-sm font-semibold mb-1">Máximo de usuários</label>
                  <input
                    id="max_usuarios"
                    type="number"
                    min={0}
                    step={1}
                    aria-describedby="max_usuarios_ajuda"
                    {...register('max_usuarios', { valueAsNumber: true, min: 0 })}
                    className="w-full border p-2 rounded"
                  />
                  <p id="max_usuarios_ajuda" className="text-xs text-slate-500 mt-1">
                    0 = sem limite. Mudar não remove ninguém; só impede convites novos acima do limite.
                  </p>
                </div>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <label htmlFor="activation_fee" className="block text-sm font-semibold mb-1">{isAnual ? 'Valor Anual' : 'Taxa de Adesão'}</label>
                    <Controller
                      name="activation_fee"
                      control={control}
                      rules={{ validate: (v, form) => form.gratuito || v > 0 || 'Obrigatório' }}
                      render={({ field }) => (
                        <CurrencyInputBR
                          id="activation_fee"
                          name={field.name}
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          disabled={Boolean(gratuito)}
                          className="w-full pl-9 pr-4 py-2 border rounded"
                        />
                      )}
                    />
                    {errors.activation_fee && <span className="text-red-500 text-xs">Obrigatório</span>}
                  </div>
                  {!isAnual && (
                    <div className="flex-1">
                      <label htmlFor="monthly_value" className="block text-sm font-semibold mb-1">Mensalidade</label>
                      <Controller
                        name="monthly_value"
                        control={control}
                        rules={{ validate: (v, form) => form.gratuito || v > 0 || 'Obrigatório' }}
                        render={({ field }) => (
                          <CurrencyInputBR
                            id="monthly_value"
                            name={field.name}
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            disabled={Boolean(gratuito)}
                            className="w-full pl-9 pr-4 py-2 border rounded"
                          />
                        )}
                      />
                      {errors.monthly_value && <span className="text-red-500 text-xs">Obrigatório</span>}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">Serviços Inclusos (vírgula)</label>
                  <input {...register('included_services')} className="w-full border p-2 rounded" placeholder="ex: crm, admin" />
                </div>
                <div>
                  <label htmlFor="term_id" className="block text-sm font-semibold mb-1">Termo de Contratação</label>
                  <select id="term_id" {...register('term_id', { required: true })} className="w-full border p-2 rounded">
                    <option value="">Selecione um termo</option>
                    {activeTerms.map((term) => (
                      <option key={term.id} value={term.id}>{term.name}</option>
                    ))}
                  </select>
                  {errors.term_id && <span className="text-red-500 text-xs block mt-1">Selecione um termo de contratação</span>}
                  {editingPlan && !editingPlan.term_id && (
                    <p className="text-amber-600 text-xs mt-1">Este plano ainda não tem um termo vinculado — selecione um antes de salvar.</p>
                  )}
                </div>
                {!isAnual && (
                  <div>
                    <label htmlFor="plano_anual" className="block text-sm font-semibold mb-1">Plano anual do mesmo degrau</label>
                    <select id="plano_anual" aria-describedby="plano_anual_ajuda" disabled={Boolean(gratuito)} {...register('plano_anual')} className="w-full border p-2 rounded">
                      <option value="">Sem plano anual</option>
                      {parForaDasOpcoes && (
                        <option value={parForaDasOpcoes}>{`${parForaDasOpcoes} (não encontrado)`}</option>
                      )}
                      {annualPlans.map((p) => (
                        <option key={p.slug} value={p.slug}>{`${p.nome} (${p.slug})`}</option>
                      ))}
                    </select>
                    <p id="plano_anual_ajuda" className="text-xs text-slate-500 mt-1">
                      Mude o anual primeiro, depois o mensal. A API recusa um anual diferente deste plano em produto, serviços, páginas, assinatura, domínio, usuários ou termo.
                    </p>
                  </div>
                )}
                <div className="flex items-center gap-2 mt-4">
                  <input type="checkbox" id="is_active" {...register('is_active')} />
                  <label htmlFor="is_active" className="text-sm font-semibold">Ativo</label>
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="sem_marca" {...register('sem_marca')} />
                  <label htmlFor="sem_marca" className="text-sm font-semibold">Esconder a assinatura Unum People na página publicada</label>
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="metricas_de_visitas" {...register('metricas_de_visitas')} />
                  <label htmlFor="metricas_de_visitas" className="text-sm font-semibold">Contar visitas da página (tela Visitas no Portal)</label>
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="sem_dominio_proprio" {...register('sem_dominio_proprio')} />
                  <label htmlFor="sem_dominio_proprio" className="text-sm font-semibold">Sem domínio próprio (só o endereço unumpages.app)</label>
                </div>
                <div>
                  <label htmlFor="ia_teto_diario_centavos" className="block text-sm font-semibold mb-1">Editar com IA: teto por dia, em centavos</label>
                  <input
                    id="ia_teto_diario_centavos"
                    type="number"
                    min={0}
                    max={1000}
                    step={1}
                    inputMode="numeric"
                    aria-describedby="ia_teto_diario_centavos_ajuda"
                    {...register('ia_teto_diario_centavos')}
                    className="w-full border p-2 rounded"
                  />
                  <p id="ia_teto_diario_centavos_ajuda" className="text-xs text-slate-500 mt-1">
                    Vazio ou zero: o plano não tem Editar com IA. Exemplo: 20 = R$ 0,20 por dia.
                  </p>
                </div>
                {formError && (
                  <p role="alert" className="text-red-600 text-sm">{formError}</p>
                )}
                <div className="mt-8 flex justify-end gap-2">
                  <Dialog.Close asChild>
                    <button type="button" className="px-4 py-2 border rounded">Cancelar</button>
                  </Dialog.Close>
                  <button type="submit" disabled={createMutation.isPending || updateMutation.isPending} className="px-4 py-2 bg-primary-600 text-white rounded disabled:opacity-50">
                    {createMutation.isPending || updateMutation.isPending ? 'Salvando...' : 'Salvar Plano'}
                  </button>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      {deleteError && (
        <p role="alert" className="mb-4 text-red-600 text-sm">{deleteError}</p>
      )}

      <section className="mb-12">
        <h2 className="text-xl font-bold mb-4">Planos Ativos</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {activePlans.map((plan) => (
            <div key={plan.slug} className="border p-4 rounded-xl flex flex-col justify-between gap-4">
              <div>
                <h3>{plan.nome}</h3>
                {plan.gratuito ? (
                  <p className="text-xs text-slate-500">Gratuito</p>
                ) : (
                  <p className="text-xs text-slate-500">
                    Taxa de ativação: R$ {(plan.activation_fee ?? 0).toLocaleString('pt-BR')} · Mensalidade: R$ {(plan.monthly_value ?? 0).toLocaleString('pt-BR')}
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  Usuários: {plan.max_usuarios ? plan.max_usuarios : 'sem limite'}
                </p>
                {plan.sem_marca && <p className="text-xs text-slate-500">Sem assinatura</p>}
                {plan.sem_dominio_proprio && <p className="text-xs text-slate-500">Sem domínio próprio</p>}
                {plan.metricas_de_visitas && <p className="text-xs text-slate-500">Métricas de visitas</p>}
                {(plan.ia_teto_diario_centavos ?? 0) > 0 && (
                  <p className="text-xs text-slate-500">{`IA: R$ ${reaisDoTeto(plan.ia_teto_diario_centavos ?? 0)} por dia`}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => openEditDrawer(plan)}
                className="self-start px-4 py-2 border rounded hover:bg-slate-50"
              >
                Editar {plan.nome}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold mb-4">Planos Desativados</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {inactivePlans.map((plan) => {
            const linkedTenants = plan.tenant_count ?? 0;
            const canDelete = linkedTenants === 0;
            return (
              <div key={plan.slug} className="border p-4 rounded-xl flex flex-col justify-between gap-4">
                <div>
                  <h3>{plan.nome}</h3>
                  <p className="text-xs text-slate-500">{linkedTenants} tenant(s) vinculado(s)</p>
                </div>
                <button
                  type="button"
                  disabled={!canDelete || deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(plan.slug)}
                  className="self-start bg-secondary-600 text-white px-4 py-2 rounded disabled:opacity-50"
                >
                  Excluir {plan.nome}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
