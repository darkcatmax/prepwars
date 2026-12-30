-- Seed default achievements for PrepWars
insert into public.achievements (id, name, description) values
  ('first-win', 'First Blood', 'Win your first match.'),
  ('hot-streak', 'Hot Streak', 'Land 5 correct answers in a row in one match.'),
  ('veteran', 'Veteran', 'Finish 10 matches.'),
  ('perfect', 'Perfect Paper', 'Answer at least 5 questions with 100% accuracy.'),
  ('scholar', 'Scholar', 'Reach 500 XP.')
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description;
