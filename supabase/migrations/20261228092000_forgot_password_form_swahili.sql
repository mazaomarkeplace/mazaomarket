begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('ACCOUNT RECOVERY', 'UREJESHWAJI WA AKAUNTI'),
  ('Reset your password.', 'Weka upya nenosiri lako.'),
  ('Enter your username and registered email. If both match an eligible account, we’ll email a secure reset link. We never email passwords.', 'Weka jina lako la mtumiaji na barua pepe iliyosajiliwa. Kama yote mawili yanalingana na akaunti inayostahiki, tutatuma kiungo salama cha kuweka upya kwa barua pepe. Hatutumi kamwe manenosiri kwa barua pepe.'),
  ('Registered email address', 'Barua pepe iliyosajiliwa'),
  ('Email reset link', 'Tuma barua pepe ya uthibitisho'),
  ('Sending link…', 'Inatuma kiungo…'),
  ('Remembered your password?', 'Umekumbuka nenosiri lako?'),
  ('Remembered your password? Sign in', 'Umekumbuka nenosiri lako? Ingia'),
  ('If the username and email match an active account, a password reset link will be sent.', 'Ikiwa jina la mtumiaji na barua pepe vinalingana na akaunti inayotumika, kiungo cha kuweka upya nenosiri kitatumwa.'),
  ('Could not request a password reset.', 'Imeshindikana kuomba kuweka upya nenosiri.')
on conflict (lower(btrim(english_phrase)))
do nothing;

commit;
