-- Substituto mínimo do ambiente Supabase para o PGlite (testes e tela Segurança).
-- NÃO é uma migração: no Supabase real esses objetos já existem.
create role anon nologin;
create role authenticated nologin;

create schema auth;
create table auth.users (id uuid primary key);

-- Mesmo contrato do Supabase: o id de quem chamou vem do JWT.
create function auth.uid()
returns uuid
language sql
stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Reproduz os privilégios padrão do Supabase, para provar que as migrações os removem.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
