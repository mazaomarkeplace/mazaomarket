begin;

alter table public.website_account_type_change_requests
  add column if not exists user_dismissed_at timestamptz;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Dismiss result', 'Ondoa matokeo'),
  ('Dismissing…', 'Inaondoa…'),
  ('Could not dismiss this account type change request.', 'Haikuweza kuficha ombi hili la kubadilisha aina ya akaunti.'),
  ('This account type change result is not available to dismiss.', 'Matokeo haya ya ombi la kubadilisha aina ya akaunti hayawezi kufichwa.'),
  ('Sign in again before dismissing this result.', 'Ingia tena kabla ya kuficha matokeo haya.'),
  ('Enter a valid account type change request.', 'Weka ombi sahihi la kubadilisha aina ya akaunti.'),
  ('Approved', 'Imeidhinishwa'),
  ('Rejected', 'Imekataliwa'),
  ('Cancelled', 'Limeghairiwa'),
  ('Previous account type:', 'Aina ya awali ya akaunti:'),
  ('Approved on:', 'Iliidhinishwa tarehe:'),
  ('Rejected on:', 'Ilikataliwa tarehe:'),
  ('Cancelled on:', 'Ilighairiwa tarehe:'),
  ('Approval date unavailable.', 'Tarehe ya idhini haipatikani.'),
  ('Decision date unavailable.', 'Tarehe ya uamuzi haipatikani.')
on conflict (lower(btrim(english_phrase)))
do nothing;

notify pgrst, 'reload schema';

commit;
