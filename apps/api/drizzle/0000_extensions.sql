-- Extensões usadas pelo Olympia:
--   citext:   e-mail sem diferenciar maiúsculas (users.email)
--   pg_trgm:  busca aproximada de alimentos por nome
--   unaccent: busca sem acento
CREATE EXTENSION IF NOT EXISTS citext;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;
