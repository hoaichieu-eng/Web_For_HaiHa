-- Run once in Supabase SQL Editor. Existing activity and receipts are preserved.
alter table public.activity_events add column if not exists details jsonb;

create or replace function public.record_shared_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  device text := coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-app-device', '');
  data_key text;
  before_value jsonb;
  after_value jsonb;
  old_item jsonb;
  new_item jsonb;
  changed record;
  change_action text;
begin
  if auth.uid() is null or device = '' then return null; end if;
  if tg_op <> 'INSERT' then before_value := old.value; data_key := old.key; end if;
  if tg_op <> 'DELETE' then after_value := new.value; data_key := new.key; end if;
  if before_value is not distinct from after_value then return null; end if;
  if data_key in ('love-trash', 'love-match-history') then return null; end if;
  if (jsonb_typeof(before_value) = 'array' or before_value is null)
    and (jsonb_typeof(after_value) = 'array' or after_value is null)
    and exists (select 1 from jsonb_array_elements(coalesce(after_value, before_value, '[]'::jsonb)) v where v ->> 'id' is not null)
  then
    for changed in
      select b.value as old_record, a.value as new_record
      from jsonb_array_elements(coalesce(before_value, '[]'::jsonb)) b
      full join jsonb_array_elements(coalesce(after_value, '[]'::jsonb)) a on a.value ->> 'id' = b.value ->> 'id'
      where b.value is distinct from a.value
    loop
      old_item := changed.old_record; new_item := changed.new_record;
      change_action := case when new_item is null or new_item ->> 'deleted' = 'true' then 'deleted'
        when old_item is null or old_item ->> 'deleted' = 'true' then 'added' else 'updated' end;
      insert into public.activity_events(actor_id, actor_device, key, action, details)
        values (auth.uid(), device, data_key, change_action, jsonb_build_object('id', coalesce(new_item ->> 'id', old_item ->> 'id')));
    end loop;
  else
    change_action := case when after_value is null or after_value ->> 'deleted' = 'true' or data_key = 'album:removed-samples' then 'deleted'
      when before_value is null then 'added'
      when jsonb_typeof(before_value) = 'array' and jsonb_typeof(after_value) = 'array' then
        case when jsonb_array_length(after_value) > jsonb_array_length(before_value) then 'added'
          when jsonb_array_length(after_value) < jsonb_array_length(before_value) then 'deleted' else 'updated' end
      else 'updated' end;
    insert into public.activity_events(actor_id, actor_device, key, action)
      values (auth.uid(), device, data_key, change_action);
  end if;
  return null;
end;
$$;
revoke all on function public.record_shared_activity() from public, anon, authenticated;
