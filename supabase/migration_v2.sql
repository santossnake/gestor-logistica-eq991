-- =======================================================
-- MIGRAÇÃO v2 - ESQUADRA 991 (IDEMPOTENTE E SEGURA)
-- Execute este script uma vez no SQL Editor do Supabase.
-- Preserva todos os dados existentes (viaturas, marchas, reservas, utilizadores).
-- =======================================================

-- 1. Remover tabela de GPS descontinuada
DROP TABLE IF EXISTS public.historico_posicoes_gps CASCADE;

-- 2. Atualizar tabela viaturas (adicionar colunas em falta e expandir constraint de estado)
ALTER TABLE public.viaturas ADD COLUMN IF NOT EXISTS condutor_atual TEXT;
ALTER TABLE public.viaturas ADD COLUMN IF NOT EXISTS data_ultima_limpeza TIMESTAMPTZ;
ALTER TABLE public.viaturas ADD COLUMN IF NOT EXISTS limpo_por_nip TEXT;
ALTER TABLE public.viaturas ADD COLUMN IF NOT EXISTS data_proxima_revisao DATE DEFAULT '2027-08-02';
ALTER TABLE public.viaturas ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

ALTER TABLE public.viaturas DROP CONSTRAINT IF EXISTS viaturas_estado_check;
ALTER TABLE public.viaturas ADD CONSTRAINT viaturas_estado_check
    CHECK (estado IN ('DISPONIVEL', 'RESERVADA', 'EM_USO', 'EMPRESTADA_EXTERNO', 'MANUTENCAO'));

-- 3. Atualizar tabela registos_marcha (adicionar passageiros, fora_da_unidade, updated_at)
ALTER TABLE public.registos_marcha ADD COLUMN IF NOT EXISTS fora_da_unidade BOOLEAN DEFAULT false;
ALTER TABLE public.registos_marcha ADD COLUMN IF NOT EXISTS passageiros_trigramas TEXT;
ALTER TABLE public.registos_marcha ADD COLUMN IF NOT EXISTS trigrama_ou_condutor_inicio TEXT;
ALTER TABLE public.registos_marcha ADD COLUMN IF NOT EXISTS trigrama_ou_condutor_fim TEXT;
ALTER TABLE public.registos_marcha ADD COLUMN IF NOT EXISTS destino_funcao TEXT;
ALTER TABLE public.registos_marcha ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- 4. Atualizar tabela anomalias
ALTER TABLE public.anomalias ADD COLUMN IF NOT EXISTS reportado_por TEXT;

-- 5. Atualizar tabela utilizadores_logistica (garantir coluna password)
ALTER TABLE public.utilizadores_logistica ADD COLUMN IF NOT EXISTS password TEXT DEFAULT '123456';
UPDATE public.utilizadores_logistica SET password = '123456' WHERE password IS NULL OR trim(password) = '';

-- 6. Atualizar constraint de emprestimos_externos para aceitar DEVOLVIDO / CONCLUIDO
ALTER TABLE public.emprestimos_externos DROP CONSTRAINT IF EXISTS emprestimos_externos_estado_check;
ALTER TABLE public.emprestimos_externos ADD CONSTRAINT emprestimos_externos_estado_check
    CHECK (estado IN ('ATIVO', 'CONCLUIDO', 'DEVOLVIDO'));

-- 7. Garantir tabela registos_abastecimento (e remover colunas GPS obsoletas opcionalmente)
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

-- 8. Criar tabela auditoria_logistica (substitui logs em localStorage)
CREATE TABLE IF NOT EXISTS public.auditoria_logistica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trigrama TEXT NOT NULL,
    categoria TEXT NOT NULL,
    acao TEXT NOT NULL,
    detalhes TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 9. Limpeza de inconsistências antigas:
-- Fechar marchas órfãs abertas em viaturas que já estão marcadas como DISPONIVEL
UPDATE public.registos_marcha rm
SET data_chegada = COALESCE(v.updated_at, now()),
    km_final = COALESCE(rm.km_final, v.km_atuais),
    trigrama_ou_condutor_fim = COALESCE(rm.trigrama_ou_condutor_fim, 'FECHO_MIGRACAO_V2'),
    fechado_por_admin = true
FROM public.viaturas v
WHERE rm.viatura_id = v.id
  AND rm.data_chegada IS NULL
  AND v.estado = 'DISPONIVEL';

-- Sincronizar condutor_atual das viaturas que estão efetivamente EM_USO
UPDATE public.viaturas v
SET condutor_atual = COALESCE(
    (
        SELECT rm.trigrama_ou_condutor_inicio
        FROM public.registos_marcha rm
        WHERE rm.viatura_id = v.id AND rm.data_chegada IS NULL
        ORDER BY rm.data_saida DESC
        LIMIT 1
    ),
    v.localizacao_atual_chave
)
WHERE v.estado = 'EM_USO' AND (v.condutor_atual IS NULL OR trim(v.condutor_atual) = '');

-- 10. Índices
CREATE INDEX IF NOT EXISTS idx_marchas_viatura_aberta
    ON public.registos_marcha (viatura_id, data_saida DESC)
    WHERE data_chegada IS NULL;

CREATE INDEX IF NOT EXISTS idx_pedidos_viatura_aprovado
    ON public.pedidos (viatura_id, data_inicio, data_fim)
    WHERE estado_pedido = 'APROVADO';

CREATE INDEX IF NOT EXISTS idx_anomalias_viatura_pendente
    ON public.anomalias (viatura_id)
    WHERE estado_anomalia <> 'RESOLVIDO';

-- 11. Funções Atómicas RPC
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
    UPDATE public.registos_marcha
    SET data_chegada = v_now,
        km_final = COALESCE(km_final, GREATEST(km_inicial, p_km_inicial)),
        trigrama_ou_condutor_fim = COALESCE(trigrama_ou_condutor_fim, 'FECHO AUTOMÁTICO'),
        fechado_por_admin = true,
        updated_at = v_now
    WHERE viatura_id = p_viatura_id AND data_chegada IS NULL;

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

    UPDATE public.registos_marcha
    SET data_chegada = v_now,
        km_final = COALESCE(km_final, v_km),
        nip_fim = COALESCE(NULLIF(trim(p_novo_nip), ''), 'N/D'),
        trigrama_ou_condutor_fim = COALESCE(NULLIF(trim(p_condutor_que_entrega), ''), trigrama_ou_condutor_inicio),
        localizacao_chave = 'Troca para ' || trim(p_novo_condutor),
        localizacao_viatura = 'Em Troca de Serviço',
        updated_at = v_now
    WHERE viatura_id = p_viatura_id AND data_chegada IS NULL;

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

-- 12. RLS Policies para novas tabelas
ALTER TABLE public.registos_abastecimento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_logistica ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_all_registos_abastecimento" ON public.registos_abastecimento;
CREATE POLICY "allow_all_registos_abastecimento" ON public.registos_abastecimento FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_all_auditoria_logistica" ON public.auditoria_logistica;
CREATE POLICY "allow_all_auditoria_logistica" ON public.auditoria_logistica FOR ALL USING (true) WITH CHECK (true);

-- 13. Ativar Supabase Realtime nas tabelas principais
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
