-- Repertório compartilhado com a banda.
-- Só acrescenta: não altera songs, setlists nem as regras de acesso delas.
-- O dono cria um link por repertório; quem tem o link lê o repertório pela função
-- shared_setlist(), sem conta e sem poder gravar nada.

create table public.setlist_shares (
  user_id    uuid not null default auth.uid(),
  setlist_id text not null,
  token      text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  primary key (user_id, setlist_id),
  foreign key (user_id, setlist_id) references public.setlists (user_id, id) on delete cascade
);

alter table public.setlist_shares enable row level security;

create policy "setlist_shares: dono lê" on public.setlist_shares
  for select to authenticated using (user_id = (select auth.uid()));
create policy "setlist_shares: dono cria" on public.setlist_shares
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "setlist_shares: dono apaga" on public.setlist_shares
  for delete to authenticated using (user_id = (select auth.uid()));

-- O dono só informa o repertório: conta, código do link e data vêm sempre do banco.
revoke all on public.setlist_shares from public, anon, authenticated;
grant select, delete on public.setlist_shares to authenticated;
grant insert (setlist_id) on public.setlist_shares to authenticated;

-- Única porta de leitura para a banda. Devolve null se o link não existe mais
-- ou se o repertório foi excluído, e só os campos que a cifra precisa.
create function public.shared_setlist(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', l.data ->> 'name',
    'songs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id,
               'title', s.data -> 'title',
               'key', s.data -> 'key',
               'sections', s.data -> 'sections',
               'offset', s.data -> '_offset'
             ) order by i.ord)
      from jsonb_array_elements_text(
             case when jsonb_typeof(l.data -> 'songIds') = 'array' then l.data -> 'songIds' else '[]'::jsonb end
           ) with ordinality as i(song_id, ord)
      join public.songs s on s.user_id = l.user_id and s.id = i.song_id and not s.deleted
    ), '[]'::jsonb)
  )
  from public.setlist_shares h
  join public.setlists l on l.user_id = h.user_id and l.id = h.setlist_id and not l.deleted
  where h.token = p_token
$$;

revoke all on function public.shared_setlist(text) from public;
grant execute on function public.shared_setlist(text) to anon, authenticated;
