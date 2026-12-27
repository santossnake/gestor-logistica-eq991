'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Search,
  Truck,
  Check,
  AlertCircle,
  Mail
} from 'lucide-react';
import { supabase, Pedido } from '@/lib/supabase/client';
import { POSTOS_FORCA_AEREA, getAdminSession, isReservationOverlapping } from '@/lib/utils/cookies';
import { fetchFleetSnapshot, registarAuditoria, EnrichedViatura } from '@/lib/fleetService';

export default function AdminReservasPage() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [viaturas, setViaturas] = useState<EnrichedViatura[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [filtroEstado, setFiltroEstado] = useState<string>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal Criar Reserva Manual
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [form, setForm] = useState({
    nome_utilizador: '',
    nip: '',
    posto: 'TEN',
    email: '',
    data_inicio: '',
    data_fim: '',
    destino: '',
    motivo: '',
    necessita_reboque: false,
    viatura_id: '',
    estado_pedido: 'APROVADO' as Pedido['estado_pedido']
  });

  // Modal Aprovar Pedido Pendente (escolher viatura)
  const [approvingPedido, setApprovingPedido] = useState<Pedido | null>(null);
  const [approveViaturaId, setApproveViaturaId] = useState<string>('');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadData = useCallback(async () => {
    try {
      const snap = await fetchFleetSnapshot();
      setViaturas(snap.viaturas);
      setPedidos(snap.pedidos);
      if (snap.viaturas.length > 0 && !form.viatura_id) {
        setForm((f) => ({ ...f, viatura_id: snap.viaturas[0].id }));
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Erro ao carregar reservas.');
    } finally {
      setLoading(false);
    }
  }, [form.viatura_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const adminTrigrama = getAdminSession().trigrama || 'ADMIN';

  const hasOverlap = (viaturaId: string, start: string, end: string, excludePedidoId?: string) => {
    return pedidos.some(
      (p) =>
        p.id !== excludePedidoId &&
        p.viatura_id === viaturaId &&
        p.estado_pedido === 'APROVADO' &&
        isReservationOverlapping(start, end, p.data_inicio, p.data_fim)
    );
  };

  const handleConfirmApprove = async () => {
    if (!approvingPedido || !approveViaturaId) return;

    if (hasOverlap(approveViaturaId, approvingPedido.data_inicio, approvingPedido.data_fim, approvingPedido.id)) {
      showToast('err', 'Esta viatura já tem outra reserva aprovada em horário sobreposto.');
      return;
    }

    try {
      const { error } = await supabase
        .from('pedidos')
        .update({ estado_pedido: 'APROVADO', viatura_id: approveViaturaId })
        .eq('id', approvingPedido.id);
      if (error) throw error;

      const vtr = viaturas.find((v) => v.id === approveViaturaId);
      const linkMarcha = vtr ? `${window.location.origin}/chave/${vtr.qr_code_token}` : `${window.location.origin}/recomendada`;

      fetch('/api/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'APROVACAO_PEDIDO',
          emailDestinatario: approvingPedido.email,
          nome: `${approvingPedido.posto} ${approvingPedido.nome_utilizador}`,
          destino: approvingPedido.destino,
          matricula: vtr?.matricula,
          qrToken: vtr?.qr_code_token,
          linkMarcha
        })
      }).catch(() => {});

      await registarAuditoria(
        adminTrigrama,
        'RESERVAS',
        'Aprovação de Reserva',
        `Pedido de ${approvingPedido.posto} ${approvingPedido.nome_utilizador} aprovado com viatura ${vtr?.matricula || ''}.`
      );

      setApprovingPedido(null);
      showToast('ok', `Reserva aprovada e atribuída à viatura ${vtr?.matricula || ''}.`);
      loadData();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleUpdateEstado = async (p: Pedido, novoEstado: Pedido['estado_pedido']) => {
    try {
      const { error } = await supabase.from('pedidos').update({ estado_pedido: novoEstado }).eq('id', p.id);
      if (error) throw error;
      await registarAuditoria(
        adminTrigrama,
        'RESERVAS',
        `Reserva ${novoEstado}`,
        `Pedido de ${p.posto} ${p.nome_utilizador} (${p.destino}) alterado para ${novoEstado}.`
      );
      showToast('ok', `Pedido marcado como ${novoEstado}.`);
      loadData();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleDeletePedido = async (p: Pedido) => {
    if (!confirm(`Apagar permanentemente a reserva de ${p.nome_utilizador}?`)) return;
    try {
      const { error } = await supabase.from('pedidos').delete().eq('id', p.id);
      if (error) throw error;
      await registarAuditoria(adminTrigrama, 'RESERVAS', 'Eliminação de Reserva', `Removido pedido de ${p.nome_utilizador}.`);
      showToast('ok', 'Reserva removida.');
      loadData();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome_utilizador || !form.data_inicio || !form.data_fim || !form.destino) {
      showToast('err', 'Preencha todos os campos obrigatórios.');
      return;
    }

    const startIso = new Date(form.data_inicio).toISOString();
    const endIso = new Date(form.data_fim).toISOString();

    if (form.estado_pedido === 'APROVADO' && form.viatura_id && hasOverlap(form.viatura_id, startIso, endIso)) {
      showToast('err', 'Existe uma reserva aprovada em horário sobreposto para esta viatura.');
      return;
    }

    try {
      const { error } = await supabase.from('pedidos').insert([
        {
          nome_utilizador: form.nome_utilizador.trim(),
          nip: form.nip.trim() || 'N/D',
          posto: form.posto,
          email: form.email.trim() || 'logistica.eq991@emfa.gov.pt',
          data_inicio: startIso,
          data_fim: endIso,
          destino: form.destino.trim(),
          motivo: form.motivo.trim() || 'Reserva direta pela Logística',
          necessita_reboque: form.necessita_reboque,
          viatura_id: form.viatura_id || null,
          estado_pedido: form.estado_pedido
        }
      ]);
      if (error) throw error;

      await registarAuditoria(
        adminTrigrama,
        'RESERVAS',
        'Nova Reserva Manual',
        `Criada reserva para ${form.posto} ${form.nome_utilizador} (${form.destino}).`
      );
      setIsModalOpen(false);
      showToast('ok', 'Reserva criada com sucesso.');
      loadData();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const pedidosFiltrados = pedidos.filter((p) => {
    if (filtroEstado !== 'TODOS' && p.estado_pedido !== filtroEstado) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.nome_utilizador.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        p.destino.toLowerCase().includes(q) ||
        p.motivo.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openMailClient = (p: Pedido) => {
    const vtr = viaturas.find((v) => v.id === p.viatura_id);
    const subject = encodeURIComponent(`Esquadra 991 - Reserva de Viatura (${vtr?.matricula || p.destino})`);
    const body = encodeURIComponent(
      `Exmo. ${p.posto} ${p.nome_utilizador},\n\nRelativamente à sua reserva para ${p.destino} (${new Date(
        p.data_inicio
      ).toLocaleString('pt-PT')} a ${new Date(p.data_fim).toLocaleString('pt-PT')}):\nViatura atribuída: ${
        vtr?.matricula || 'A definir'
      }\nEstado: ${p.estado_pedido}\n\nLogística EQ991`
    );
    window.open(`mailto:${p.email}?subject=${subject}&body=${body}`, '_blank');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100 uppercase tracking-wider">Gestão de Reservas</h1>
            <p className="text-xs text-slate-400">
              Aprovar pedidos, verificar sobreposições e atribuir viaturas (reservas aprovadas suprimem o alerta +12h).
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            const now = new Date();
            const later = new Date(now.getTime() + 4 * 3600000);
            const fmt = (d: Date) =>
              `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
                2,
                '0'
              )}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            setForm((f) => ({
              ...f,
              nome_utilizador: '',
              nip: '',
              email: '',
              destino: '',
              motivo: '',
              data_inicio: fmt(now),
              data_fim: fmt(later),
              viatura_id: viaturas[0]?.id || ''
            }));
            setIsModalOpen(true);
          }}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Nova Reserva Manual</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold border flex items-center space-x-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Filtros */}
      <div className="p-4 rounded-xl glass-panel border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Pesquisar militar, NIP ou destino..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['TODOS', 'PENDENTE', 'APROVADO', 'CONCLUIDO', 'REJEITADO'] as const).map((est) => (
            <button
              key={est}
              onClick={() => setFiltroEstado(est)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold ${
                filtroEstado === est ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {est}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Reservas */}
      {loading ? (
        <div className="py-12 text-center text-xs font-mono text-slate-400">A carregar reservas...</div>
      ) : pedidosFiltrados.length === 0 ? (
        <div className="p-8 rounded-2xl glass-panel border border-slate-800 text-center text-xs text-slate-500 font-mono">
          Nenhuma reserva encontrada para os filtros selecionados.
        </div>
      ) : (
        <div className="space-y-3">
          {pedidosFiltrados.map((p) => {
            const vtr = viaturas.find((v) => v.id === p.viatura_id);
            return (
              <div
                key={p.id}
                className="p-4 rounded-2xl glass-panel border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                        p.estado_pedido === 'APROVADO'
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          : p.estado_pedido === 'PENDENTE'
                          ? 'bg-amber-950 text-amber-300 border-amber-700'
                          : p.estado_pedido === 'CONCLUIDO'
                          ? 'bg-blue-950 text-blue-300 border-blue-700'
                          : 'bg-rose-950 text-rose-300 border-rose-700'
                      }`}
                    >
                      {p.estado_pedido}
                    </span>
                    <span className="font-bold text-white text-sm">
                      {p.posto} {p.nome_utilizador}
                    </span>
                    <span className="font-mono text-slate-400">[{p.nip}]</span>
                    {vtr && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono font-bold">
                        {vtr.matricula}
                      </span>
                    )}
                    {p.necessita_reboque && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 flex items-center space-x-1">
                        <Truck className="w-3 h-3" />
                        <span>Reboque</span>
                      </span>
                    )}
                  </div>
                  <p className="text-slate-300">
                    <strong>Destino:</strong> {p.destino} &mdash; <span className="text-slate-400">{p.motivo}</span>
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {new Date(p.data_inicio).toLocaleString('pt-PT')} &rarr; {new Date(p.data_fim).toLocaleString('pt-PT')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {p.estado_pedido === 'PENDENTE' && (
                    <>
                      <button
                        onClick={() => {
                          setApprovingPedido(p);
                          setApproveViaturaId(
                            p.viatura_id ||
                              viaturas.find((v) => !p.necessita_reboque || v.tem_gancho_reboque)?.id ||
                              viaturas[0]?.id ||
                              ''
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aprovar</span>
                      </button>
                      <button
                        onClick={() => handleUpdateEstado(p, 'REJEITADO')}
                        className="px-3 py-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 border border-rose-700 text-rose-200 text-xs font-bold flex items-center space-x-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Rejeitar</span>
                      </button>
                    </>
                  )}
                  {p.estado_pedido === 'APROVADO' && (
                    <button
                      onClick={() => handleUpdateEstado(p, 'CONCLUIDO')}
                      className="px-3 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 border border-blue-700 text-blue-200 text-xs font-bold flex items-center space-x-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Concluir</span>
                    </button>
                  )}
                  {p.email && (
                    <button
                      onClick={() => openMailClient(p)}
                      title="Enviar Email"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                    >
                      <Mail className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => handleDeletePedido(p)}
                    title="Apagar"
                    className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Aprovar */}
      {approvingPedido && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-emerald-500/50 space-y-4">
            <h2 className="text-base font-bold text-white uppercase">Aprovar Reserva</h2>
            <p className="text-xs text-slate-300">
              Escolha a viatura a atribuir a{' '}
              <strong>
                {approvingPedido.posto} {approvingPedido.nome_utilizador}
              </strong>{' '}
              ({approvingPedido.destino}):
            </p>
            <select
              value={approveViaturaId}
              onChange={(e) => setApproveViaturaId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm"
            >
              {viaturas.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.matricula} &mdash; {v.modelo} ({v.estadoEfetivo})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setApprovingPedido(null)}
                className="py-2.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmApprove}
                className="py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                Confirmar Aprovação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nova Reserva Manual */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateManual}
            className="max-w-lg w-full p-6 rounded-2xl bg-slate-900 border border-slate-700 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-base font-bold text-white uppercase">Nova Reserva Manual</h2>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={form.posto}
                onChange={(e) => setForm({ ...form, posto: e.target.value })}
                className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
              >
                {POSTOS_FORCA_AEREA.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Nome do Militar *"
                value={form.nome_utilizador}
                onChange={(e) => setForm({ ...form, nome_utilizador: e.target.value })}
                className="col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="NIP"
                value={form.nip}
                onChange={(e) => setForm({ ...form, nip: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-mono"
              />
              <input
                type="email"
                placeholder="Email @emfa.gov.pt"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Início *</label>
                <input
                  type="datetime-local"
                  required
                  value={form.data_inicio}
                  onChange={(e) => setForm({ ...form, data_inicio: e.target.value })}
                  className="w-full px-2 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Fim *</label>
                <input
                  type="datetime-local"
                  required
                  value={form.data_fim}
                  onChange={(e) => setForm({ ...form, data_fim: e.target.value })}
                  className="w-full px-2 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.viatura_id}
                onChange={(e) => setForm({ ...form, viatura_id: e.target.value })}
                className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
              >
                {viaturas.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.matricula} ({v.modelo})
                  </option>
                ))}
              </select>
              <select
                value={form.estado_pedido}
                onChange={(e) => setForm({ ...form, estado_pedido: e.target.value as Pedido['estado_pedido'] })}
                className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
              >
                <option value="APROVADO">APROVADO</option>
                <option value="PENDENTE">PENDENTE</option>
              </select>
            </div>

            <input
              type="text"
              required
              placeholder="Destino *"
              value={form.destino}
              onChange={(e) => setForm({ ...form, destino: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
            />
            <textarea
              rows={2}
              placeholder="Motivo / Missão"
              value={form.motivo}
              onChange={(e) => setForm({ ...form, motivo: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
            />

            <label className="flex items-center space-x-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={form.necessita_reboque}
                onChange={(e) => setForm({ ...form, necessita_reboque: e.target.checked })}
                className="accent-emerald-500"
              />
              <span>Necessita gancho de reboque</span>
            </label>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="py-2.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                Criar Reserva
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
