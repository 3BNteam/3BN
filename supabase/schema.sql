create table if not exists public.client_requests (
  id bigint generated always as identity primary key,
  name text not null,
  phone text not null,
  service text not null,
  message text not null,
  created_at timestamptz not null default now(),
  constraint client_requests_name_length check (char_length(btrim(name)) between 2 and 100),
  constraint client_requests_phone_format check (phone ~ '^[0-9+() -]{8,20}$'),
  constraint client_requests_service check (service in ('business-website', 'online-store', 'landing-page', 'booking-system', 'other')),
  constraint client_requests_message_length check (char_length(btrim(message)) between 2 and 2000)
);

alter table public.client_requests enable row level security;

revoke all on table public.client_requests from anon, authenticated, public;
grant insert (name, phone, service, message) on table public.client_requests to anon;

drop policy if exists "Public can submit client requests" on public.client_requests;
create policy "Public can submit client requests"
  on public.client_requests
  for insert
  to anon
  with check (
    char_length(btrim(name)) between 2 and 100
    and phone ~ '^[0-9+() -]{8,20}$'
    and service in ('business-website', 'online-store', 'landing-page', 'booking-system', 'other')
    and char_length(btrim(message)) between 2 and 2000
  );
