DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'perfil'
    WHERE c.conrelid = 'public.users'::regclass
      AND c.contype = 'c'
      AND a.attnum = ANY(c.conkey)
  LOOP
    EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;
UPDATE public.users
SET perfil = CASE perfil
  WHEN 'SOLICITANTE' THEN 'PROFESSOR'
  WHEN 'ATENDENTE' THEN 'GESTOR'
  WHEN 'ADMIN' THEN 'SUPER_ADMIN'
  ELSE perfil
END;
ALTER TABLE public.users
  ADD CONSTRAINT users_perfil_check
  CHECK (perfil IN ('PROFESSOR','GESTOR','TECNICO','SUPER_ADMIN'));
ALTER TABLE public.users ALTER COLUMN perfil SET DEFAULT 'PROFESSOR';
