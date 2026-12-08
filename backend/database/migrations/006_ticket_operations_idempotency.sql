-- Evita efeitos duplicados quando atribuições/classificações offline são reenviadas.
CREATE TABLE IF NOT EXISTS public.ticket_client_operations (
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

ALTER TABLE public.ticket_client_operations ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON public.ticket_client_operations FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON public.ticket_client_operations FROM authenticated;
    END IF;
END $$;
