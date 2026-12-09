-- Anexos dos chamados (PDF/imagem) com o texto extraído pelo OCR e os dados
-- identificados nele (tombamento/patrimônio, ordem de serviço, número de série).
-- Responsável: Hilccer (backend de OCR). Revisar com Alexcia (banco de dados).
-- Numerada 010 para vir depois da 004-007 (offline/push) e da 008-009 (branch db).
CREATE TABLE IF NOT EXISTS public.ticket_attachments (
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
CREATE UNIQUE INDEX IF NOT EXISTS ticket_attachments_arquivo_unique ON public.ticket_attachments (chamado_id, sha256);
CREATE INDEX IF NOT EXISTS ticket_attachments_chamado_idx ON public.ticket_attachments (chamado_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS ticket_attachments_usuario_idx ON public.ticket_attachments (usuario_id);
-- Índices para buscar chamados por tombamento, OS ou palavras do texto extraído.
CREATE INDEX IF NOT EXISTS ticket_attachments_tombamentos_idx ON public.ticket_attachments USING GIN (tombamentos);
CREATE INDEX IF NOT EXISTS ticket_attachments_ordens_servico_idx ON public.ticket_attachments USING GIN (ordens_servico);
CREATE INDEX IF NOT EXISTS ticket_attachments_texto_idx ON public.ticket_attachments
 USING GIN (to_tsvector('portuguese', coalesce(texto_busca, '')));

ALTER TABLE public.ticket_attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ticket_attachments FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.ticket_attachments_id_seq FROM anon, authenticated;
