-- NULL role is not rejected by `NOT IN`. Non-members must be forbidden.

create or replace function public.list_team_devices(p_team_id uuid)
returns table (
  id uuid,
  user_id uuid,
  platform text,
  label text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reject_revoked_device();
  if public.team_role(p_team_id) is null
     or public.team_role(p_team_id) not in ('owner', 'admin') then
    raise exception 'forbidden';
  end if;
  return query
  select d.id, d.user_id, d.platform, d.label, d.created_at
  from public.user_devices d
  join public.team_members tm on tm.user_id = d.user_id and tm.team_id = p_team_id
  where d.revoked_at is null
  order by d.created_at;
end;
$$;

create or replace function public.request_device_lock(p_team_id uuid, p_device_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_device public.user_devices;
  v_request uuid;
begin
  perform public.reject_revoked_device();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_role := public.team_role(p_team_id, v_uid);
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'forbidden';
  end if;

  select * into v_device from public.user_devices where id = p_device_id;
  if not found then
    raise exception 'not_a_member';
  end if;
  if not public.is_team_member(p_team_id, v_device.user_id) then
    raise exception 'not_a_member';
  end if;

  select id into v_request
  from public.device_clear_requests
  where device_id = p_device_id and status = 'pending';
  if v_request is not null then
    return jsonb_build_object('request_id', v_request, 'status', 'pending');
  end if;

  update public.user_devices
  set revoked_at = now(), updated_at = now()
  where id = p_device_id;

  delete from auth.sessions
  where id = v_device.session_id and user_id = v_device.user_id;

  if v_device.push_token is not null then
    delete from public.push_tokens
    where user_id = v_device.user_id and token = v_device.push_token;
  end if;

  insert into public.device_clear_requests (
    device_id, team_id, actor_user_id, target_user_id, status
  )
  values (p_device_id, p_team_id, v_uid, v_device.user_id, 'pending')
  returning id into v_request;

  insert into public.device_access_audit (
    actor_user_id, target_user_id, device_id, team_id, status
  )
  values (v_uid, v_device.user_id, p_device_id, p_team_id, 'revoked');

  insert into public.push_outbox (event_type, team_id, actor_user_id, title, body, data)
  values (
    'device_check',
    p_team_id,
    v_uid,
    'SafeRadius',
    'Open SafeRadius to check this phone.',
    jsonb_build_object('type', 'device_check', 'device_id', p_device_id)
  );

  return jsonb_build_object('request_id', v_request, 'status', 'pending');
end;
$$;
