'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Car,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Wrench,
  Building,
  MapPin,
  Key,
  Plus,
  Edit2,
  Trash2,
  QrCode,
  Printer,
  Copy,
  Check,
  RotateCcw,
  RefreshCw,
  Fuel,
  Calendar
} from 'lucide-react';
import { supabase, LocalItem, Viatura } from '@/lib/supabase/client';
import { getAdminSession, UNIDADES_FORCA_AEREA } from '@/lib/utils/cookies';
import {
  fetchFleetSnapshot,
  subscribeFleetChanges,
  libertarViaturaAdmin,
  registarAbastecimento,
  registarAuditoria,
  getFuelVisualStyle,
  EnrichedViatura,
  FleetSnapshot
} from '@/lib/fleetService';

type AdminTab = 'painel' | 'viaturas' | 'locais' | 'qrcodes';

function AdminFrotaContent() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams?.get('tab') as AdminTab) || 'painel';

  const [tab, setTab] = useState<AdminTab>(
    ['painel', 'viaturas', 'locais', 'qrcodes'].includes(initialTab) ? initialTab : 'painel'
  );
  const [snapshot, setSnapshot] = useState<FleetSnapshot | null>(null);
  const [locais, setLocais] = useState<LocalItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Modal Criar/Editar Viatura
  const [vModalOpen, setVModalOpen] = useState<boolean>(false);
  const [editingV, setEditingV] = useState<Viatura | null>(null);
  const [vForm, setVForm] = useState({
    matricula: '',
    modelo: 'Nissan Navara 4x4',
    num_lugares: 5,
    tem_gancho_reboque: true,
    km_atuais: 100000,
    estado: 'DISPONIVEL' as Viatura['estado'],
    localizacao_atual_viatura: 'Telheiro 991',
    localizacao_atual_chave: 'Chaveiro 991',
    qr_code_token: '',
    km_proxima_revisao: 110000,
    data_proxima_revisao: '2027-08-02'
  });

  // Modal Abastecimento Logística
  const [refuelVtr, setRefuelVtr] = useState<EnrichedViatura | null>(null);
  const [refuelTipo, setRefuelTipo] = useState<'UNIDADE_MILITAR' | 'POSTO_COMERCIAL'>('UNIDADE_MILITAR');
  const [refuelUnidade, setRefuelUnidade] = useState<string>(UNIDADES_FORCA_AEREA[0]);
  const [refuelPosto, setRefuelPosto] = useState<string>('');
  const [refuelLitros, setRefuelLitros] = useState<number>(50);
  const [refuelValor, setRefuelValor] = useState<number>(0);
  const [refuelKm, setRefuelKm] = useState<number>(0);

  // Form Locais
  const [localEditingId, setLocalEditingId] = useState<string | null>(null);
  const [localNome, setLocalNome] = useState<string>('');
  const [localTipo, setLocalTipo] = useState<'VIATURA' | 'CHAVE'>('VIATURA');
  const [localPredef, setLocalPredef] = useState<boolean>(false);

  // QR Copy & Print mode state
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [qrPrintMode, setQrPrintMode] = useState<'TODAS' | 'VIATURAS' | 'INICIAL'>('TODAS');

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      const [snap, lRes] = await Promise.all([
        fetchFleetSnapshot(),
        supabase.from('locais').select('*').order('tipo', { ascending: true }).order('nome', { ascending: true })
      ]);
      setSnapshot(snap);
      setLocais((lRes.data || []) as LocalItem[]);
    } catch (err: any) {
      showToast('err', err?.message || 'Erro ao carregar dados.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    const unsub = subscribeFleetChanges(() => loadAll());
    const interval = setInterval(loadAll, 60000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [loadAll]);

  const viaturas = snapshot?.viaturas || [];
  const alertas12h = viaturas.filter((v) => v.isOver12hWarning);
  const emprestimosAtraso = viaturas.filter((v) => v.isLoanOverdue);
  const pendentesPedidos = (snapshot?.pedidos || []).filter((p) => p.estado_pedido === 'PENDENTE').length;
  const disponiveisCount = viaturas.filter((v) => v.estadoEfetivo === 'DISPONIVEL').length;
  const emUsoCount = viaturas.filter((v) => v.estadoEfetivo === 'EM_USO').length;
  const anomaliasCount = snapshot?.anomaliasPendentes.length || 0;

  const adminTrigrama = getAdminSession().trigrama || 'ADMIN';

  const handleForcarRecomendada = async (v: EnrichedViatura) => {
    try {
      const nextVal = !v.is_forcada_recomendada;
      await supabase.from('viaturas').update({ is_forcada_recomendada: false }).neq('id', v.id);
      const { error } = await supabase.from('viaturas').update({ is_forcada_recomendada: nextVal }).eq('id', v.id);
      if (error) throw error;
      await registarAuditoria(
        adminTrigrama,
        'VIATURAS',
        nextVal ? 'Forçar Recomendada' : 'Remover Recomendada Forçada',
        `Viatura ${v.matricula}.`
      );
      showToast('ok', nextVal ? `${v.matricula} definida como viatura recomendada.` : 'Prioridade manual removida.');
      loadAll();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleToggleLimpeza = async (v: EnrichedViatura) => {
    try {
      const nextVal = !v.necessita_limpeza;
      const update: Record<string, any> = { necessita_limpeza: nextVal };
      if (!nextVal) {
        update.data_ultima_limpeza = new Date().toISOString();
        update.limpo_por_nip = adminTrigrama;
      }
      const { error } = await supabase.from('viaturas').update(update).eq('id', v.id);
      if (error) throw error;
      await registarAuditoria(
        adminTrigrama,
        'VIATURAS',
        nextVal ? 'Marcar Limpeza Pendente' : 'Confirmar Viatura Limpa',
        `Viatura ${v.matricula}.`
      );
      showToast('ok', nextVal ? `${v.matricula} marcada para limpeza.` : `${v.matricula} marcada como limpa.`);
      loadAll();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleLibertarViatura = async (v: EnrichedViatura) => {
    if (!confirm(`Libertar a viatura ${v.matricula} e encerrar eventuais marchas em aberto?`)) return;
    try {
      await libertarViaturaAdmin(v.id, adminTrigrama);
      await registarAuditoria(
        adminTrigrama,
        'VIATURAS',
        'Libertação Manual de Viatura',
        `Viatura ${v.matricula} colocada como DISPONIVEL pela logística.`
      );
      showToast('ok', `${v.matricula} libertada e marcada como DISPONÍVEL.`);
      loadAll();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const openCreateViatura = () => {
    setEditingV(null);
    setVForm({
      matricula: '',
      modelo: 'Nissan Navara 4x4',
      num_lugares: 5,
      tem_gancho_reboque: true,
      km_atuais: 0,
      estado: 'DISPONIVEL',
      localizacao_atual_viatura: locais.find((l) => l.tipo === 'VIATURA' && l.is_predefinido)?.nome || 'Telheiro 991',
      localizacao_atual_chave: locais.find((l) => l.tipo === 'CHAVE' && l.is_predefinido)?.nome || 'Chaveiro 991',
      qr_code_token: `VTR-991-${String(viaturas.length + 1).padStart(2, '0')}`,
      km_proxima_revisao: 110000,
      data_proxima_revisao: '2027-08-02'
    });
    setVModalOpen(true);
  };

  const openEditViatura = (v: EnrichedViatura) => {
    setEditingV(v);
    setVForm({
      matricula: v.matricula,
      modelo: v.modelo,
      num_lugares: v.num_lugares,
      tem_gancho_reboque: v.tem_gancho_reboque,
      km_atuais: v.km_atuais,
      estado: v.estado,
      localizacao_atual_viatura: v.localizacao_atual_viatura,
      localizacao_atual_chave: v.localizacao_atual_chave,
      qr_code_token: v.qr_code_token,
      km_proxima_revisao: v.km_proxima_revisao || 110000,
      data_proxima_revisao: v.data_proxima_revisao || '2027-08-02'
    });
    setVModalOpen(true);
  };

  const handleSaveViatura = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        matricula: vForm.matricula.trim().toUpperCase(),
        modelo: vForm.modelo.trim(),
        num_lugares: Number(vForm.num_lugares),
        tem_gancho_reboque: vForm.tem_gancho_reboque,
        km_atuais: Number(vForm.km_atuais),
        estado: vForm.estado,
        localizacao_atual_viatura: vForm.localizacao_atual_viatura.trim(),
        localizacao_atual_chave: vForm.localizacao_atual_chave.trim(),
        qr_code_token: vForm.qr_code_token.trim() || vForm.matricula.trim().toUpperCase(),
        km_proxima_revisao: Number(vForm.km_proxima_revisao),
        data_proxima_revisao: vForm.data_proxima_revisao
      };

      if (editingV) {
        const { error } = await supabase.from('viaturas').update(payload).eq('id', editingV.id);
        if (error) throw error;
        await registarAuditoria(adminTrigrama, 'VIATURAS', 'Edição de Viatura', `Atualizada ${payload.matricula}.`);
        showToast('ok', `Viatura ${payload.matricula} atualizada.`);
      } else {
        const { error } = await supabase.from('viaturas').insert([payload]);
        if (error) throw error;
        await registarAuditoria(adminTrigrama, 'VIATURAS', 'Nova Viatura', `Criada ${payload.matricula}.`);
        showToast('ok', `Viatura ${payload.matricula} adicionada à frota.`);
      }

      setVModalOpen(false);
      loadAll();
    } catch (err: any) {
      showToast('err', err.message || 'Erro ao gravar viatura.');
    }
  };

  const handleDeleteViatura = async (v: EnrichedViatura) => {
    if (!confirm(`Apagar permanentemente a viatura ${v.matricula}? Esta ação remove também o histórico ligado.`)) return;
    try {
      const { error } = await supabase.from('viaturas').delete().eq('id', v.id);
      if (error) throw error;
      await registarAuditoria(adminTrigrama, 'VIATURAS', 'Eliminação de Viatura', `Removida ${v.matricula}.`);
      showToast('ok', `Viatura ${v.matricula} removida.`);
      loadAll();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleAdminRefuel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refuelVtr) return;
    try {
      await registarAbastecimento({
        viaturaId: refuelVtr.id,
        nipResponsavel: adminTrigrama,
        tipoAbastecimento: refuelTipo,
        unidadeMilitar: refuelUnidade,
        postoComercialNome: refuelPosto,
        litros: refuelLitros,
        valorEuros: refuelValor,
        kmNoAbastecimento: refuelKm || refuelVtr.km_atuais
      });
      await registarAuditoria(
        adminTrigrama,
        'VIATURAS',
        'Abastecimento Registado',
        `${refuelVtr.matricula}: ${refuelLitros}L (${refuelValor}€).`
      );
      showToast('ok', `Abastecimento de ${refuelLitros}L registado em ${refuelVtr.matricula}.`);
      setRefuelVtr(null);
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleSaveLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!localNome.trim()) return;
    try {
      if (localPredef) {
        await supabase.from('locais').update({ is_predefinido: false }).eq('tipo', localTipo);
      }
      if (localEditingId) {
        const { error } = await supabase
          .from('locais')
          .update({ nome: localNome.trim(), tipo: localTipo, is_predefinido: localPredef })
          .eq('id', localEditingId);
        if (error) throw error;
        showToast('ok', 'Local atualizado.');
      } else {
        const { error } = await supabase
          .from('locais')
          .insert([{ nome: localNome.trim(), tipo: localTipo, is_predefinido: localPredef, is_ativo: true }]);
        if (error) throw error;
        showToast('ok', 'Novo local adicionado.');
      }
      setLocalEditingId(null);
      setLocalNome('');
      setLocalPredef(false);
      loadAll();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleDeleteLocal = async (id: string, nome: string) => {
    if (!confirm(`Remover o local "${nome}"?`)) return;
    try {
      const { error } = await supabase.from('locais').delete().eq('id', id);
      if (error) throw error;
      showToast('ok', `Local "${nome}" removido.`);
      loadAll();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleCopyQrUrl = (token: string) => {
    const url = token === '__HOME__' ? `${window.location.origin}/recomendada` : `${window.location.origin}/chave/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navegação do Módulo 1 */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'painel', label: 'Painel ao Vivo', icon: Sparkles },
              { id: 'viaturas', label: `Gerir Viaturas (${viaturas.length})`, icon: Car },
              { id: 'locais', label: `Locais (${locais.length})`, icon: MapPin },
              { id: 'qrcodes', label: 'Etiquetas QR / NFC', icon: QrCode }
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center space-x-1.5 border transition-colors ${
                  tab === item.id
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={loadAll}
          className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 flex items-center space-x-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Atualizar</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold border print:hidden ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-xs font-mono text-slate-400">A carregar frota...</div>
      ) : (
        <>
          {/* TAB 1: PAINEL AO VIVO */}
          {tab === 'painel' && (
            <div className="space-y-6">
              {/* KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="p-4 rounded-xl glass-card border border-emerald-500/30">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Disponíveis</span>
                  <span className="text-2xl font-black text-emerald-400 font-mono block">{disponiveisCount}</span>
                </div>
                <div className="p-4 rounded-xl glass-card border border-blue-500/30">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Em Uso</span>
                  <span className="text-2xl font-black text-blue-400 font-mono block">{emUsoCount}</span>
                </div>
                <div
                  className={`p-4 rounded-xl glass-card border ${
                    alertas12h.length > 0 ? 'border-orange-500/80 bg-orange-950/40' : 'border-slate-800'
                  }`}
                >
                  <span className="text-[10px] font-mono text-orange-300 uppercase">Alerta +12h</span>
                  <span className="text-2xl font-black text-orange-400 font-mono block">{alertas12h.length}</span>
                </div>
                <Link
                  href="/admin/reservas"
                  className="p-4 rounded-xl glass-card border border-amber-500/30 hover:border-amber-400 transition-colors"
                >
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Pedidos Pendentes</span>
                  <span className="text-2xl font-black text-amber-400 font-mono block">{pendentesPedidos}</span>
                </Link>
                <Link
                  href="/admin/anomalias"
                  className="p-4 rounded-xl glass-card border border-rose-500/30 hover:border-rose-400 transition-colors"
                >
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Anomalias Abertas</span>
                  <span className="text-2xl font-black text-rose-400 font-mono block">{anomaliasCount}</span>
                </Link>
              </div>

              {/* Alertas Críticos (+12h em uso sem reserva & Empréstimos em atraso) */}
              {alertas12h.length > 0 && (
                <div className="p-4 rounded-2xl bg-orange-950/60 border-2 border-orange-500/80 space-y-3">
                  <div className="flex items-center space-x-2 text-orange-300 font-bold text-sm">
                    <Clock className="w-5 h-5 text-orange-400" />
                    <span>Viaturas em Uso há Mais de 12 Horas (sem alterações nem reserva ativa)</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {alertas12h.map((v) => (
                      <div
                        key={v.id}
                        className="p-3 rounded-xl bg-slate-950/70 border border-orange-500/50 flex items-center justify-between gap-3"
                      >
                        <div className="text-xs">
                          <span className="font-mono font-black text-base text-orange-300">{v.matricula}</span>
                          <p className="text-slate-200 font-semibold">
                            Condutor: {v.condutorAtual || 'N/D'} &bull; Há {v.durationInUseLabel}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {v.activeMarcha?.destino_funcao || 'Sem destino registado'}
                          </p>
                        </div>
                        <button
                          onClick={() => handleLibertarViatura(v)}
                          className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center space-x-1 flex-shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Libertar</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {emprestimosAtraso.length > 0 && (
                <div className="p-4 rounded-2xl bg-rose-950/60 border-2 border-rose-500/80 space-y-2">
                  <div className="flex items-center space-x-2 text-rose-300 font-bold text-sm">
                    <AlertTriangle className="w-5 h-5 text-rose-400 animate-pulse" />
                    <span>Cedências Externas em Atraso ({emprestimosAtraso.length})</span>
                  </div>
                  {emprestimosAtraso.map((v) => (
                    <div key={v.id} className="text-xs text-rose-200 flex items-center justify-between">
                      <span>
                        <strong>{v.matricula}</strong> &mdash; {v.activeLoan?.entidade_externa} (previsto:{' '}
                        {v.activeLoan ? new Date(v.activeLoan.data_fim_prevista).toLocaleString('pt-PT') : ''})
                      </span>
                      <Link href="/admin/emprestimos" className="underline font-bold text-rose-300">
                        Gerir Cedência
                      </Link>
                    </div>
                  ))}
                </div>
              )}

              {/* Grelha Operacional das Viaturas */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {viaturas.map((v) => (
                  <div
                    key={v.id}
                    className={`p-5 rounded-2xl border space-y-3 ${
                      v.isOver12hWarning
                        ? 'bg-orange-950/40 border-orange-500/80'
                        : 'glass-panel border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-black text-xl text-white">{v.matricula}</span>
                        <p className="text-xs text-slate-400">{v.modelo}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${
                          v.isOver12hWarning
                            ? 'bg-orange-500/20 text-orange-300 border-orange-500/60'
                            : v.estadoEfetivo === 'DISPONIVEL'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : v.estadoEfetivo === 'EM_USO'
                            ? 'bg-blue-950 text-blue-300 border-blue-700'
                            : 'bg-rose-950 text-rose-300 border-rose-700'
                        }`}
                      >
                        {v.isOver12hWarning ? `+12H (${v.durationInUseLabel})` : v.estadoEfetivo}
                      </span>
                    </div>

                    <div className="text-xs font-mono space-y-1 text-slate-300">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Odómetro:</span>
                        <span className="font-bold text-emerald-400">{v.km_atuais.toLocaleString()} KM</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">{v.estadoEfetivo === 'EM_USO' ? 'Condutor:' : 'Chave:'}</span>
                        <span className="font-semibold">
                          {v.estadoEfetivo === 'EM_USO' ? v.condutorAtual || 'N/D' : v.localizacao_atual_chave}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Estacionamento:</span>
                        <span>{v.localizacao_atual_viatura}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Combustível (últ.):</span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                            getFuelVisualStyle(v.ultimoNivelCombustivel).badgeClasses
                          }`}
                        >
                          {getFuelVisualStyle(v.ultimoNivelCombustivel).label}
                        </span>
                      </div>
                      {v.estadoEfetivo === 'EM_USO' && v.durationInUseLabel && (
                        <div className="flex justify-between">
                          <span className="text-slate-500">Tempo em uso:</span>
                          <span className={v.isOver12hWarning ? 'text-orange-300 font-bold' : 'text-blue-300'}>
                            {v.durationInUseLabel}
                          </span>
                        </div>
                      )}
                      {v.activeReservation && (
                        <div className="flex items-center space-x-1 text-amber-300 pt-1">
                          <Calendar className="w-3.5 h-3.5" />
                          <span className="truncate">
                            Reserva: {v.activeReservation.posto} {v.activeReservation.nome_utilizador}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800">
                      <button
                        onClick={() => handleForcarRecomendada(v)}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold border ${
                          v.is_forcada_recomendada
                            ? 'bg-emerald-600 text-white border-emerald-400'
                            : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                        }`}
                      >
                        {v.is_forcada_recomendada ? '★ Recomendada' : 'Forçar Rec.'}
                      </button>

                      <button
                        onClick={() => handleToggleLimpeza(v)}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold border ${
                          v.necessita_limpeza
                            ? 'bg-amber-600/30 text-amber-300 border-amber-500/50'
                            : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                        }`}
                      >
                        {v.necessita_limpeza ? 'Marcar Limpa' : 'Sinalizar Suja'}
                      </button>

                      {v.estadoEfetivo !== 'DISPONIVEL' && (
                        <button
                          onClick={() => handleLibertarViatura(v)}
                          className="px-2.5 py-1 rounded text-[11px] font-bold bg-blue-950 text-blue-300 border border-blue-700 hover:bg-blue-900"
                        >
                          Libertar
                        </button>
                      )}

                      <Link
                        href={`/chave/${v.qr_code_token}`}
                        className="ml-auto px-2.5 py-1 rounded text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200"
                      >
                        Abrir
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: GERIR VIATURAS */}
          {tab === 'viaturas' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-200 uppercase">Gestão Completa da Frota</h2>
                <button
                  onClick={openCreateViatura}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nova Viatura</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl glass-panel border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 font-mono uppercase">
                    <tr>
                      <th className="px-4 py-3">Matrícula / Modelo</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3">Combustível</th>
                      <th className="px-4 py-3">KM / Revisão</th>
                      <th className="px-4 py-3">Local / Chave</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {viaturas.map((v) => (
                      <tr key={v.id} className={v.isOver12hWarning ? 'bg-orange-950/30' : 'hover:bg-slate-900/40'}>
                        <td className="px-4 py-3">
                          <span className="font-mono font-black text-white">{v.matricula}</span>
                          <span className="block text-slate-400">
                            {v.modelo} &bull; {v.num_lugares} lug. {v.tem_gancho_reboque ? '• Reboque' : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                              v.isOver12hWarning
                                ? 'bg-orange-500/20 text-orange-300 border-orange-500/60'
                                : v.estadoEfetivo === 'DISPONIVEL'
                                ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                                : v.estadoEfetivo === 'EM_USO'
                                ? 'bg-blue-950 text-blue-300 border-blue-700'
                                : 'bg-rose-950 text-rose-300 border-rose-700'
                            }`}
                          >
                            {v.isOver12hWarning ? `+12H (${v.durationInUseLabel})` : v.estadoEfetivo}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                              getFuelVisualStyle(v.ultimoNivelCombustivel).badgeClasses
                            }`}
                          >
                            {getFuelVisualStyle(v.ultimoNivelCombustivel).label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          <span className="text-emerald-400 font-bold">{v.km_atuais.toLocaleString()} km</span>
                          <span className="block text-[10px] text-slate-400">
                            Rev: {(v.km_proxima_revisao || 0).toLocaleString()} km | {v.data_proxima_revisao || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="block text-slate-200">{v.localizacao_atual_viatura}</span>
                          <span className="text-[11px] text-slate-400">
                            Chave: {v.estadoEfetivo === 'EM_USO' ? v.condutorAtual || 'N/D' : v.localizacao_atual_chave}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              onClick={() => {
                                setRefuelVtr(v);
                                setRefuelKm(v.km_atuais);
                              }}
                              title="Registar Abastecimento"
                              className="p-1.5 rounded-lg bg-amber-950 text-amber-300 border border-amber-700/60 hover:bg-amber-900"
                            >
                              <Fuel className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openEditViatura(v)}
                              title="Editar Viatura"
                              className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteViatura(v)}
                              title="Eliminar Viatura"
                              className="p-1.5 rounded-lg bg-rose-950 text-rose-300 border border-rose-700/60 hover:bg-rose-900"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: LOCAIS (PARQUE & CHAVEIRO) */}
          {tab === 'locais' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleSaveLocal}
                className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-4 h-fit"
              >
                <h2 className="text-sm font-bold text-white uppercase">
                  {localEditingId ? 'Editar Local' : 'Adicionar Novo Local'}
                </h2>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nome do Local *</label>
                  <input
                    type="text"
                    required
                    value={localNome}
                    onChange={(e) => setLocalNome(e.target.value)}
                    placeholder="Ex: Telheiro 991 ou Chaveiro 991"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Tipo</label>
                  <select
                    value={localTipo}
                    onChange={(e) => setLocalTipo(e.target.value as 'VIATURA' | 'CHAVE')}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"
                  >
                    <option value="VIATURA">Estacionamento de Viatura</option>
                    <option value="CHAVE">Local de Chaveiro</option>
                  </select>
                </div>
                <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={localPredef}
                    onChange={(e) => setLocalPredef(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Definir como opção pré-definida</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase"
                  >
                    {localEditingId ? 'Atualizar' : 'Adicionar'}
                  </button>
                  {localEditingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocalEditingId(null);
                        setLocalNome('');
                        setLocalPredef(false);
                      }}
                      className="px-3 py-2.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(['VIATURA', 'CHAVE'] as const).map((tipo) => (
                  <div key={tipo} className="p-4 rounded-2xl glass-panel border border-slate-800 space-y-3">
                    <h3 className="text-xs font-mono font-bold text-emerald-400 uppercase flex items-center space-x-1.5">
                      {tipo === 'VIATURA' ? <Car className="w-4 h-4" /> : <Key className="w-4 h-4" />}
                      <span>{tipo === 'VIATURA' ? 'Estacionamentos' : 'Chaveiros'}</span>
                    </h3>
                    <div className="space-y-2">
                      {locais
                        .filter((l) => l.tipo === tipo)
                        .map((l) => (
                          <div
                            key={l.id}
                            className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-semibold text-slate-100">{l.nome}</span>
                              {l.is_predefinido && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                                  Padrão
                                </span>
                              )}
                            </div>
                            <div className="flex items-center space-x-1">
                              <button
                                onClick={() => {
                                  setLocalEditingId(l.id);
                                  setLocalNome(l.nome);
                                  setLocalTipo(l.tipo);
                                  setLocalPredef(l.is_predefinido);
                                }}
                                className="p-1 text-slate-400 hover:text-white"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteLocal(l.id, l.nome)}
                                className="p-1 text-rose-400 hover:text-rose-300"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: ETIQUETAS QR / NFC */}
          {tab === 'qrcodes' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <div>
                  <h2 className="text-sm font-bold text-white uppercase">Etiquetas QR Code & Página Inicial (A4)</h2>
                  <p className="text-xs text-slate-400">
                    Imprima as etiquetas individuais das viaturas e uma folha A4 dedicada com o QR Code para a página inicial (Viatura Recomendada).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-[11px] font-bold">
                    {(
                      [
                        { id: 'TODAS', label: 'Todas as Páginas' },
                        { id: 'VIATURAS', label: 'Só Viaturas' },
                        { id: 'INICIAL', label: 'Só Página Inicial' }
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setQrPrintMode(m.id)}
                        className={`px-2.5 py-1.5 rounded-md transition-colors ${
                          qrPrintMode === m.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-2"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Imprimir Folha A4</span>
                  </button>
                </div>
              </div>

              {/* Página 1: Etiquetas Individuais das Viaturas */}
              {qrPrintMode !== 'INICIAL' && (
                <div className="space-y-3">
                  <h3 className="text-xs font-mono font-bold text-slate-400 uppercase print:hidden">
                    Etiquetas das Viaturas ({viaturas.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {viaturas.map((v) => {
                      const fullUrl =
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/chave/${v.qr_code_token}`
                          : `/chave/${v.qr_code_token}`;
                      const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
                        fullUrl
                      )}`;

                      return (
                        <div
                          key={v.id}
                          className="p-5 rounded-2xl bg-white text-slate-900 border border-slate-300 flex flex-col items-center text-center space-y-3 break-inside-avoid"
                        >
                          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-500">
                            ESQUADRA 991 &bull; FROTA
                          </span>
                          <span className="font-mono font-black text-2xl tracking-widest">{v.matricula}</span>
                          <span className="text-xs text-slate-600">{v.modelo}</span>
                          <img src={qrImgUrl} alt={`QR ${v.matricula}`} className="w-40 h-40 border p-1 rounded-lg" />
                          <span className="text-[10px] font-mono text-slate-500 break-all">{v.qr_code_token}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyQrUrl(v.qr_code_token)}
                            className="print:hidden w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center space-x-1.5"
                          >
                            {copiedToken === v.qr_code_token ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Link NFC Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copiar URL para Tag NFC</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Página Dedicada: Cartaz A4 com QR Code para a Página Inicial (Viatura Recomendada & Frota) */}
              {qrPrintMode !== 'VIATURAS' && (() => {
                const homeUrl =
                  typeof window !== 'undefined' ? `${window.location.origin}/recomendada` : '/recomendada';
                const homeQrImg = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(
                  homeUrl
                )}`;

                return (
                  <div className={`space-y-3 ${qrPrintMode === 'TODAS' ? 'print:break-before-page' : ''}`}>
                    <h3 className="text-xs font-mono font-bold text-emerald-400 uppercase print:hidden">
                      Folha A4 Dedicada &mdash; Página Inicial (Viatura Recomendada & Estado da Frota)
                    </h3>

                    <div className="max-w-xl mx-auto p-10 rounded-3xl bg-white text-slate-900 border-2 border-slate-300 shadow-xl flex flex-col items-center text-center space-y-5">
                      <div className="space-y-1">
                        <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-mono font-bold uppercase tracking-widest">
                          Força Aérea Portuguesa &bull; Esquadra 991
                        </span>
                        <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 uppercase pt-2">
                          Viatura Recomendada & Frota
                        </h3>
                        <p className="text-sm text-slate-600 max-w-md mx-auto">
                          Aponte a câmara do telemóvel para este QR Code para abrir a página inicial, ver a viatura recomendada e consultar todas as viaturas em tempo real.
                        </p>
                      </div>

                      <div className="p-4 rounded-2xl border-2 border-slate-200 bg-white">
                        <img
                          src={homeQrImg}
                          alt="QR Code Página Inicial - Viatura Recomendada"
                          className="w-64 h-64"
                        />
                      </div>

                      <div className="space-y-1">
                        <p className="text-xs font-mono font-bold text-slate-700 break-all">{homeUrl}</p>
                        <p className="text-[11px] text-slate-500">
                          Afixar junto ao Chaveiro 991 / Quadro de Transportes
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyQrUrl('__HOME__')}
                        className="print:hidden px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center space-x-2"
                      >
                        {copiedToken === '__HOME__' ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-400" />
                            <span>Link da Página Inicial Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>Copiar URL da Página Inicial</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </>
      )}

      {/* MODAL CRIAR / EDITAR VIATURA */}
      {vModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveViatura}
            className="max-w-lg w-full p-6 rounded-2xl bg-slate-900 border border-slate-700 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-base font-bold text-white uppercase">
              {editingV ? `Editar Viatura ${editingV.matricula}` : 'Nova Viatura'}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Matrícula *</label>
                <input
                  type="text"
                  required
                  value={vForm.matricula}
                  onChange={(e) => setVForm({ ...vForm, matricula: e.target.value.toUpperCase() })}
                  placeholder="AM-96-11"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Token QR / NFC *</label>
                <input
                  type="text"
                  required
                  value={vForm.qr_code_token}
                  onChange={(e) => setVForm({ ...vForm, qr_code_token: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Modelo *</label>
                <input
                  type="text"
                  required
                  value={vForm.modelo}
                  onChange={(e) => setVForm({ ...vForm, modelo: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Estado</label>
                <select
                  value={vForm.estado}
                  onChange={(e) => setVForm({ ...vForm, estado: e.target.value as Viatura['estado'] })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm"
                >
                  <option value="DISPONIVEL">DISPONIVEL</option>
                  <option value="EM_USO">EM_USO</option>
                  <option value="MANUTENCAO">MANUTENCAO</option>
                  <option value="EMPRESTADA_EXTERNO">EMPRESTADA_EXTERNO</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">KM Atuais</label>
                <input
                  type="number"
                  value={vForm.km_atuais}
                  onChange={(e) => setVForm({ ...vForm, km_atuais: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-emerald-400 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Próx. Revisão (KM)</label>
                <input
                  type="number"
                  value={vForm.km_proxima_revisao}
                  onChange={(e) => setVForm({ ...vForm, km_proxima_revisao: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Data Revisão</label>
                <input
                  type="date"
                  value={vForm.data_proxima_revisao}
                  onChange={(e) => setVForm({ ...vForm, data_proxima_revisao: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Local Viatura</label>
                <input
                  type="text"
                  value={vForm.localizacao_atual_viatura}
                  onChange={(e) => setVForm({ ...vForm, localizacao_atual_viatura: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Local Chave</label>
                <input
                  type="text"
                  value={vForm.localizacao_atual_chave}
                  onChange={(e) => setVForm({ ...vForm, localizacao_atual_chave: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Lugares</label>
                <input
                  type="number"
                  value={vForm.num_lugares}
                  onChange={(e) => setVForm({ ...vForm, num_lugares: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm"
                />
              </div>
              <label className="flex items-center space-x-2 text-xs text-slate-300 mt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vForm.tem_gancho_reboque}
                  onChange={(e) => setVForm({ ...vForm, tem_gancho_reboque: e.target.checked })}
                  className="accent-emerald-500"
                />
                <span>Tem Gancho de Reboque</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVModalOpen(false)}
                className="py-2.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                Guardar Viatura
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL ABASTECIMENTO ADMIN */}
      {refuelVtr && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAdminRefuel}
            className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-amber-500/50 space-y-4"
          >
            <h2 className="text-base font-bold text-amber-300 uppercase">
              Abastecimento &mdash; {refuelVtr.matricula}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRefuelTipo('UNIDADE_MILITAR')}
                className={`py-2 rounded-lg text-xs font-bold border ${
                  refuelTipo === 'UNIDADE_MILITAR'
                    ? 'bg-emerald-600 text-white border-emerald-400'
                    : 'bg-slate-950 text-slate-400 border-slate-800'
                }`}
              >
                Unidade Militar
              </button>
              <button
                type="button"
                onClick={() => setRefuelTipo('POSTO_COMERCIAL')}
                className={`py-2 rounded-lg text-xs font-bold border ${
                  refuelTipo === 'POSTO_COMERCIAL'
                    ? 'bg-amber-600 text-white border-amber-400'
                    : 'bg-slate-950 text-slate-400 border-slate-800'
                }`}
              >
                Posto Comercial
              </button>
            </div>
            {refuelTipo === 'UNIDADE_MILITAR' ? (
              <select
                value={refuelUnidade}
                onChange={(e) => setRefuelUnidade(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
              >
                {UNIDADES_FORCA_AEREA.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={refuelPosto}
                onChange={(e) => setRefuelPosto(e.target.value)}
                placeholder="Nome do Posto Comercial"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
              />
            )}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Litros</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={refuelLitros}
                  onChange={(e) => setRefuelLitros(Number(e.target.value))}
                  className="w-full px-2 py-2 rounded bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Valor (€)</label>
                <input
                  type="number"
                  step="0.01"
                  value={refuelValor}
                  onChange={(e) => setRefuelValor(Number(e.target.value))}
                  className="w-full px-2 py-2 rounded bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">KM</label>
                <input
                  type="number"
                  value={refuelKm}
                  onChange={(e) => setRefuelKm(Number(e.target.value))}
                  className="w-full px-2 py-2 rounded bg-slate-950 border border-slate-700 text-emerald-400 text-xs font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRefuelVtr(null)}
                className="py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
              >
                Registar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-xs font-mono text-slate-400">A carregar...</div>}>
      <AdminFrotaContent />
    </Suspense>
  );
}
