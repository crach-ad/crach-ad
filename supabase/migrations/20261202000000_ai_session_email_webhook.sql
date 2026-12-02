-- On each new AI session sign-up, ask crachad.com to send the owner alert and
-- the registrant confirmation. The bearer secret lives in Supabase Vault
-- (name: ai_session_webhook_secret) and in Vercel as AI_SESSION_WEBHOOK_SECRET.
-- pg_net is asynchronous: the sign-up insert never waits on or fails because
-- of email delivery. Only the row id is sent; the endpoint re-reads the row.
create extension if not exists pg_net with schema extensions;

create or replace function public.notify_ai_session_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret text;
begin
  select decrypted_secret into secret
  from vault.decrypted_secrets
  where name = 'ai_session_webhook_secret';

  if secret is null then
    raise warning 'ai_session_webhook_secret missing; no email for %', new.id;
    return new;
  end if;

  perform net.http_post(
    url := 'https://crachad.com/api/ai-session-emails',
    body := jsonb_build_object(
      'type', 'INSERT',
      'schema', 'public',
      'table', 'ai_session_registrations',
      'record', jsonb_build_object('id', new.id)
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || secret
    ),
    timeout_milliseconds := 60000
  );
  return new;
end;
$$;

revoke all on function public.notify_ai_session_registration() from public, anon, authenticated;

drop trigger if exists ai_session_registration_email on public.ai_session_registrations;
create trigger ai_session_registration_email
  after insert on public.ai_session_registrations
  for each row execute function public.notify_ai_session_registration();
