'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, CheckCircle2, Wrench, Trash2 } from 'lucide-react';
import { supabase, Anomalia, Viatura } from '@/lib/supabase/client';
import { getAdminSession } from '@/lib/utils/cookies';
import { registarAuditoria } from '@/lib/fleetService';

export default function AnomaliasPage() {
  const [anomalias, setAnomalias] = useState<Anomalia[]>([]);
  const [viaturas, setViaturas] = useState<Viatura[]>([]);
  const [filterGravidade, setFilterGravidade] = useState<string>('TODAS');
  const [filterEstado, setFilterEstado] = useState<string>('ABERTAS');
  const [loading, setLoading] = useState<boolean>(true);
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    try {
      const [aRes, vRes] = await Promise.all([
        supabase.from('anomalias').select('*').order('created_at', { ascending: false }),
        supabase.from('viaturas').select('*').order('matricula', { ascending: true })
      ]);
      const list = (aRes.data || []) as Anomalia[];
      setAnomalias(list);
      setViaturas((vRes.data || []) as Viatura[]);
      const notesMap: Record<string, string> = {};
      list.forEach((a) => {
        notesMap[a.id] = a.notas_logistica || '';
      });
      setEditingNotes(notesMap);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const adminTrigrama = getAdminSession().trigrama || 'ADMIN';

  const updateAnomalia = async (
    a: Anomalia,
    novoEstado: 'PENDENTE' | 'EM_RESOLUCAO' | 'RESOLVIDO'
  ) => {
    const notas = editingNotes[a.id] ?? a.notas_logistica ?? '';
    await supabase
      .from('anomalias')
      .update({ estado_anomalia: novoEstado, notas_logistica: notas })
      .eq('id', a.id);

    // Se a anomalia GRAVE foi resolvida, verificar se a viatura pode regressar a DISPONIVEL
    if (novoEstado === 'RESOLVIDO' && a.gravidade === 'GRAVE') {
      const otherGrave = anomalias.some(
        (x) => x.id !== a.id && x.viatura_id === a.viatura_id && x.gravidade === 'GRAVE' && x.estado_anomalia !== 'RESOLVIDO'
      );
      if (!otherGrave) {
        const vtr = viaturas.find((v) => v.id === a.viatura_id);
        if (vtr?.estado === 'MANUTENCAO') {
          await supabase.from('viaturas').update({ estado: 'DISPONIVEL' }).eq('id', vtr.id);
        }
      }
    }

    await registarAuditoria(
      adminTrigrama,
      'ANOMALIAS',
      `Anomalia ${novoEstado}`,
      `Atualizado estado para ${novoEstado}: ${a.descricao.slice(0, 80)}`
    );
    loadData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Apagar este registo de anomalia?')) return;
    await supabase.from('anomalias').delete().eq('id', id);
    loadData();
  };

  const filtered = anomalias.filter((a) => {
    if (filterGravidade !== 'TODAS' && a.gravidade !== filterGravidade) return false;
    if (filterEstado === 'ABERTAS' && a.estado_anomalia === 'RESOLVIDO') return false;
    if (filterEstado === 'RESOLVIDO' && a.estado_anomalia !== 'RESOLVIDO') return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4 flex items-center space-x-3">
        <div className="w-10 h-10 rounded-lg bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-100 uppercase tracking-wider">Anomalias & Avarias</h1>
          <p className="text-xs text-slate-400">
            Todas as avarias pendentes surgem automaticamente na página da respetiva viatura até serem marcadas como resolvidas.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ABERTAS', 'TODAS', 'RESOLVIDO'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setFilterEstado(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold ${
                filterEstado === st ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['TODAS', 'LEVE', 'MODERADA', 'GRAVE'] as const).map((g) => (
            <button
              key={g}
              onClick={() => setFilterGravidade(g)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold ${
                filterGravidade === g ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs font-mono text-slate-400">A carregar anomalias...</div>
      ) : filtered.length === 0 ? (
        <div className="p-8 rounded-2xl glass-panel border border-slate-800 text-center text-xs text-slate-500 font-mono">
          Nenhuma anomalia para o filtro selecionado.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((a) => {
            const v = viaturas.find((item) => item.id === a.viatura_id);
            return (
              <div key={a.id} className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <div className="flex items-center space-x-3">
                    <span className="font-mono font-black text-lg text-emerald-400">{v?.matricula || 'Viatura'}</span>
                    <span className="text-xs text-slate-400">{v?.modelo}</span>
                    {a.reportado_por && (
                      <span className="text-[11px] font-mono text-slate-500">Reportado por: {a.reportado_por}</span>
                    )}
                  </div>

                  <div className="flex items-center space-x-2">
                    <span
                      className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                        a.gravidade === 'GRAVE'
                          ? 'bg-rose-950 text-rose-300 border border-rose-700'
                          : a.gravidade === 'MODERADA'
                          ? 'bg-amber-950 text-amber-300 border border-amber-700'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {a.gravidade}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                        a.estado_anomalia === 'RESOLVIDO'
                          ? 'bg-emerald-950 text-emerald-300'
                          : a.estado_anomalia === 'EM_RESOLUCAO'
                          ? 'bg-blue-950 text-blue-300'
                          : 'bg-amber-950 text-amber-300'
                      }`}
                    >
                      {a.estado_anomalia}
                    </span>
                  </div>
                </div>

                <p className="text-sm text-slate-100">{a.descricao}</p>
                <p className="text-[11px] font-mono text-slate-500">
                  Registada em {new Date(a.created_at).toLocaleString('pt-PT')}
                </p>

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <input
                    type="text"
                    placeholder="Notas da Logística / Oficina..."
                    value={editingNotes[a.id] ?? ''}
                    onChange={(e) => setEditingNotes({ ...editingNotes, [a.id]: e.target.value })}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateAnomalia(a, 'EM_RESOLUCAO')}
                      className="px-3 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 border border-blue-700 text-blue-200 text-xs font-bold flex items-center space-x-1"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Em Resolução</span>
                    </button>
                    <button
                      onClick={() => updateAnomalia(a, 'RESOLVIDO')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Resolvido</span>
                    </button>
                    <button
                      onClick={() => handleDelete(a.id)}
                      className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300"
                      title="Apagar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
