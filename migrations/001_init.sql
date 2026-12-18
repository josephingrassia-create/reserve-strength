create table profiles (
  id text primary key,
  display_name text not null,
  goals text not null default '',
  limitations text not null default '',
  reminder_enabled boolean not null default false,
  reminder_time text not null default '19:30',
  timezone text not null default 'America/Los_Angeles',
  created_at timestamptz not null default now()
);

insert into profiles (id, display_name) values
  ('mom', 'Mom'),
  ('dad', 'Dad');

create table equipment (
  id text primary key,
  name text not null,
  category text not null default 'Machine',
  muscles text not null default '',
  photo_base64 text,
  photo_mime text,
  labeled boolean not null default false,
  created_at timestamptz not null default now()
);

create table workouts (
  id text primary key,
  profile_id text not null references profiles (id),
  title text not null,
  prompt text not null default '',
  duration_min integer not null default 45,
  plan jsonb not null,
  source text not null default 'builtin',
  created_at timestamptz not null default now()
);

create index workouts_profile_idx on workouts (profile_id, created_at desc);

create table schedule (
  profile_id text not null references profiles (id),
  day_of_week integer not null check (day_of_week between 0 and 6),
  workout_id text not null references workouts (id) on delete cascade,
  primary key (profile_id, day_of_week)
);

create table sessions (
  id text primary key,
  profile_id text not null references profiles (id),
  workout_id text,
  title text not null,
  plan jsonb not null,
  status text not null default 'active',
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index sessions_profile_idx on sessions (profile_id, started_at desc);

create table set_logs (
  id text primary key,
  session_id text not null references sessions (id) on delete cascade,
  profile_id text not null,
  log_key text not null,
  exercise_name text not null,
  set_number integer not null,
  weight_lb double precision,
  reps integer,
  created_at timestamptz not null default now(),
  unique (session_id, log_key, set_number)
);

create index set_logs_profile_idx on set_logs (profile_id, created_at desc);

create table push_subscriptions (
  id text primary key,
  profile_id text not null references profiles (id),
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (profile_id, endpoint)
);

create table vapid_keys (
  id integer primary key,
  public_key text not null,
  private_key text not null,
  subject text not null,
  created_at timestamptz not null default now()
);

create table reminder_sends (
  profile_id text not null,
  workout_date text not null,
  sent_at timestamptz not null default now(),
  primary key (profile_id, workout_date)
);

create table rate_limits (
  bucket text primary key,
  count integer not null,
  window_start timestamptz not null default now()
);

create table app_kv (
  key text primary key,
  value text not null
);
