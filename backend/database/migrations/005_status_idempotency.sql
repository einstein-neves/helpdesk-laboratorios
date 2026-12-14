-- identifica reenvios da mesma alteração de status.
ALTER TABLE public.ticket_history
    ADD COLUMN IF NOT EXISTS client_operation_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS ticket_history_usuario_operation_unique
    ON public.ticket_history (usuario_id, client_operation_id);