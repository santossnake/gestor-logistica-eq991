'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Building,
  CheckCircle2,
  FileText,
  Download,
  Trash2,
  Users,
  ShieldCheck,
  Edit2,
  Camera,
  AlertTriangle,
  Plus
} from 'lucide-react';
import {
  supabase,
  Viatura,
  EmprestimoExterno,
  FotoEmprestimo,
  UtilizadorLogistica,
  AuditoriaLog
} from '@/lib/supabase/client';
import { POSTOS_FORCA_AEREA, getAdminSession } from '@/lib/utils/cookies';
import { registarAuditoria } from '@/lib/fleetService';

const ANGULOS_INSPECAO = [
  { id: 'FRENTE', label: '1. Frente' },
  { id: 'TRASEIRA', label: '2. Traseira' },
  { id: 'ESQUERDA', label: '3. Lateral Esquerda' },
  { id: 'DIREITA', label: '4. Lateral Direita' },
  { id: 'INTERIOR', label: '5. Interior' },
  { id: 'PAINEL', label: '6. Painel / Odómetro' },
  { id: 'DANO', label: '7. Danos Pré-existentes' }
] as const;

type EmpTab = 'emprestimos' | 'equipa' | 'auditoria';

function AdminEmprestimosContent() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams?.get('tab') as EmpTab) || 'emprestimos';

  const [tab, setTab] = useState<EmpTab>(
    ['emprestimos', 'equipa', 'auditoria'].includes(initialTab) ? initialTab : 'emprestimos'
  );
  const [viaturas, setViaturas] = useState<Viatura[]>([]);
  const [emprestimos, setEmprestimos] = useState<EmprestimoExterno[]>([]);
  const [fotos, setFotos] = useState<FotoEmprestimo[]>([]);
  const [utilizadores, setUtilizadores] = useState<UtilizadorLogistica[]>([]);
  const [auditoria, setAuditoria] = useState<AuditoriaLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Form Cedência Externa
  const [empForm, setEmpForm] = useState({
    viatura_id: '',
    entidade_externa: '',
    posto_resp: 'TEN',
    nome_responsavel: '',
    contacto_responsavel: '',
    email_responsavel: '',
    data_fim_prevista: '',
    km_inicio: 0,
    observacoes_inicial: ''
  });
  const [fotosUpload, setFotosUpload] = useState<Record<string, string>>({});

  // Form Utilizador Logística
  const [userEditingId, setUserEditingId] = useState<string | null>(null);
  const [userForm, setUserForm] = useState({
    nome: '',
    posto: 'TEN',
    especialidade: 'LOGISTICA',
    email: '',
    trigrama: '',
    password: '',
    is_ativo: true
  });

  const adminTrigrama = getAdminSession().trigrama || 'ADMIN';

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadData = useCallback(async () => {
    try {
      const [vRes, eRes, fRes, uRes, aRes] = await Promise.all([
        supabase.from('viaturas').select('*').order('matricula', { ascending: true }),
        supabase.from('emprestimos_externos').select('*').order('created_at', { ascending: false }),
        supabase.from('fotos_emprestimo').select('*'),
        supabase.from('utilizadores_logistica').select('*').order('trigrama', { ascending: true }),
        supabase.from('auditoria_logistica').select('*').order('created_at', { ascending: false }).limit(150)
      ]);

      const vList = (vRes.data || []) as Viatura[];
      setViaturas(vList);
      setEmprestimos((eRes.data || []) as EmprestimoExterno[]);
      setFotos((fRes.data || []) as FotoEmprestimo[]);
      setUtilizadores((uRes.data || []) as UtilizadorLogistica[]);
      if (!aRes.error) setAuditoria((aRes.data || []) as AuditoriaLog[]);

      if (vList.length > 0 && !empForm.viatura_id) {
        const avail = vList.find((v) => v.estado === 'DISPONIVEL') || vList[0];
        setEmpForm((prev) => ({ ...prev, viatura_id: avail.id, km_inicio: avail.km_atuais }));
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Erro ao carregar dados.');
    } finally {
      setLoading(false);
    }
  }, [empForm.viatura_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Upload foto como dataURL redimensionada
  const handlePhotoSelect = (angulo: string, file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFotosUpload((prev) => ({ ...prev, [angulo]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateEmprestimo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empForm.viatura_id || !empForm.entidade_externa || !empForm.nome_responsavel || !empForm.data_fim_prevista) {
      showToast('err', 'Preencha todos os campos obrigatórios da cedência.');
      return;
    }

    try {
      const respCompleto = `${empForm.posto_resp} ${empForm.nome_responsavel.trim()}`;
      const { data: created, error } = await supabase
        .from('emprestimos_externos')
        .insert([
          {
            viatura_id: empForm.viatura_id,
            entidade_externa: empForm.entidade_externa.trim(),
            nome_responsavel: respCompleto,
            contacto_responsavel: empForm.contacto_responsavel.trim() || 'N/D',
            email_responsavel: empForm.email_responsavel.trim() || 'logistica.eq991@emfa.gov.pt',
            data_inicio: new Date().toISOString(),
            data_fim_prevista: new Date(empForm.data_fim_prevista).toISOString(),
            km_inicio: Number(empForm.km_inicio),
            observacoes_inicial: empForm.observacoes_inicial.trim() || null,
            estado: 'ATIVO',
            criado_por_admin: adminTrigrama
          }
        ])
        .select()
        .single();

      if (error) throw error;

      // Guardar fotos associadas
      const entries = Object.entries(fotosUpload);
      if (created && entries.length > 0) {
        const photoRows = entries.map(([angulo, url]) => ({
          emprestimo_id: created.id,
          tipo_fase: 'INICIO',
          angulo_zona: angulo,
          foto_url: url
        }));
        await supabase.from('fotos_emprestimo').insert(photoRows);
      }

      // Atualizar estado da viatura
      await supabase
        .from('viaturas')
        .update({
          estado: 'EMPRESTADA_EXTERNO',
          localizacao_atual_viatura: empForm.entidade_externa.trim(),
          localizacao_atual_chave: respCompleto
        })
        .eq('id', empForm.viatura_id);

      const vtr = viaturas.find((v) => v.id === empForm.viatura_id);
      await registarAuditoria(
        adminTrigrama,
        'EMPRESTIMOS',
        'Nova Cedência Externa',
        `Viatura ${vtr?.matricula || ''} cedida a ${empForm.entidade_externa} (${respCompleto}).`
      );

      setEmpForm((prev) => ({
        ...prev,
        entidade_externa: '',
        nome_responsavel: '',
        contacto_responsavel: '',
        email_responsavel: '',
        data_fim_prevista: '',
        observacoes_inicial: ''
      }));
      setFotosUpload({});
      showToast('ok', 'Cedência externa registada com sucesso!');
      loadData();
    } catch (err: any) {
      showToast('err', err.message || 'Erro ao criar cedência.');
    }
  };

  const handleDevolverEmprestimo = async (emp: EmprestimoExterno) => {
    const kmStr = prompt('Indique os KM finais na devolução:', String(emp.km_inicio));
    if (kmStr === null) return;
    const kmFim = Number(kmStr) || emp.km_inicio;

    try {
      const { error } = await supabase
        .from('emprestimos_externos')
        .update({
          estado: 'CONCLUIDO',
          data_devolucao_real: new Date().toISOString(),
          km_fim: kmFim
        })
        .eq('id', emp.id);
      if (error) throw error;

      await supabase
        .from('viaturas')
        .update({
          estado: 'DISPONIVEL',
          km_atuais: kmFim,
          localizacao_atual_viatura: 'Telheiro 991',
          localizacao_atual_chave: 'Chaveiro 991'
        })
        .eq('id', emp.viatura_id);

      const vtr = viaturas.find((v) => v.id === emp.viatura_id);
      await registarAuditoria(
        adminTrigrama,
        'EMPRESTIMOS',
        'Devolução de Cedência',
        `Viatura ${vtr?.matricula || ''} devolvida por ${emp.entidade_externa} com ${kmFim} km.`
      );
      showToast('ok', 'Devolução registada e viatura marcada como DISPONÍVEL.');
      loadData();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  const handleGeneratePdf = async (emp: EmprestimoExterno) => {
    const { jsPDF } = await import('jspdf');
    const vtr = viaturas.find((v) => v.id === emp.viatura_id);
    const empFotos = fotos.filter((f) => f.emprestimo_id === emp.id);

    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('FORCA AEREA PORTUGUESA - ESQUADRA 991', 15, 20);
    doc.setFontSize(11);
    doc.text('AUTO DE CEDENCIA TEMPORARIA DE VIATURA', 15, 28);

    doc.setDrawColor(150);
    doc.line(15, 32, 195, 32);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    let y = 42;
    const lines = [
      `Viatura: ${vtr?.matricula || emp.viatura_id} (${vtr?.modelo || 'Nissan Navara 4x4'})`,
      `Entidade Recetora: ${emp.entidade_externa}`,
      `Responsavel: ${emp.nome_responsavel}`,
      `Contacto: ${emp.contacto_responsavel} | Email: ${emp.email_responsavel}`,
      `Data Inicio: ${new Date(emp.data_inicio).toLocaleString('pt-PT')}`,
      `Data Fim Prevista: ${new Date(emp.data_fim_prevista).toLocaleString('pt-PT')}`,
      `Data Devolucao Real: ${emp.data_devolucao_real ? new Date(emp.data_devolucao_real).toLocaleString('pt-PT') : 'Em curso'}`,
      `KM Inicio: ${emp.km_inicio.toLocaleString()} km | KM Fim: ${emp.km_fim ? emp.km_fim.toLocaleString() + ' km' : '—'}`,
      `Observacoes: ${emp.observacoes_inicial || 'Sem observacoes.'}`,
      `Emitido por (Logistica EQ991): ${emp.criado_por_admin || adminTrigrama}`
    ];

    lines.forEach((line) => {
      doc.text(line, 15, y);
      y += 7;
    });

    y += 10;
    doc.text('Termo de Responsabilidade:', 15, y);
    y += 6;
    doc.setFontSize(9);
    doc.text(
      'A entidade recetora declara receber a viatura nas condicoes verificadas, comprometendo-se a zelar pela sua boa utilizacao, conservacao e devolucao no prazo acordado.',
      15,
      y,
      { maxWidth: 180 }
    );

    y += 22;
    doc.line(15, y, 85, y);
    doc.line(120, y, 190, y);
    doc.text('Pela Logistica EQ991', 30, y + 5);
    doc.text('Pela Entidade Recetora', 135, y + 5);

    // Anexar fotos se existirem
    if (empFotos.length > 0) {
      doc.addPage();
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text(`ANEXO FOTOGRAFICO DE VISTORIA (${vtr?.matricula || ''})`, 15, 20);
      let fy = 30;
      for (const f of empFotos) {
        if (fy > 220) {
          doc.addPage();
          fy = 20;
        }
        doc.setFontSize(9);
        doc.text(`${f.tipo_fase} - ${f.angulo_zona}`, 15, fy);
        try {
          doc.addImage(f.foto_url, 'JPEG', 15, fy + 3, 85, 55);
        } catch {
          // Ignora formato de imagem não suportado
        }
        fy += 66;
      }
    }

    doc.save(`auto_cedencia_${vtr?.matricula || 'viatura'}_${emp.id.slice(0, 6)}.pdf`);
  };

  // CRUD Utilizadores Logística
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const tri = userForm.trigrama.trim().toUpperCase();
    if (!userForm.nome.trim() || !userForm.email.trim() || tri.length < 2) {
      showToast('err', 'Preencha Nome, Email e Trigrama.');
      return;
    }

    try {
      const payload: Record<string, any> = {
        nome: userForm.nome.trim(),
        posto: userForm.posto,
        especialidade: userForm.especialidade.trim() || 'LOGISTICA',
        email: userForm.email.trim(),
        trigrama: tri,
        is_ativo: userForm.is_ativo
      };
      if (userForm.password.trim()) {
        payload.password = userForm.password.trim();
      } else if (!userEditingId) {
        payload.password = '123456';
      }

      if (userEditingId) {
        const { error } = await supabase.from('utilizadores_logistica').update(payload).eq('id', userEditingId);
        if (error) throw error;
        await registarAuditoria(adminTrigrama, 'UTILIZADORES', 'Edição de Utilizador', `Atualizado [${tri}] ${payload.nome}.`);
        showToast('ok', `Utilizador [${tri}] atualizado.`);
      } else {
        const { error } = await supabase.from('utilizadores_logistica').insert([payload]);
        if (error) throw error;
        await registarAuditoria(adminTrigrama, 'UTILIZADORES', 'Novo Utilizador', `Criado [${tri}] ${payload.nome}.`);
        showToast('ok', `Utilizador [${tri}] adicionado à Logística.`);
      }

      setUserEditingId(null);
      setUserForm({
        nome: '',
        posto: 'TEN',
        especialidade: 'LOGISTICA',
        email: '',
        trigrama: '',
        password: '',
        is_ativo: true
      });
      loadData();
    } catch (err: any) {
      showToast('err', err.message || 'Erro ao gravar utilizador.');
    }
  };

  const handleDeleteUser = async (u: UtilizadorLogistica) => {
    if (!confirm(`Remover o utilizador [${u.trigrama}] ${u.nome}?`)) return;
    try {
      const { error } = await supabase.from('utilizadores_logistica').delete().eq('id', u.id);
      if (error) throw error;
      await registarAuditoria(adminTrigrama, 'UTILIZADORES', 'Eliminação de Utilizador', `Removido [${u.trigrama}] ${u.nome}.`);
      showToast('ok', `Utilizador [${u.trigrama}] removido.`);
      loadData();
    } catch (err: any) {
      showToast('err', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-4">
        {(
          [
            { id: 'emprestimos', label: `Cedências Externas (${emprestimos.length})`, icon: Building },
            { id: 'equipa', label: `Equipa Logística (${utilizadores.length})`, icon: Users },
            { id: 'auditoria', label: `Auditoria (${auditoria.length})`, icon: ShieldCheck }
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

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs font-mono text-slate-400">A carregar...</div>
      ) : (
        <>
          {/* TAB 1: CEDÊNCIAS EXTERNAS */}
          {tab === 'emprestimos' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <form
                onSubmit={handleCreateEmprestimo}
                className="lg:col-span-2 p-5 rounded-2xl glass-panel border border-slate-800 space-y-3 h-fit"
              >
                <h2 className="text-sm font-bold text-white uppercase flex items-center space-x-1.5">
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>Nova Cedência Externa</span>
                </h2>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Viatura *</label>
                  <select
                    value={empForm.viatura_id}
                    onChange={(e) => {
                      const v = viaturas.find((x) => x.id === e.target.value);
                      setEmpForm({ ...empForm, viatura_id: e.target.value, km_inicio: v?.km_atuais || 0 });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  >
                    {viaturas.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.matricula} &mdash; {v.modelo} ({v.estado})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Entidade / Unidade Externa *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: BA1 Sintra / GNR / AFA"
                    value={empForm.entidade_externa}
                    onChange={(e) => setEmpForm({ ...empForm, entidade_externa: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={empForm.posto_resp}
                    onChange={(e) => setEmpForm({ ...empForm, posto_resp: e.target.value })}
                    className="px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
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
                    placeholder="Nome Responsável *"
                    value={empForm.nome_responsavel}
                    onChange={(e) => setEmpForm({ ...empForm, nome_responsavel: e.target.value })}
                    className="col-span-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Contacto Tel."
                    value={empForm.contacto_responsavel}
                    onChange={(e) => setEmpForm({ ...empForm, contacto_responsavel: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                  <input
                    type="email"
                    placeholder="Email"
                    value={empForm.email_responsavel}
                    onChange={(e) => setEmpForm({ ...empForm, email_responsavel: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Devolução Prevista *</label>
                    <input
                      type="datetime-local"
                      required
                      value={empForm.data_fim_prevista}
                      onChange={(e) => setEmpForm({ ...empForm, data_fim_prevista: e.target.value })}
                      className="w-full px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">KM Iniciais</label>
                    <input
                      type="number"
                      value={empForm.km_inicio}
                      onChange={(e) => setEmpForm({ ...empForm, km_inicio: Number(e.target.value) })}
                      className="w-full px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-emerald-400 text-xs font-mono"
                    />
                  </div>
                </div>

                <textarea
                  rows={2}
                  placeholder="Observações iniciais..."
                  value={empForm.observacoes_inicial}
                  onChange={(e) => setEmpForm({ ...empForm, observacoes_inicial: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                />

                {/* Fotos de Vistoria (Opcional) */}
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <p className="text-[11px] font-bold text-slate-300 flex items-center space-x-1">
                    <Camera className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Fotos de Vistoria (Opcional)</span>
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ANGULOS_INSPECAO.map((ang) => (
                      <label
                        key={ang.id}
                        className={`p-2 rounded-lg border text-[10px] cursor-pointer text-center ${
                          fotosUpload[ang.id]
                            ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300 font-bold'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handlePhotoSelect(ang.id, e.target.files?.[0])}
                        />
                        <span>{fotosUpload[ang.id] ? `✓ ${ang.label}` : ang.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase"
                >
                  Registar Cedência Externa
                </button>
              </form>

              <div className="lg:col-span-3 space-y-3">
                <h2 className="text-sm font-bold text-slate-200 uppercase">Registos de Cedências</h2>
                {emprestimos.length === 0 ? (
                  <div className="p-8 rounded-2xl glass-panel border border-slate-800 text-center text-xs text-slate-500 font-mono">
                    Sem cedências externas registadas.
                  </div>
                ) : (
                  emprestimos.map((emp) => {
                    const vtr = viaturas.find((v) => v.id === emp.viatura_id);
                    const isAtivo = emp.estado === 'ATIVO' && !emp.data_devolucao_real;
                    const isOverdue = isAtivo && new Date() > new Date(emp.data_fim_prevista);

                    return (
                      <div
                        key={emp.id}
                        className={`p-4 rounded-2xl border space-y-3 ${
                          isOverdue
                            ? 'bg-rose-950/40 border-rose-500/80'
                            : 'glass-panel border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center space-x-2">
                            <span className="font-mono font-black text-base text-white">
                              {vtr?.matricula || 'Viatura'}
                            </span>
                            <span className="text-xs text-slate-300 font-semibold">{emp.entidade_externa}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              isOverdue
                                ? 'bg-rose-600 text-white animate-pulse'
                                : isAtivo
                                ? 'bg-amber-950 text-amber-300 border border-amber-700'
                                : 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                            }`}
                          >
                            {isOverdue ? 'EM ATRASO' : emp.estado}
                          </span>
                        </div>

                        <div className="text-xs text-slate-300 space-y-1">
                          <p>
                            <strong>Responsável:</strong> {emp.nome_responsavel} ({emp.contacto_responsavel})
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">
                            Saída: {new Date(emp.data_inicio).toLocaleString('pt-PT')} &bull; Previsto:{' '}
                            {new Date(emp.data_fim_prevista).toLocaleString('pt-PT')}
                          </p>
                          <p className="font-mono text-[11px] text-emerald-400">
                            KM: {emp.km_inicio.toLocaleString()} {emp.km_fim ? `→ ${emp.km_fim.toLocaleString()}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                          <button
                            onClick={() => handleGeneratePdf(emp)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center space-x-1.5"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Auto PDF</span>
                          </button>

                          {isAtivo && (
                            <button
                              onClick={() => handleDevolverEmprestimo(emp)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Registar Devolução</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2: EQUIPA LOGÍSTICA (UTILIZADORES) */}
          {tab === 'equipa' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleSaveUser}
                className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-3 h-fit"
              >
                <h2 className="text-sm font-bold text-white uppercase">
                  {userEditingId ? 'Editar Utilizador' : 'Novo Utilizador Logística'}
                </h2>
                <input
                  type="text"
                  required
                  placeholder="Nome Completo *"
                  value={userForm.nome}
                  onChange={(e) => setUserForm({ ...userForm, nome: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={userForm.posto}
                    onChange={(e) => setUserForm({ ...userForm, posto: e.target.value })}
                    className="px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  >
                    {POSTOS_FORCA_AEREA.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Especialidade"
                    value={userForm.especialidade}
                    onChange={(e) => setUserForm({ ...userForm, especialidade: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                </div>
                <input
                  type="email"
                  required
                  placeholder="Email Institucional *"
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    maxLength={5}
                    placeholder="Trigrama (Ex: OLV) *"
                    value={userForm.trigrama}
                    onChange={(e) => setUserForm({ ...userForm, trigrama: e.target.value.toUpperCase() })}
                    className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-emerald-300 font-mono font-bold text-xs uppercase"
                  />
                  <input
                    type="password"
                    placeholder={userEditingId ? 'Nova password (opcional)' : 'Password *'}
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                </div>
                <label className="flex items-center space-x-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={userForm.is_ativo}
                    onChange={(e) => setUserForm({ ...userForm, is_ativo: e.target.checked })}
                    className="accent-emerald-500"
                  />
                  <span>Conta ativa</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase"
                  >
                    {userEditingId ? 'Atualizar' : 'Criar Utilizador'}
                  </button>
                  {userEditingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserEditingId(null);
                        setUserForm({
                          nome: '',
                          posto: 'TEN',
                          especialidade: 'LOGISTICA',
                          email: '',
                          trigrama: '',
                          password: '',
                          is_ativo: true
                        });
                      }}
                      className="px-3 py-2.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-2 space-y-2.5">
                {utilizadores.map((u) => (
                  <div
                    key={u.id}
                    className="p-4 rounded-xl glass-panel border border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                          {u.trigrama}
                        </span>
                        <span className="font-bold text-white">
                          {u.posto} {u.nome}
                        </span>
                        {u.is_ativo === false && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 text-[10px]">Inativo</span>
                        )}
                      </div>
                      <p className="text-slate-400 mt-0.5">
                        {u.especialidade} &bull; {u.email}
                      </p>
                      {u.ultimo_acesso && (
                        <p className="text-[10px] font-mono text-slate-500">
                          Último acesso: {new Date(u.ultimo_acesso).toLocaleString('pt-PT')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={() => {
                          setUserEditingId(u.id);
                          setUserForm({
                            nome: u.nome,
                            posto: u.posto || 'TEN',
                            especialidade: u.especialidade || 'LOGISTICA',
                            email: u.email,
                            trigrama: u.trigrama,
                            password: '',
                            is_ativo: u.is_ativo !== false
                          });
                        }}
                        className="p-1.5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteUser(u)}
                        className="p-1.5 rounded bg-rose-950 text-rose-300 hover:bg-rose-900"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: AUDITORIA */}
          {tab === 'auditoria' && (
            <div className="overflow-x-auto rounded-2xl glass-panel border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/90 text-slate-400 font-mono uppercase">
                  <tr>
                    <th className="px-4 py-3">Data / Hora</th>
                    <th className="px-4 py-3">Trigrama</th>
                    <th className="px-4 py-3">Categoria</th>
                    <th className="px-4 py-3">Ação</th>
                    <th className="px-4 py-3">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {auditoria.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500 font-mono">
                        Sem registos de auditoria (corra o script migration_v2.sql no Supabase para ativar).
                      </td>
                    </tr>
                  ) : (
                    auditoria.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-900/40">
                        <td className="px-4 py-2.5 font-mono text-slate-400">
                          {new Date(l.created_at).toLocaleString('pt-PT')}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-bold text-emerald-300">{l.trigrama}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-300">{l.categoria}</td>
                        <td className="px-4 py-2.5 font-semibold text-white">{l.acao}</td>
                        <td className="px-4 py-2.5 text-slate-300">{l.detalhes}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function EmprestimosPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-xs font-mono text-slate-400">A carregar...</div>}>
      <AdminEmprestimosContent />
    </Suspense>
  );
}
