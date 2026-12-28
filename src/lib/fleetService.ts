import {
  supabase,
  Viatura,
  EstadoViatura,
  RegistoMarcha,
  Pedido,
  Anomalia,
  EmprestimoExterno,
  LocalItem,
  RegistoAbastecimento
} from '@/lib/supabase/client';

export const OVER_12H_THRESHOLD_HOURS = 12;

export type NivelCombustivel = 'RESERVA' | '1/4' | '1/2' | '3/4' | 'CHEIO';

export interface FuelVisualStyle {
  label: string;
  badgeClasses: string;
  barClasses: string;
  percent: number;
}

export function getFuelVisualStyle(nivel?: NivelCombustivel | null): FuelVisualStyle {
  switch (nivel) {
    case 'RESERVA':
      return {
        label: 'RESERVA',
        badgeClasses: 'bg-rose-950 text-rose-300 border-rose-600',
        barClasses: 'bg-rose-500',
        percent: 12
      };
    case '1/4':
      return {
        label: '1/4',
        badgeClasses: 'bg-amber-950 text-amber-300 border-amber-600',
        barClasses: 'bg-amber-500',
        percent: 25
      };
    case '1/2':
      return {
        label: '1/2',
        badgeClasses: 'bg-blue-950 text-blue-300 border-blue-600',
        barClasses: 'bg-blue-400',
        percent: 50
      };
    case '3/4':
      return {
        label: '3/4',
        badgeClasses: 'bg-emerald-950 text-emerald-300 border-emerald-700',
        barClasses: 'bg-emerald-400',
        percent: 75
      };
    case 'CHEIO':
      return {
        label: 'CHEIO',
        badgeClasses: 'bg-emerald-950 text-emerald-300 border-emerald-500',
        barClasses: 'bg-emerald-500',
        percent: 100
      };
    default:
      return {
        label: 'N/D',
        badgeClasses: 'bg-slate-900 text-slate-400 border-slate-700',
        barClasses: 'bg-slate-600',
        percent: 0
      };
  }
}

export interface EnrichedViatura extends Viatura {
  estadoEfetivo: EstadoViatura;
  condutorAtual: string | null;
  activeMarcha: RegistoMarcha | null;
  activeLoan: EmprestimoExterno | null;
  isLoanOverdue: boolean;
  activeReservation: Pedido | null;
  upcomingReservation: Pedido | null;
  pendingAnomalias: Anomalia[];
  hasSevereDefect: boolean;
  /** True quando EM_USO há >= 12h sem alterações (troca/finalização) e sem reserva aprovada ativa */
  isOver12hWarning: boolean;
  hoursInUse: number;
  durationInUseLabel: string | null;
  /** Nível de combustível registado no fecho da última marcha desta viatura */
  ultimoNivelCombustivel: NivelCombustivel | null;
  ultimoNivelCombustivelAt: string | null;
}

export interface FleetSnapshot {
  viaturas: EnrichedViatura[];
  recomendada: EnrichedViatura | null;
  marchasAtivas: RegistoMarcha[];
  anomaliasPendentes: Anomalia[];
  pedidos: Pedido[];
  emprestimosAtivos: EmprestimoExterno[];
}

export function isValidDriverLabel(val?: string | null): boolean {
  if (!val) return false;
  const s = val.trim().toUpperCase();
  if (!s) return false;
  if (['N/D', 'ND', 'N/A', 'NULL', 'UNDEFINED'].includes(s)) return false;
  if (s.includes('CHAVEIRO') || s.includes('TELHEIRO') || s.includes('PARQUE') || s.includes('LOGÍSTICA') || s.includes('LOGISTICA')) {
    return false;
  }
  return true;
}

export function formatDurationHours(hours: number): string {
  if (!isFinite(hours) || hours < 0) return '0m';
  const totalMinutes = Math.floor(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

/**
 * Calcula o estado real e enriquecido de toda a frota a partir da fonte única de verdade (Supabase).
 */
export function buildFleetSnapshot(
  rawViaturas: Viatura[],
  rawMarchasAtivas: RegistoMarcha[],
  rawPedidos: Pedido[],
  rawAnomalias: Anomalia[],
  rawEmprestimos: EmprestimoExterno[],
  nowMs: number = Date.now(),
  rawFuelMarchas: Array<Pick<RegistoMarcha, 'viatura_id' | 'nivel_combustivel' | 'data_chegada' | 'data_saida'>> = []
): FleetSnapshot {
  const activeLoans = rawEmprestimos.filter(
    (e) => e.estado === 'ATIVO' && !e.data_devolucao_real
  );
  const pendingAnomaliasAll = rawAnomalias.filter((a) => a.estado_anomalia !== 'RESOLVIDO');
  const approvedPedidos = rawPedidos.filter((p) => p.estado_pedido === 'APROVADO');

  // Último nível de combustível registado por viatura (ordenado pela marcha mais recente)
  const latestFuelByViatura = new Map<string, { nivel: NivelCombustivel; at: string | null }>();
  const sortedFuel = [...rawFuelMarchas].sort((a, b) => {
    const tA = new Date(a.data_chegada || a.data_saida || 0).getTime();
    const tB = new Date(b.data_chegada || b.data_saida || 0).getTime();
    return tB - tA;
  });
  for (const fm of sortedFuel) {
    if (fm.viatura_id && fm.nivel_combustivel && !latestFuelByViatura.has(fm.viatura_id)) {
      latestFuelByViatura.set(fm.viatura_id, {
        nivel: fm.nivel_combustivel,
        at: fm.data_chegada || fm.data_saida || null
      });
    }
  }

  const enriched: EnrichedViatura[] = rawViaturas.map((v) => {
    const activeLoan = activeLoans.find((e) => e.viatura_id === v.id) || null;
    const isLoanOverdue = activeLoan ? nowMs > new Date(activeLoan.data_fim_prevista).getTime() : false;

    const pendingAnomalias = pendingAnomaliasAll.filter((a) => a.viatura_id === v.id);
    const hasSevereDefect = pendingAnomalias.some((a) => a.gravidade === 'GRAVE');

    // Reserva aprovada que cobre o momento atual
    const activeReservation =
      approvedPedidos.find((p) => {
        if (p.viatura_id !== v.id) return false;
        const start = new Date(p.data_inicio).getTime();
        const end = new Date(p.data_fim).getTime();
        return nowMs >= start && nowMs <= end;
      }) || null;

    // Próxima reserva aprovada futura (nas próximas 24h)
    const upcomingReservation =
      approvedPedidos
        .filter((p) => p.viatura_id === v.id && new Date(p.data_inicio).getTime() > nowMs)
        .sort((a, b) => new Date(a.data_inicio).getTime() - new Date(b.data_inicio).getTime())[0] || null;

    // Marcha ativa mais recente (só considerada se viatura não estiver explicitamente DISPONIVEL / MANUTENCAO / EMPRESTADA)
    const matchingOpenMarchas = rawMarchasAtivas
      .filter((m) => m.viatura_id === v.id && !m.data_chegada)
      .sort((a, b) => new Date(b.data_saida).getTime() - new Date(a.data_saida).getTime());

    const activeMarcha = v.estado === 'EM_USO' ? (matchingOpenMarchas[0] || null) : null;

    // Determinar estado efetivo com prioridade clara e sem conflitos
    let estadoEfetivo: EstadoViatura = v.estado;
    if (activeLoan) {
      estadoEfetivo = 'EMPRESTADA_EXTERNO';
    } else if (v.estado === 'MANUTENCAO') {
      estadoEfetivo = 'MANUTENCAO';
    } else if (v.estado === 'EM_USO') {
      estadoEfetivo = 'EM_USO';
    } else if (v.estado === 'DISPONIVEL' && activeReservation) {
      estadoEfetivo = 'RESERVADA';
    } else {
      estadoEfetivo = v.estado;
    }

    // Condutor atual (apenas quando EM_USO)
    let condutorAtual: string | null = null;
    if (estadoEfetivo === 'EM_USO') {
      if (isValidDriverLabel(activeMarcha?.trigrama_ou_condutor_inicio)) {
        condutorAtual = activeMarcha!.trigrama_ou_condutor_inicio!.trim();
      } else if (isValidDriverLabel(v.condutor_atual)) {
        condutorAtual = v.condutor_atual!.trim();
      } else if (isValidDriverLabel(v.localizacao_atual_chave)) {
        condutorAtual = v.localizacao_atual_chave.trim();
      } else if (isValidDriverLabel(activeMarcha?.nip_inicio)) {
        condutorAtual = activeMarcha!.nip_inicio.trim();
      }
    }

    // Cálculo de tempo em uso e Alerta Laranja (> 12h em uso sem alterações e sem reserva ativa)
    let hoursInUse = 0;
    let durationInUseLabel: string | null = null;
    let isOver12hWarning = false;

    if (estadoEfetivo === 'EM_USO') {
      const referenceIso = activeMarcha?.updated_at || activeMarcha?.data_saida || v.updated_at;
      if (referenceIso) {
        const refMs = new Date(referenceIso).getTime();
        if (!isNaN(refMs) && nowMs >= refMs) {
          hoursInUse = (nowMs - refMs) / (1000 * 60 * 60);
          durationInUseLabel = formatDurationHours(hoursInUse);

          // Verifica se existe alguma reserva aprovada que cobre o momento atual
          const coveredByReservation = Boolean(activeReservation);
          if (hoursInUse >= OVER_12H_THRESHOLD_HOURS && !coveredByReservation) {
            isOver12hWarning = true;
          }
        }
      }
    }

    const fuelInfo = latestFuelByViatura.get(v.id);

    return {
      ...v,
      estadoEfetivo,
      condutorAtual,
      activeMarcha,
      activeLoan,
      isLoanOverdue,
      activeReservation,
      upcomingReservation,
      pendingAnomalias,
      hasSevereDefect,
      isOver12hWarning,
      hoursInUse,
      durationInUseLabel,
      ultimoNivelCombustivel: fuelInfo?.nivel || null,
      ultimoNivelCombustivelAt: fuelInfo?.at || null
    };
  });

  // Ordenação alfabética por matrícula
  enriched.sort((a, b) => a.matricula.localeCompare(b.matricula));

  // Seleção inteligente da viatura recomendada
  const forced = enriched.find((v) => v.is_forcada_recomendada && v.estadoEfetivo === 'DISPONIVEL');
  let recomendada: EnrichedViatura | null = forced || null;

  if (!recomendada) {
    const eligible = enriched.filter(
      (v) => v.estadoEfetivo === 'DISPONIVEL' && !v.necessita_limpeza && !v.hasSevereDefect
    );
    if (eligible.length > 0) {
      eligible.sort((a, b) => a.km_atuais - b.km_atuais);
      recomendada = eligible[0];
    } else {
      const anyAvailable = enriched
        .filter((v) => v.estadoEfetivo === 'DISPONIVEL')
        .sort((a, b) => a.km_atuais - b.km_atuais);
      recomendada = anyAvailable[0] || null;
    }
  }

  return {
    viaturas: enriched,
    recomendada,
    marchasAtivas: rawMarchasAtivas.filter((m) => !m.data_chegada),
    anomaliasPendentes: pendingAnomaliasAll,
    pedidos: rawPedidos,
    emprestimosAtivos: activeLoans
  };
}

/**
 * Carrega o snapshot completo diretamente do Supabase (sem MOCK_DATA, sem localStorage).
 */
export async function fetchFleetSnapshot(): Promise<FleetSnapshot> {
  const [vRes, mRes, pRes, aRes, eRes, fRes] = await Promise.all([
    supabase.from('viaturas').select('*').order('matricula', { ascending: true }),
    supabase.from('registos_marcha').select('*').is('data_chegada', null).order('data_saida', { ascending: false }),
    supabase.from('pedidos').select('*').order('created_at', { ascending: false }),
    supabase.from('anomalias').select('*').neq('estado_anomalia', 'RESOLVIDO').order('created_at', { ascending: false }),
    supabase.from('emprestimos_externos').select('*').order('created_at', { ascending: false }),
    supabase
      .from('registos_marcha')
      .select('viatura_id, nivel_combustivel, data_chegada, data_saida')
      .not('nivel_combustivel', 'is', null)
      .order('data_chegada', { ascending: false, nullsFirst: false })
      .order('data_saida', { ascending: false })
      .limit(100)
  ]);

  if (vRes.error) {
    throw new Error(`Erro ao carregar viaturas: ${vRes.error.message}`);
  }

  return buildFleetSnapshot(
    (vRes.data || []) as Viatura[],
    (mRes.data || []) as RegistoMarcha[],
    (pRes.data || []) as Pedido[],
    (aRes.data || []) as Anomalia[],
    (eRes.data || []) as EmprestimoExterno[],
    Date.now(),
    (fRes.data || []) as Array<Pick<RegistoMarcha, 'viatura_id' | 'nivel_combustivel' | 'data_chegada' | 'data_saida'>>
  );
}

/**
 * Subscreve atualizações em tempo real no Supabase para qualquer alteração de frota.
 */
export function subscribeFleetChanges(onChange: () => void): () => void {
  const channel = supabase
    .channel(`fleet-live-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'viaturas' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'registos_marcha' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'anomalias' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'emprestimos_externos' }, onChange)
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Carrega locais ativos (VIATURA / CHAVE) diretamente do Supabase.
 */
export async function fetchActiveLocais(): Promise<{ chaves: LocalItem[]; viaturas: LocalItem[] }> {
  const { data } = await supabase
    .from('locais')
    .select('*')
    .eq('is_ativo', true)
    .order('is_predefinido', { ascending: false })
    .order('nome', { ascending: true });

  const list = (data || []) as LocalItem[];
  return {
    chaves: list.filter((l) => l.tipo === 'CHAVE'),
    viaturas: list.filter((l) => l.tipo === 'VIATURA')
  };
}

/**
 * Devolve as matrículas das outras viaturas atualmente EM_USO pelo mesmo militar (trigrama/nome ou NIP).
 */
export function getOtherVehiclesInUseByDriver(
  viaturas: EnrichedViatura[],
  currentViaturaId: string,
  trigramaOuNome?: string,
  nip?: string
): string[] {
  const tClean = (trigramaOuNome || '').trim().toLowerCase();
  const nipClean = (nip || '').trim();
  const hasValidNip = nipClean !== '' && nipClean.toUpperCase() !== 'N/D' && nipClean.toUpperCase() !== 'ND';

  if (!tClean && !hasValidNip) return [];

  const plates = new Set<string>();
  for (const v of viaturas) {
    if (v.id === currentViaturaId) continue;
    if (v.estadoEfetivo !== 'EM_USO') continue;

    const drv = (v.condutorAtual || '').trim().toLowerCase();
    const mTrig = (v.activeMarcha?.trigrama_ou_condutor_inicio || '').trim().toLowerCase();
    const mNip = (v.activeMarcha?.nip_inicio || '').trim();

    const matchName = tClean && (drv === tClean || mTrig === tClean);
    const matchNip = hasValidNip && mNip === nipClean;

    if (matchName || matchNip) {
      plates.add(v.matricula);
    }
  }
  return Array.from(plates);
}

// =======================================================
// OPERAÇÕES ATÓMICAS DE MARCHA (RPC + Fallback Seguro)
// =======================================================

export async function iniciarMarcha(params: {
  viaturaId: string;
  condutor: string;
  nip?: string;
  destino: string;
  kmInicial: number;
  foraDaUnidade: boolean;
  passageiros?: string;
}): Promise<RegistoMarcha> {
  const nipClean = params.nip?.trim() || 'N/D';
  const condutorClean = params.condutor.trim();
  const passClean = params.passageiros?.trim() || '';

  // 1. Tenta RPC atómica
  const rpcRes = await supabase.rpc('rpc_iniciar_marcha', {
    p_viatura_id: params.viaturaId,
    p_condutor: condutorClean,
    p_nip: nipClean,
    p_destino: params.destino.trim(),
    p_km_inicial: params.kmInicial,
    p_fora_da_unidade: params.foraDaUnidade,
    p_passageiros: passClean || null
  });

  if (!rpcRes.error && rpcRes.data) {
    return rpcRes.data as RegistoMarcha;
  }

  // 2. Fallback direto nas tabelas (caso o SQL v2 ainda não tenha sido corrido)
  const nowIso = new Date().toISOString();

  await supabase
    .from('registos_marcha')
    .update({ data_chegada: nowIso, km_final: params.kmInicial, fechado_por_admin: true })
    .eq('viatura_id', params.viaturaId)
    .is('data_chegada', null);

  const insertPayload: Record<string, any> = {
    viatura_id: params.viaturaId,
    nip_inicio: nipClean,
    trigrama_ou_condutor_inicio: condutorClean,
    destino_funcao: params.destino.trim(),
    km_inicial: params.kmInicial,
    data_saida: nowIso,
    fora_da_unidade: params.foraDaUnidade,
    passageiros_trigramas: passClean || null
  };

  let { data, error } = await supabase.from('registos_marcha').insert([insertPayload]).select().single();
  if (error && (error.message.includes('fora_da_unidade') || error.message.includes('passageiros'))) {
    const { fora_da_unidade, passageiros_trigramas, ...basePayload } = insertPayload;
    const retry = await supabase.from('registos_marcha').insert([basePayload]).select().single();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw new Error(`Erro ao registar início de marcha: ${error.message}`);

  const vUpdate: Record<string, any> = {
    estado: 'EM_USO',
    km_atuais: params.kmInicial,
    localizacao_atual_chave: condutorClean
  };
  let vRes = await supabase.from('viaturas').update({ ...vUpdate, condutor_atual: condutorClean, updated_at: nowIso }).eq('id', params.viaturaId);
  if (vRes.error) {
    vRes = await supabase.from('viaturas').update(vUpdate).eq('id', params.viaturaId);
  }
  if (vRes.error) throw new Error(`Erro ao atualizar estado da viatura: ${vRes.error.message}`);

  return data as RegistoMarcha;
}

export async function alternarCondutor(params: {
  viaturaId: string;
  novoCondutor: string;
  novoNip?: string;
  condutorQueEntrega?: string;
  destino: string;
  kmAtual: number;
  foraDaUnidade: boolean;
  passageiros?: string;
}): Promise<RegistoMarcha> {
  const nipClean = params.novoNip?.trim() || 'N/D';
  const condutorClean = params.novoCondutor.trim();
  const entregaClean = params.condutorQueEntrega?.trim() || null;
  const passClean = params.passageiros?.trim() || '';

  const rpcRes = await supabase.rpc('rpc_alternar_condutor', {
    p_viatura_id: params.viaturaId,
    p_novo_condutor: condutorClean,
    p_novo_nip: nipClean,
    p_condutor_que_entrega: entregaClean,
    p_destino: params.destino.trim(),
    p_km_atual: params.kmAtual,
    p_fora_da_unidade: params.foraDaUnidade,
    p_passageiros: passClean || null
  });

  if (!rpcRes.error && rpcRes.data) {
    return rpcRes.data as RegistoMarcha;
  }

  // Fallback direto
  const nowIso = new Date().toISOString();

  await supabase
    .from('registos_marcha')
    .update({
      data_chegada: nowIso,
      km_final: params.kmAtual,
      nip_fim: nipClean,
      trigrama_ou_condutor_fim: entregaClean || condutorClean,
      localizacao_chave: `Troca para ${condutorClean}`,
      localizacao_viatura: 'Em Troca de Serviço'
    })
    .eq('viatura_id', params.viaturaId)
    .is('data_chegada', null);

  return iniciarMarcha({
    viaturaId: params.viaturaId,
    condutor: condutorClean,
    nip: nipClean,
    destino: params.destino,
    kmInicial: params.kmAtual,
    foraDaUnidade: params.foraDaUnidade,
    passageiros: passClean
  });
}

export async function finalizarMarcha(params: {
  viaturaId: string;
  condutorFim: string;
  nipFim?: string;
  kmFinal: number;
  nivelCombustivel: 'RESERVA' | '1/4' | '1/2' | '3/4' | 'CHEIO';
  litros: number;
  valor: number;
  localViatura: string;
  localChave: string;
  checkDocs: boolean;
  checkCartao: boolean;
  checkSeguranca: boolean;
  necessitaLimpeza: boolean;
}): Promise<void> {
  const nipClean = params.nipFim?.trim() || 'N/D';
  const condutorClean = params.condutorFim.trim();

  const rpcRes = await supabase.rpc('rpc_finalizar_marcha', {
    p_viatura_id: params.viaturaId,
    p_condutor_fim: condutorClean,
    p_nip_fim: nipClean,
    p_km_final: params.kmFinal,
    p_nivel_combustivel: params.nivelCombustivel,
    p_litros: params.litros,
    p_valor: params.valor,
    p_local_viatura: params.localViatura.trim(),
    p_local_chave: params.localChave.trim(),
    p_check_docs: params.checkDocs,
    p_check_cartao: params.checkCartao,
    p_check_seguranca: params.checkSeguranca,
    p_necessita_limpeza: params.necessitaLimpeza
  });

  if (!rpcRes.error) return;

  // Fallback direto
  const nowIso = new Date().toISOString();

  await supabase
    .from('registos_marcha')
    .update({
      nip_fim: nipClean,
      trigrama_ou_condutor_fim: condutorClean,
      km_final: params.kmFinal,
      nivel_combustivel: params.nivelCombustivel,
      litros_abastecidos: params.litros,
      valor_abastecido: params.valor,
      localizacao_viatura: params.localViatura.trim(),
      localizacao_chave: params.localChave.trim(),
      checklist_documentos: params.checkDocs,
      checklist_cartao: params.checkCartao,
      checklist_seguranca: params.checkSeguranca,
      necessita_limpeza: params.necessitaLimpeza,
      data_chegada: nowIso
    })
    .eq('viatura_id', params.viaturaId)
    .is('data_chegada', null);

  const vUpdate: Record<string, any> = {
    estado: 'DISPONIVEL',
    km_atuais: params.kmFinal,
    localizacao_atual_viatura: params.localViatura.trim(),
    localizacao_atual_chave: params.localChave.trim(),
    necessita_limpeza: params.necessitaLimpeza
  };

  let vRes = await supabase
    .from('viaturas')
    .update({ ...vUpdate, condutor_atual: null, updated_at: nowIso })
    .eq('id', params.viaturaId);

  if (vRes.error) {
    vRes = await supabase.from('viaturas').update(vUpdate).eq('id', params.viaturaId);
  }
  if (vRes.error) throw new Error(`Erro ao finalizar marcha na viatura: ${vRes.error.message}`);
}

export async function libertarViaturaAdmin(
  viaturaId: string,
  adminTrigrama: string,
  localViatura = 'Telheiro 991',
  localChave = 'Chaveiro 991'
): Promise<void> {
  const rpcRes = await supabase.rpc('rpc_libertar_viatura', {
    p_viatura_id: viaturaId,
    p_admin_trigrama: adminTrigrama || 'ADMIN',
    p_local_viatura: localViatura,
    p_local_chave: localChave
  });

  if (!rpcRes.error) return;

  const nowIso = new Date().toISOString();
  await supabase
    .from('registos_marcha')
    .update({
      data_chegada: nowIso,
      trigrama_ou_condutor_fim: `ADMIN:${adminTrigrama || 'LOG'}`,
      localizacao_viatura: localViatura,
      localizacao_chave: localChave,
      fechado_por_admin: true
    })
    .eq('viatura_id', viaturaId)
    .is('data_chegada', null);

  const vUpdate: Record<string, any> = {
    estado: 'DISPONIVEL',
    localizacao_atual_viatura: localViatura,
    localizacao_atual_chave: localChave
  };
  const vRes = await supabase.from('viaturas').update({ ...vUpdate, condutor_atual: null, updated_at: nowIso }).eq('id', viaturaId);
  if (vRes.error) {
    await supabase.from('viaturas').update(vUpdate).eq('id', viaturaId);
  }
}

export async function registarAbastecimento(params: {
  viaturaId: string;
  registoMarchaId?: string | null;
  nipResponsavel: string;
  tipoAbastecimento: 'UNIDADE_MILITAR' | 'POSTO_COMERCIAL';
  unidadeMilitar?: string;
  postoComercialNome?: string;
  litros: number;
  valorEuros?: number;
  kmNoAbastecimento: number;
}): Promise<RegistoAbastecimento | null> {
  const payload = {
    viatura_id: params.viaturaId,
    registo_marcha_id: params.registoMarchaId || null,
    nip_responsavel: params.nipResponsavel || 'N/D',
    tipo_abastecimento: params.tipoAbastecimento,
    unidade_militar: params.tipoAbastecimento === 'UNIDADE_MILITAR' ? params.unidadeMilitar || null : null,
    posto_comercial_nome: params.tipoAbastecimento === 'POSTO_COMERCIAL' ? params.postoComercialNome || 'Posto Comercial' : null,
    litros: params.litros,
    valor_euros: params.valorEuros || 0,
    km_no_abastecimento: params.kmNoAbastecimento
  };

  const { data, error } = await supabase.from('registos_abastecimento').insert([payload]).select().single();
  if (error) {
    throw new Error(`Erro ao registar abastecimento: ${error.message}`);
  }
  return data as RegistoAbastecimento;
}

export async function registarAuditoria(
  trigrama: string,
  categoria: string,
  acao: string,
  detalhes: string
): Promise<void> {
  try {
    await supabase.from('auditoria_logistica').insert([
      {
        trigrama: (trigrama || 'ADMIN').toUpperCase(),
        categoria,
        acao,
        detalhes
      }
    ]);
  } catch {
    // Silencioso caso a tabela auditoria_logistica ainda não exista antes da migração SQL
  }
}
