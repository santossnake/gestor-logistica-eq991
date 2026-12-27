import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key';

export const isSupabaseConfigured = (): boolean => {
  return (
    typeof supabaseUrl === 'string' &&
    supabaseUrl.length > 0 &&
    !supabaseUrl.includes('placeholder.supabase.co') &&
    !supabaseAnonKey.includes('placeholder-anon-key')
  );
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type EstadoViatura = 'DISPONIVEL' | 'RESERVADA' | 'EM_USO' | 'MANUTENCAO' | 'EMPRESTADA_EXTERNO';

export interface Viatura {
  id: string;
  matricula: string;
  modelo: string;
  num_lugares: number;
  tem_gancho_reboque: boolean;
  km_atuais: number;
  estado: EstadoViatura;
  condutor_atual?: string | null;
  necessita_limpeza: boolean;
  data_ultima_limpeza?: string | null;
  limpo_por_nip?: string | null;
  localizacao_atual_viatura: string;
  localizacao_atual_chave: string;
  qr_code_token: string;
  is_forcada_recomendada?: boolean;
  km_proxima_revisao?: number | null;
  data_proxima_revisao?: string | null;
  updated_at?: string | null;
  created_at: string;
}

export interface RegistoAbastecimento {
  id: string;
  viatura_id: string;
  registo_marcha_id?: string | null;
  nip_responsavel: string;
  tipo_abastecimento: 'UNIDADE_MILITAR' | 'POSTO_COMERCIAL';
  unidade_militar?: string | null;
  posto_comercial_nome?: string | null;
  litros: number;
  valor_euros?: number | null;
  km_no_abastecimento: number;
  registado_at: string;
}

export interface LocalItem {
  id: string;
  nome: string;
  tipo: 'VIATURA' | 'CHAVE';
  is_predefinido: boolean;
  is_ativo: boolean;
  created_at?: string;
}

export interface Pedido {
  id: string;
  nome_utilizador: string;
  nip: string;
  posto: string;
  email: string;
  data_inicio: string;
  data_fim: string;
  destino: string;
  motivo: string;
  necessita_reboque: boolean;
  viatura_id?: string | null;
  estado_pedido: 'PENDENTE' | 'APROVADO' | 'REJEITADO' | 'CONCLUIDO';
  created_at: string;
}

export interface RegistoMarcha {
  id: string;
  pedido_id?: string | null;
  viatura_id: string;
  nip_inicio: string;
  nip_fim?: string | null;
  trigrama_ou_condutor_inicio?: string | null;
  trigrama_ou_condutor_fim?: string | null;
  destino_funcao?: string | null;
  fora_da_unidade?: boolean | null;
  passageiros_trigramas?: string | null;
  km_inicial: number;
  km_final?: number | null;
  nivel_combustivel?: 'RESERVA' | '1/4' | '1/2' | '3/4' | 'CHEIO' | null;
  litros_abastecidos?: number | null;
  valor_abastecido?: number | null;
  localizacao_chave?: string | null;
  localizacao_viatura?: string | null;
  checklist_documentos?: boolean | null;
  checklist_cartao?: boolean | null;
  checklist_seguranca?: boolean | null;
  necessita_limpeza?: boolean | null;
  fechado_por_admin?: boolean | null;
  data_saida: string;
  data_chegada?: string | null;
  updated_at?: string | null;
}

export interface Anomalia {
  id: string;
  viatura_id: string;
  registo_marcha_id?: string | null;
  reportado_por?: string | null;
  descricao: string;
  foto_url?: string | null;
  gravidade: 'LEVE' | 'MODERADA' | 'GRAVE';
  estado_anomalia: 'PENDENTE' | 'EM_RESOLUCAO' | 'RESOLVIDO';
  notas_logistica?: string | null;
  created_at: string;
}

export interface EmprestimoExterno {
  id: string;
  viatura_id: string;
  entidade_externa: string;
  nome_responsavel: string;
  contacto_responsavel: string;
  email_responsavel: string;
  data_inicio: string;
  data_fim_prevista: string;
  data_devolucao_real?: string | null;
  km_inicio: number;
  km_fim?: number | null;
  observacoes_inicial?: string | null;
  observacoes_final?: string | null;
  estado: 'ATIVO' | 'CONCLUIDO' | 'DEVOLVIDO';
  criado_por_admin?: string | null;
  created_at: string;
}

export interface FotoEmprestimo {
  id: string;
  emprestimo_id: string;
  tipo_fase: 'INICIO' | 'DEVOLUCAO';
  angulo_zona: 'FRENTE' | 'TRASEIRA' | 'ESQUERDA' | 'DIREITA' | 'INTERIOR' | 'PAINEL' | 'DANO';
  foto_url: string;
  created_at: string;
}

export interface UtilizadorLogistica {
  id: string;
  nome: string;
  posto: string;
  especialidade: string;
  email: string;
  trigrama: string;
  password?: string;
  is_ativo: boolean;
  ultimo_acesso?: string | null;
  created_at?: string;
}

export interface AuditoriaLog {
  id: string;
  trigrama: string;
  categoria: string;
  acao: string;
  detalhes: string;
  created_at: string;
}
