-- Índices usados pela fila: filtros por status/departamento e ordem por prazo.
CREATE INDEX IF NOT EXISTS tickets_prazo_sla_idx ON public.tickets(prazo_sla, id);
CREATE INDEX IF NOT EXISTS tickets_status_idx ON public.tickets(status);
CREATE INDEX IF NOT EXISTS tickets_department_idx ON public.tickets(department_id);
