-- record new wishlist changes in the same transaction as the wish.
begin;

do $$
begin
  if public.schema_version() <> 5 then
    raise exception 'run the migrations up to 005 first: the database is on %', public.schema_version();
  end if;
end;
$$;

drop policy "logs are public" on public.logs;
-- wish activity has the same audience as the wishlists.
create policy "wish activity is private" on public.logs
  for select to anon, authenticated
  using (left(action, 5) <> 'wish_' or (select public.app_user()) is not null);

-- keep a wish's title and owner at the time of the change, even after
-- deletion. links stay on the wish. logs.user_name records who acted.
create function public.log_wish_change()
returns trigger language plpgsql as $$
declare
  wish public.wishes%rowtype;
  info jsonb;
begin
  if public.app_user() is null then return null; end if;

  if tg_op = 'DELETE' then
    wish := old;
  else
    wish := new;
  end if;
  info := jsonb_build_object('wish_id', wish.id, 'owner', wish.owner, 'title', wish.title);

  if tg_op = 'INSERT' then
    insert into public.logs (action, details) values ('wish_added', info);
  elsif tg_op = 'DELETE' then
    insert into public.logs (action, details) values ('wish_deleted', info);
  else
    if old.owner <> new.owner then
      insert into public.logs (action, details) values ('wish_moved', info);
    elsif old.title <> new.title or old.links is distinct from new.links then
      insert into public.logs (action, details) values ('wish_edited', info);
    end if;

    if old.done_at is null and new.done_at is not null then
      insert into public.logs (action, details) values ('wish_completed', info);
    elsif old.done_at is not null and new.done_at is null then
      insert into public.logs (action, details) values ('wish_reopened', info);
    end if;
  end if;
  return null;
end;
$$;

create trigger trg_wishes_log_change
after insert or update or delete on public.wishes
for each row execute function public.log_wish_change();

create or replace function public.schema_version()
returns int
language sql
immutable
as $$
  select 6
$$;

commit;
