-- =======================================================
-- ESQUADRA 991 (FORÇA AÉREA PORTUGUESA) - GESTÃO DE FROTA v2
-- SUPABASE POSTGRESQL SCHEMA LIMPO (SEM GPS + RPC ATÓMICOS)
-- =======================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- -------------------------------------------------------
-- 1. TABELA: locais (Estacionamentos e Chaveiros)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.locais (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('VIATURA', 'CHAVE')),
    is_predefinido BOOLEAN DEFAULT false,
    is_ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 2. TABELA: viaturas (Frota da Esquadra 991)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.viaturas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    matricula TEXT UNIQUE NOT NULL,
    modelo TEXT NOT NULL,
    num_lugares INT NOT NULL DEFAULT 5,
    tem_gancho_reboque BOOLEAN NOT NULL DEFAULT false,
    km_atuais INT NOT NULL DEFAULT 0,
    estado TEXT NOT NULL DEFAULT 'DISPONIVEL'
        CHECK (estado IN ('DISPONIVEL', 'RESERVADA', 'EM_USO', 'EMPRESTADA_EXTERNO', 'MANUTENCAO')),
    condutor_atual TEXT,
    necessita_limpeza BOOLEAN NOT NULL DEFAULT false,
    data_ultima_limpeza TIMESTAMPTZ,
    limpo_por_nip TEXT,
    localizacao_atual_viatura TEXT DEFAULT 'Telheiro 991',
    localizacao_atual_chave TEXT DEFAULT 'Chaveiro 991',
    qr_code_token TEXT UNIQUE NOT NULL,
    is_forcada_recomendada BOOLEAN DEFAULT false,
    km_proxima_revisao INT DEFAULT 110000,
    data_proxima_revisao DATE DEFAULT '2027-08-02',
    updated_at TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 3. TABELA: pedidos (Reservas de Viaturas)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pedidos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome_utilizador TEXT NOT NULL,
    nip TEXT NOT NULL,
    posto TEXT NOT NULL,
    email TEXT NOT NULL,
    data_inicio TIMESTAMPTZ NOT NULL,
    data_fim TIMESTAMPTZ NOT NULL,
    destino TEXT NOT NULL,
    motivo TEXT NOT NULL,
    necessita_reboque BOOLEAN DEFAULT false,
    viatura_id UUID REFERENCES public.viaturas(id) ON DELETE SET NULL,
    estado_pedido TEXT DEFAULT 'PENDENTE'
        CHECK (estado_pedido IN ('PENDENTE', 'APROVADO', 'REJEITADO', 'CONCLUIDO')),
    created_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 4. TABELA: registos_marcha (Histórico de Utilizações)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.registos_marcha (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pedido_id UUID REFERENCES public.pedidos(id) ON DELETE SET NULL,
    viatura_id UUID NOT NULL REFERENCES public.viaturas(id) ON DELETE CASCADE,
    nip_inicio TEXT NOT NULL DEFAULT 'N/D',
    nip_fim TEXT,
    trigrama_ou_condutor_inicio TEXT NOT NULL,
    trigrama_ou_condutor_fim TEXT,
    destino_funcao TEXT,
    fora_da_unidade BOOLEAN DEFAULT false,
    passageiros_trigramas TEXT,
    km_inicial INT NOT NULL,
    km_final INT,
    nivel_combustivel TEXT CHECK (nivel_combustivel IN ('RESERVA', '1/4', '1/2', '3/4', 'CHEIO')),
    litros_abastecidos NUMERIC(10,2) DEFAULT 0,
    valor_abastecido NUMERIC(10,2) DEFAULT 0,
    localizacao_chave TEXT,
    localizacao_viatura TEXT,
    checklist_documentos BOOLEAN DEFAULT true,
    checklist_cartao BOOLEAN DEFAULT true,
    checklist_seguranca BOOLEAN DEFAULT true,
    necessita_limpeza BOOLEAN DEFAULT false,
    fechado_por_admin BOOLEAN DEFAULT false,
    data_saida TIMESTAMPTZ DEFAULT now(),
    data_chegada TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 5. TABELA: registos_abastecimento (Combustível)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.registos_abastecimento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    viatura_id UUID NOT NULL REFERENCES public.viaturas(id) ON DELETE CASCADE,
    registo_marcha_id UUID REFERENCES public.registos_marcha(id) ON DELETE SET NULL,
    nip_responsavel TEXT NOT NULL,
    tipo_abastecimento TEXT NOT NULL CHECK (tipo_abastecimento IN ('UNIDADE_MILITAR', 'POSTO_COMERCIAL')),
    unidade_militar TEXT,
    posto_comercial_nome TEXT,
    litros NUMERIC(8,2) NOT NULL,
    valor_euros NUMERIC(8,2) DEFAULT 0,
    km_no_abastecimento INT NOT NULL,
    registado_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 6. TABELA: anomalias (Avarias e Problemas Reportados)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.anomalias (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    viatura_id UUID NOT NULL REFERENCES public.viaturas(id) ON DELETE CASCADE,
    registo_marcha_id UUID REFERENCES public.registos_marcha(id) ON DELETE SET NULL,
    reportado_por TEXT,
    descricao TEXT NOT NULL,
    foto_url TEXT,
    gravidade TEXT NOT NULL CHECK (gravidade IN ('LEVE', 'MODERADA', 'GRAVE')),
    estado_anomalia TEXT DEFAULT 'PENDENTE'
        CHECK (estado_anomalia IN ('PENDENTE', 'EM_RESOLUCAO', 'RESOLVIDO')),
    notas_logistica TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 7. TABELA: emprestimos_externos & fotos_emprestimo
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.emprestimos_externos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    viatura_id UUID NOT NULL REFERENCES public.viaturas(id) ON DELETE CASCADE,
    entidade_externa TEXT NOT NULL,
    nome_responsavel TEXT NOT NULL,
    contacto_responsavel TEXT NOT NULL,
    email_responsavel TEXT NOT NULL,
    data_inicio TIMESTAMPTZ DEFAULT now(),
    data_fim_prevista TIMESTAMPTZ NOT NULL,
    data_devolucao_real TIMESTAMPTZ,
    km_inicio INT NOT NULL,
    km_fim INT,
    observacoes_inicial TEXT,
    observacoes_final TEXT,
    estado TEXT DEFAULT 'ATIVO' CHECK (estado IN ('ATIVO', 'CONCLUIDO', 'DEVOLVIDO')),
    criado_por_admin TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fotos_emprestimo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    emprestimo_id UUID NOT NULL REFERENCES public.emprestimos_externos(id) ON DELETE CASCADE,
    tipo_fase TEXT NOT NULL CHECK (tipo_fase IN ('INICIO', 'DEVOLUCAO')),
    angulo_zona TEXT NOT NULL CHECK (angulo_zona IN ('FRENTE', 'TRASEIRA', 'ESQUERDA', 'DIREITA', 'INTERIOR', 'PAINEL', 'DANO')),
    foto_url TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 8. TABELA: notificacoes_utilizadores (Avisos Enviados)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notificacoes_utilizadores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    viatura_id UUID REFERENCES public.viaturas(id) ON DELETE SET NULL,
    registo_marcha_id UUID REFERENCES public.registos_marcha(id) ON DELETE SET NULL,
    nip_destinatario TEXT NOT NULL,
    email_destinatario TEXT NOT NULL,
    motivo TEXT NOT NULL,
    mensagem TEXT NOT NULL,
    enviado_por_admin BOOLEAN DEFAULT true,
    data_envio TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 9. TABELA: utilizadores_logistica (Equipa Backoffice)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.utilizadores_logistica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome TEXT NOT NULL,
    posto TEXT NOT NULL,
    especialidade TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    trigrama TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL DEFAULT '123456',
    is_ativo BOOLEAN DEFAULT true,
    ultimo_acesso TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- 10. TABELA: auditoria_logistica (Registo de Ações Admin)
-- -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auditoria_logistica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trigrama TEXT NOT NULL,
    categoria TEXT NOT NULL,
    acao TEXT NOT NULL,
    detalhes TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- -------------------------------------------------------
-- ÍNDICES DE PERFORMANCE
-- -------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_marchas_viatura_aberta
    ON public.registos_marcha (viatura_id, data_saida DESC)
    WHERE data_chegada IS NULL;

CREATE INDEX IF NOT EXISTS idx_pedidos_viatura_aprovado
    ON public.pedidos (viatura_id, data_inicio, data_fim)
    WHERE estado_pedido = 'APROVADO';

CREATE INDEX IF NOT EXISTS idx_anomalias_viatura_pendente
    ON public.anomalias (viatura_id)
    WHERE estado_anomalia <> 'RESOLVIDO';

-- -------------------------------------------------------
-- FUNÇÕES ATÓMICAS (RPC) - ZERO ESTADOS CORROMPIDOS
-- -------------------------------------------------------

-- 1) Iniciar Marcha
CREATE OR REPLACE FUNCTION public.rpc_iniciar_marcha(
    p_viatura_id UUID,
    p_condutor TEXT,
    p_nip TEXT DEFAULT 'N/D',
    p_destino TEXT DEFAULT '',
    p_km_inicial INT DEFAULT 0,
    p_fora_da_unidade BOOLEAN DEFAULT false,
    p_passageiros TEXT DEFAULT NULL
)
RETURNS public.registos_marcha
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
    v_marcha public.registos_marcha;
BEGIN
    -- Encerra eventuais marchas órfãs abertas nesta viatura
    UPDATE public.registos_marcha
    SET data_chegada = v_now,
        km_final = COALESCE(km_final, GREATEST(km_inicial, p_km_inicial)),
        trigrama_ou_condutor_fim = COALESCE(trigrama_ou_condutor_fim, 'FECHO AUTOMÁTICO'),
        fechado_por_admin = true,
        updated_at = v_now
    WHERE viatura_id = p_viatura_id AND data_chegada IS NULL;

    -- Cria a nova marcha
    INSERT INTO public.registos_marcha (
        viatura_id,
        nip_inicio,
        trigrama_ou_condutor_inicio,
        destino_funcao,
        fora_da_unidade,
        passageiros_trigramas,
        km_inicial,
        data_saida,
        updated_at
    ) VALUES (
        p_viatura_id,
        COALESCE(NULLIF(trim(p_nip), ''), 'N/D'),
        trim(p_condutor),
        trim(p_destino),
        COALESCE(p_fora_da_unidade, false),
        NULLIF(trim(COALESCE(p_passageiros, '')), ''),
        p_km_inicial,
        v_now,
        v_now
    )
    RETURNING * INTO v_marcha;

    -- Atualiza a viatura atomicamente
    UPDATE public.viaturas
    SET estado = 'EM_USO',
        km_atuais = GREATEST(km_atuais, p_km_inicial),
        condutor_atual = trim(p_condutor),
        localizacao_atual_chave = trim(p_condutor),
        updated_at = v_now
    WHERE id = p_viatura_id;

    RETURN v_marcha;
END;
$$;

-- 2) Alternar Condutor
CREATE OR REPLACE FUNCTION public.rpc_alternar_condutor(
    p_viatura_id UUID,
    p_novo_condutor TEXT,
    p_novo_nip TEXT DEFAULT 'N/D',
    p_condutor_que_entrega TEXT DEFAULT NULL,
    p_destino TEXT DEFAULT '',
    p_km_atual INT DEFAULT 0,
    p_fora_da_unidade BOOLEAN DEFAULT false,
    p_passageiros TEXT DEFAULT NULL
)
RETURNS public.registos_marcha
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
    v_marcha public.registos_marcha;
    v_km INT;
BEGIN
    SELECT GREATEST(km_atuais, COALESCE(p_km_atual, 0)) INTO v_km
    FROM public.viaturas WHERE id = p_viatura_id;

    -- Fecha todas as marchas abertas anteriores desta viatura
    UPDATE public.registos_marcha
    SET data_chegada = v_now,
        km_final = COALESCE(km_final, v_km),
        nip_fim = COALESCE(NULLIF(trim(p_novo_nip), ''), 'N/D'),
        trigrama_ou_condutor_fim = COALESCE(NULLIF(trim(p_condutor_que_entrega), ''), trigrama_ou_condutor_inicio),
        localizacao_chave = 'Troca para ' || trim(p_novo_condutor),
        localizacao_viatura = 'Em Troca de Serviço',
        updated_at = v_now
    WHERE viatura_id = p_viatura_id AND data_chegada IS NULL;

    -- Abre a nova marcha para o novo condutor (reinicia contador de 12h)
    INSERT INTO public.registos_marcha (
        viatura_id,
        nip_inicio,
        trigrama_ou_condutor_inicio,
        destino_funcao,
        fora_da_unidade,
        passageiros_trigramas,
        km_inicial,
        data_saida,
        updated_at
    ) VALUES (
        p_viatura_id,
        COALESCE(NULLIF(trim(p_novo_nip), ''), 'N/D'),
        trim(p_novo_condutor),
        trim(p_destino),
        COALESCE(p_fora_da_unidade, false),
        NULLIF(trim(COALESCE(p_passageiros, '')), ''),
        v_km,
        v_now,
        v_now
    )
    RETURNING * INTO v_marcha;

    -- Atualiza a viatura atomicamente
    UPDATE public.viaturas
    SET estado = 'EM_USO',
        km_atuais = v_km,
        condutor_atual = trim(p_novo_condutor),
        localizacao_atual_chave = trim(p_novo_condutor),
        updated_at = v_now
    WHERE id = p_viatura_id;

    RETURN v_marcha;
END;
$$;

-- 3) Finalizar Marcha
CREATE OR REPLACE FUNCTION public.rpc_finalizar_marcha(
    p_viatura_id UUID,
    p_condutor_fim TEXT,
    p_nip_fim TEXT DEFAULT 'N/D',
    p_km_final INT DEFAULT 0,
    p_nivel_combustivel TEXT DEFAULT 'CHEIO',
    p_litros NUMERIC DEFAULT 0,
    p_valor NUMERIC DEFAULT 0,
    p_local_viatura TEXT DEFAULT 'Telheiro 991',
    p_local_chave TEXT DEFAULT 'Chaveiro 991',
    p_check_docs BOOLEAN DEFAULT true,
    p_check_cartao BOOLEAN DEFAULT true,
    p_check_seguranca BOOLEAN DEFAULT true,
    p_necessita_limpeza BOOLEAN DEFAULT false
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
BEGIN
    -- Encerra TODAS as marchas abertas desta viatura
    UPDATE public.registos_marcha
    SET nip_fim = COALESCE(NULLIF(trim(p_nip_fim), ''), 'N/D'),
        trigrama_ou_condutor_fim = trim(p_condutor_fim),
        km_final = p_km_final,
        nivel_combustivel = p_nivel_combustivel,
        litros_abastecidos = COALESCE(p_litros, 0),
        valor_abastecido = COALESCE(p_valor, 0),
        localizacao_chave = trim(p_local_chave),
        localizacao_viatura = trim(p_local_viatura),
        checklist_documentos = COALESCE(p_check_docs, true),
        checklist_cartao = COALESCE(p_check_cartao, true),
        checklist_seguranca = COALESCE(p_check_seguranca, true),
        necessita_limpeza = COALESCE(p_necessita_limpeza, false),
        data_chegada = v_now,
        updated_at = v_now
    WHERE viatura_id = p_viatura_id AND data_chegada IS NULL;

    -- Marca a viatura como DISPONIVEL atomicamente
    UPDATE public.viaturas
    SET estado = 'DISPONIVEL',
        km_atuais = GREATEST(km_atuais, p_km_final),
        condutor_atual = NULL,
        localizacao_atual_viatura = trim(p_local_viatura),
        localizacao_atual_chave = trim(p_local_chave),
        necessita_limpeza = COALESCE(p_necessita_limpeza, false),
        updated_at = v_now
    WHERE id = p_viatura_id;

    RETURN true;
END;
$$;

-- 4) Libertar Viatura (Ação Admin de Recuperação)
CREATE OR REPLACE FUNCTION public.rpc_libertar_viatura(
    p_viatura_id UUID,
    p_admin_trigrama TEXT DEFAULT 'ADMIN',
    p_local_viatura TEXT DEFAULT 'Telheiro 991',
    p_local_chave TEXT DEFAULT 'Chaveiro 991'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
    v_km INT;
BEGIN
    SELECT km_atuais INTO v_km FROM public.viaturas WHERE id = p_viatura_id;

    UPDATE public.registos_marcha
    SET data_chegada = v_now,
        km_final = COALESCE(km_final, v_km),
        trigrama_ou_condutor_fim = 'ADMIN:' || COALESCE(p_admin_trigrama, 'LOG'),
        localizacao_viatura = trim(p_local_viatura),
        localizacao_chave = trim(p_local_chave),
        fechado_por_admin = true,
        updated_at = v_now
    WHERE viatura_id = p_viatura_id AND data_chegada IS NULL;

    UPDATE public.viaturas
    SET estado = 'DISPONIVEL',
        condutor_atual = NULL,
        localizacao_atual_viatura = trim(p_local_viatura),
        localizacao_atual_chave = trim(p_local_chave),
        updated_at = v_now
    WHERE id = p_viatura_id;

    RETURN true;
END;
$$;

-- -------------------------------------------------------
-- ROW LEVEL SECURITY & POLICIES
-- -------------------------------------------------------
ALTER TABLE public.locais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.viaturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registos_marcha ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registos_abastecimento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anomalias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emprestimos_externos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fotos_emprestimo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notificacoes_utilizadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.utilizadores_logistica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_logistica ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'locais', 'viaturas', 'pedidos', 'registos_marcha',
        'registos_abastecimento', 'anomalias', 'emprestimos_externos',
        'fotos_emprestimo', 'notificacoes_utilizadores',
        'utilizadores_logistica', 'auditoria_logistica'
    ]
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "allow_all_%s" ON public.%I;', t, t);
        EXECUTE format('CREATE POLICY "allow_all_%s" ON public.%I FOR ALL USING (true) WITH CHECK (true);', t, t);
    END LOOP;
END $$;

-- -------------------------------------------------------
-- REALTIME PUBLICATION
-- -------------------------------------------------------
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['viaturas', 'registos_marcha', 'pedidos', 'anomalias', 'emprestimos_externos']
    LOOP
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', t);
        EXCEPTION WHEN duplicate_object THEN
            NULL;
        END;
    END LOOP;
END $$;
