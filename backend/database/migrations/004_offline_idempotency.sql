-- permite reconhecer reenvios do mesmo chamado criado offline.
ALTER TABLE public.tickets
    ADD COLUMN IF NOT EXISTS client_request_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS tickets_solicitante_client_request_unique
    ON public.tickets (solicitante_id, client_request_id);