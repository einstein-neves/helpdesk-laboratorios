-- Adiciona roteamento departamental sem apagar ou reclassificar chamados existentes.
CREATE TABLE IF NOT EXISTS public.departments (
 id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 nome VARCHAR(150) NOT NULL CHECK (length(trim(nome)) > 0),
 ativo BOOLEAN NOT NULL DEFAULT TRUE,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 atualizado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS departments_nome_unique ON public.departments (lower(nome));

CREATE TABLE IF NOT EXISTS public.user_departments (
 user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 department_id INTEGER NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (user_id, department_id)
);
CREATE INDEX IF NOT EXISTS user_departments_department_idx ON public.user_departments(department_id,user_id);

ALTER TABLE public.tickets
 ADD COLUMN IF NOT EXISTS department_id INTEGER REFERENCES public.departments(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS tickets_department_idx ON public.tickets(department_id);

ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_departments ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE 'REVOKE ALL ON public.departments, public.user_departments FROM anon';
        EXECUTE 'REVOKE ALL ON SEQUENCE public.departments_id_seq FROM anon';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE 'REVOKE ALL ON public.departments, public.user_departments FROM authenticated';
        EXECUTE 'REVOKE ALL ON SEQUENCE public.departments_id_seq FROM authenticated';
    END IF;
END $$;