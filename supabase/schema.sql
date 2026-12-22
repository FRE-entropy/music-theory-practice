-- 乐理练习：云端学习记录表与访问策略
-- 在 Supabase 控制台 SQL Editor 中执行本文件即可完成建表

-- 每个用户一条练习状态记录（state 字段保存完整的 PracticeState JSON）
create table if not exists public.practice_states (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- 开启行级安全：用户只能读写自己的记录
alter table public.practice_states enable row level security;

drop policy if exists "用户可读取自己的练习记录" on public.practice_states;
create policy "用户可读取自己的练习记录"
  on public.practice_states
  for select
  using (auth.uid() = user_id);

drop policy if exists "用户可新增自己的练习记录" on public.practice_states;
create policy "用户可新增自己的练习记录"
  on public.practice_states
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "用户可更新自己的练习记录" on public.practice_states;
create policy "用户可更新自己的练习记录"
  on public.practice_states
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 开启 Realtime 订阅，让其他设备上传后当前设备能实时收到更新（已加入时自动跳过）
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'practice_states'
  ) then
    alter publication supabase_realtime add table public.practice_states;
  end if;
end $$;
