create table if not exists public.about_page_content (
  id integer primary key check (id = 1),
  english_content text not null,
  swahili_content text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint about_english_required check (char_length(btrim(english_content)) > 0),
  constraint about_swahili_required check (char_length(btrim(swahili_content)) > 0),
  constraint about_english_size check (char_length(english_content) <= 30000),
  constraint about_swahili_size check (char_length(swahili_content) <= 30000)
);

alter table public.about_page_content enable row level security;
revoke all on public.about_page_content from public, anon, authenticated;
grant all on public.about_page_content to service_role;

insert into public.about_page_content (id, english_content, swahili_content)
values (
  1,
  $about_en$# About Mazaomarket

Mazaomarket is an online marketplace that connects buyers and sellers of agricultural produce in Tanzania. Buyers can browse produce listings and post requests, while sellers can list available produce and respond to buyer requests.

Our aim is to make it easier for people in the agricultural supply chain to find one another and arrange produce transactions through a shared marketplace.$about_en$,
  $about_sw$# Kuhusu Mazaomarket

Mazaomarket ni soko la mtandaoni linalowaunganisha wanunuzi na wauzaji wa mazao ya kilimo nchini Tanzania. Wanunuzi wanaweza kutafuta matangazo ya mazao na kuweka maombi ya mazao, huku wauzaji wakitangaza mazao waliyonayo na kujibu maombi ya wanunuzi.

Lengo letu ni kurahisisha watu katika mnyororo wa thamani wa kilimo kuwasiliana na kupanga miamala ya mazao kupitia soko moja.$about_sw$
)
on conflict (id) do nothing;
