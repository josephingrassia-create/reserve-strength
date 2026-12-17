create table programs (
  id text primary key,
  profile_id text not null references profiles (id),
  title text not null,
  status text not null default 'active',
  start_date text not null,
  source text not null default 'builtin',
  questionnaire jsonb not null,
  weeks jsonb not null,
  created_at timestamptz not null default now()
);

create index programs_profile_idx on programs (profile_id, created_at desc);

create table day_overrides (
  profile_id text not null references profiles (id),
  date_key text not null,
  workout_id text not null,
  note text not null default '',
  primary key (profile_id, date_key)
);
