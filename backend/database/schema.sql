-- Instalacao inicial no Supabase. Nao substitui migracoes de bancos existentes.
BEGIN;
CREATE TABLE public.departments (
 id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 nome VARCHAR(150) NOT NULL CHECK (length(trim(nome)) > 0),
 ativo BOOLEAN NOT NULL DEFAULT TRUE,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 atualizado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX departments_nome_unique ON public.departments (lower(nome));
CREATE TABLE public.users (
 id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 auth_user_id UUID NOT NULL,
 nome VARCHAR(150) NOT NULL CHECK (length(trim(nome)) > 0),
 email VARCHAR(254) NOT NULL CHECK (email = lower(trim(email))),
 perfil VARCHAR(20) NOT NULL DEFAULT 'PROFESSOR'
  CHECK (perfil IN ('PROFESSOR','GESTOR','TECNICO','SUPER_ADMIN')),
 ativo BOOLEAN NOT NULL DEFAULT TRUE,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 atualizado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Mantém a referência de identidade no Supabase, quando o schema auth existir.
DO $$ BEGIN
 IF to_regclass('auth.users') IS NOT NULL THEN
  ALTER TABLE public.users ADD CONSTRAINT users_auth_user_id_fkey
   FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
 END IF;
END $$;
CREATE UNIQUE INDEX users_auth_user_id_unique ON public.users(auth_user_id);
CREATE UNIQUE INDEX users_email_unique ON public.users (lower(email));
-- Senhas sao gerenciadas exclusivamente pelo Supabase Auth.
CREATE TABLE public.user_departments (
 user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 department_id INTEGER NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (user_id, department_id)
);
CREATE TABLE public.tickets (
 id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 titulo VARCHAR(200) NOT NULL CHECK (length(trim(titulo)) > 0),
 descricao TEXT NOT NULL CHECK (length(trim(descricao)) BETWEEN 1 AND 10000),
 laboratorio VARCHAR(150) NOT NULL CHECK (length(trim(laboratorio)) > 0),
 categoria VARCHAR(100),
 prioridade VARCHAR(20) NOT NULL DEFAULT 'MEDIA' CHECK (prioridade IN ('ALTA','MEDIA','BAIXA')),
 status VARCHAR(20) NOT NULL DEFAULT 'ABERTO'
  CHECK (status IN ('ABERTO','EM_ATENDIMENTO','PENDENTE','RESOLVIDO','FECHADO')),
 solicitante_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 tecnico_id INTEGER REFERENCES public.users(id) ON DELETE RESTRICT,
 department_id INTEGER REFERENCES public.departments(id) ON DELETE RESTRICT,
 client_request_id UUID,
 nivel_sla VARCHAR(2) NOT NULL DEFAULT 'P3' CHECK (nivel_sla IN ('P1','P2','P3','P4')),
 prazo_sla TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '24 hours'),
 data_abertura TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 data_atualizacao TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE public.ticket_history (
 id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 chamado_id INTEGER NOT NULL REFERENCES public.tickets(id) ON DELETE RESTRICT,
 usuario_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 status_anterior VARCHAR(20) NOT NULL CHECK (status_anterior IN ('ABERTO','EM_ATENDIMENTO','PENDENTE','RESOLVIDO','FECHADO')),
 status_novo VARCHAR(20) NOT NULL CHECK (status_novo IN ('ABERTO','EM_ATENDIMENTO','PENDENTE','RESOLVIDO','FECHADO')),
 observacao TEXT CHECK (length(observacao) <= 2000),
 data_alteracao TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 client_operation_id UUID
);
CREATE TABLE public.ticket_client_operations (
 usuario_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 client_operation_id UUID NOT NULL,
 chamado_id INTEGER NOT NULL REFERENCES public.tickets(id) ON DELETE RESTRICT,
 tipo VARCHAR(30) NOT NULL CHECK (tipo IN ('ATRIBUIR_TECNICO','CLASSIFICAR_CHAMADO')),
 department_id INTEGER REFERENCES public.departments(id) ON DELETE RESTRICT,
 tecnico_id INTEGER REFERENCES public.users(id) ON DELETE RESTRICT,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (usuario_id, client_operation_id),
 CHECK ((tipo = 'ATRIBUIR_TECNICO' AND tecnico_id IS NOT NULL AND department_id IS NULL)
     OR (tipo = 'CLASSIFICAR_CHAMADO' AND department_id IS NOT NULL AND tecnico_id IS NULL))
);
CREATE TABLE public.push_subscriptions (
 id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 endpoint TEXT NOT NULL UNIQUE,
 p256dh TEXT NOT NULL,
 auth TEXT NOT NULL,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX tickets_solicitante_idx ON public.tickets(solicitante_id);
CREATE INDEX tickets_tecnico_idx ON public.tickets(tecnico_id);
CREATE INDEX tickets_department_idx ON public.tickets(department_id);
CREATE INDEX user_departments_department_idx ON public.user_departments(department_id,user_id);
CREATE INDEX push_subscriptions_user_idx ON public.push_subscriptions(user_id);
CREATE INDEX tickets_fila_idx ON public.tickets(status, data_abertura);
CREATE INDEX tickets_prazo_sla_idx ON public.tickets(prazo_sla, id);
CREATE INDEX tickets_status_idx ON public.tickets(status);
CREATE INDEX history_chamado_data_idx ON public.ticket_history(chamado_id, data_alteracao DESC);
CREATE INDEX history_usuario_idx ON public.ticket_history(usuario_id);
CREATE UNIQUE INDEX tickets_solicitante_client_request_unique
    ON public.tickets (solicitante_id, client_request_id);
CREATE UNIQUE INDEX ticket_history_usuario_operation_unique
    ON public.ticket_history (usuario_id, client_operation_id);
-- Sem politicas publicas: acesso de usuarios passa pelo Express.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_client_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
  REVOKE ALL ON public.users, public.departments, public.user_departments, public.tickets, public.ticket_history, public.ticket_client_operations, public.push_subscriptions, public.ticket_attachments FROM anon;
  REVOKE ALL ON SEQUENCE public.users_id_seq, public.departments_id_seq, public.tickets_id_seq, public.ticket_history_id_seq, public.push_subscriptions_id_seq, public.ticket_attachments_id_seq FROM anon;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
  REVOKE ALL ON public.users, public.departments, public.user_departments, public.tickets, public.ticket_history, public.ticket_client_operations, public.push_subscriptions, public.ticket_attachments FROM authenticated;
  REVOKE ALL ON SEQUENCE public.users_id_seq, public.departments_id_seq, public.tickets_id_seq, public.ticket_history_id_seq, public.push_subscriptions_id_seq, public.ticket_attachments_id_seq FROM authenticated;
 END IF;
END $$;
-- Anexos dos chamados (PDF/imagem) com o texto extraído pelo OCR e os dados
-- identificados nele (tombamento/patrimônio, ordem de serviço, número de série).
CREATE TABLE public.ticket_attachments (
 id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 chamado_id INTEGER NOT NULL REFERENCES public.tickets(id) ON DELETE RESTRICT,
 usuario_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 nome_arquivo VARCHAR(255) NOT NULL CHECK (length(trim(nome_arquivo)) > 0),
 tipo_mime VARCHAR(50) NOT NULL CHECK (tipo_mime IN ('application/pdf','image/png','image/jpeg','image/webp')),
 tamanho_bytes INTEGER NOT NULL CHECK (tamanho_bytes BETWEEN 1 AND 10485760),
 sha256 CHAR(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
 conteudo BYTEA NOT NULL,
 status_ocr VARCHAR(20) NOT NULL CHECK (status_ocr IN ('CONCLUIDO','SEM_TEXTO','FALHOU')),
 metodo_ocr VARCHAR(20) CHECK (metodo_ocr IN ('TEXTO_PDF','OCR','MISTO')),
 confianca_ocr NUMERIC(5,2) CHECK (confianca_ocr BETWEEN 0 AND 100),
 paginas_totais INTEGER CHECK (paginas_totais >= 0),
 paginas_processadas INTEGER CHECK (paginas_processadas >= 0),
 texto_extraido TEXT CHECK (length(texto_extraido) <= 100000),
 -- Cópia do texto sem acentos e em minúsculas, só para a busca ("lâmpada" acha "lampada").
 texto_busca TEXT CHECK (length(texto_busca) <= 100000),
 tipo_documento VARCHAR(30) CHECK (tipo_documento IN ('LAUDO_TECNICO','ORDEM_SERVICO','NOTA_FISCAL','TERMO_PATRIMONIAL','OUTRO')),
 tombamentos TEXT[] NOT NULL DEFAULT '{}',
 ordens_servico TEXT[] NOT NULL DEFAULT '{}',
 numeros_serie TEXT[] NOT NULL DEFAULT '{}',
 dados_extraidos JSONB NOT NULL DEFAULT '{}'::jsonb,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- O mesmo arquivo não é anexado duas vezes ao mesmo chamado.
CREATE UNIQUE INDEX ticket_attachments_arquivo_unique ON public.ticket_attachments (chamado_id, sha256);
CREATE INDEX ticket_attachments_chamado_idx ON public.ticket_attachments (chamado_id, criado_em DESC);
CREATE INDEX ticket_attachments_usuario_idx ON public.ticket_attachments (usuario_id);
-- Índices para buscar chamados por tombamento, OS ou palavras do texto extraído.
CREATE INDEX ticket_attachments_tombamentos_idx ON public.ticket_attachments USING GIN (tombamentos);
CREATE INDEX ticket_attachments_ordens_servico_idx ON public.ticket_attachments USING GIN (ordens_servico);
CREATE INDEX ticket_attachments_texto_idx ON public.ticket_attachments
 USING GIN (to_tsvector('portuguese', coalesce(texto_busca, '')));

ALTER TABLE public.ticket_attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ticket_attachments FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.ticket_attachments_id_seq FROM anon, authenticated;
COMMIT;
