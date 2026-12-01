-- =====================================================================
-- 01_lookups.sql — contents of the lookup tables
-- These lists change rarely. The app reads them instead of hard-coding them.
-- =====================================================================

INSERT INTO roles (code, name) VALUES
  ('investor', 'Investor'),
  ('business', 'Business owner'),
  ('admin',    'Platform administrator');

-- Kazakhstan: 17 regions (oblys) and 3 cities of national significance
INSERT INTO regions (id, name_en, name_ru) VALUES
  ( 1, 'Almaty (city)',        'г. Алматы'),
  ( 2, 'Astana (city)',        'г. Астана'),
  ( 3, 'Shymkent (city)',      'г. Шымкент'),
  ( 4, 'Abai Region',          'Абайская область'),
  ( 5, 'Akmola Region',        'Акмолинская область'),
  ( 6, 'Aktobe Region',        'Актюбинская область'),
  ( 7, 'Almaty Region',        'Алматинская область'),
  ( 8, 'Atyrau Region',        'Атырауская область'),
  ( 9, 'East Kazakhstan Region', 'Восточно-Казахстанская область'),
  (10, 'Jambyl Region',        'Жамбылская область'),
  (11, 'Jetisu Region',        'Область Жетісу'),
  (12, 'Karaganda Region',     'Карагандинская область'),
  (13, 'Kostanay Region',      'Костанайская область'),
  (14, 'Kyzylorda Region',     'Кызылординская область'),
  (15, 'Mangystau Region',     'Мангистауская область'),
  (16, 'North Kazakhstan Region', 'Северо-Казахстанская область'),
  (17, 'Pavlodar Region',      'Павлодарская область'),
  (18, 'Turkistan Region',     'Туркестанская область'),
  (19, 'Ulytau Region',        'Область Ұлытау'),
  (20, 'West Kazakhstan Region', 'Западно-Казахстанская область');

INSERT INTO cities (id, region_id, name_en, name_ru) VALUES
  ( 1,  1, 'Almaty',       'Алматы'),
  ( 2,  2, 'Astana',       'Астана'),
  ( 3,  3, 'Shymkent',     'Шымкент'),
  ( 4, 12, 'Karaganda',    'Караганда'),
  ( 5, 12, 'Temirtau',     'Темиртау'),
  ( 6, 12, 'Balkhash',     'Балхаш'),
  ( 7,  6, 'Aktobe',       'Актобе'),
  ( 8, 10, 'Taraz',        'Тараз'),
  ( 9, 17, 'Pavlodar',     'Павлодар'),
  (10, 17, 'Ekibastuz',    'Экибастуз'),
  (11,  9, 'Oskemen',      'Усть-Каменогорск'),
  (12,  9, 'Ridder',       'Риддер'),
  (13,  4, 'Semey',        'Семей'),
  (14,  8, 'Atyrau',       'Атырау'),
  (15, 13, 'Kostanay',     'Костанай'),
  (16, 13, 'Rudny',        'Рудный'),
  (17, 14, 'Kyzylorda',    'Кызылорда'),
  (18, 20, 'Oral',         'Уральск'),
  (19, 16, 'Petropavl',    'Петропавловск'),
  (20, 15, 'Aktau',        'Актау'),
  (21, 15, 'Zhanaozen',    'Жанаозен'),
  (22, 18, 'Turkistan',    'Туркестан'),
  (23, 18, 'Kentau',       'Кентау'),
  (24,  5, 'Kokshetau',    'Кокшетау'),
  (25,  5, 'Stepnogorsk',  'Степногорск'),
  (26, 11, 'Taldykorgan',  'Талдыкорган'),
  (27,  7, 'Konaev',       'Конаев'),
  (28,  7, 'Kaskelen',     'Каскелен'),
  (29, 19, 'Zhezkazgan',   'Жезказган'),
  (30, 19, 'Satbayev',     'Сатпаев');

-- Rows inserted with explicit ids do not move the SERIAL counter, so move it
SELECT setval('regions_id_seq', (SELECT MAX(id) FROM regions));
SELECT setval('cities_id_seq',  (SELECT MAX(id) FROM cities));

INSERT INTO industries (code, name_en, name_ru) VALUES
  ('food',         'Food & drink',     'Еда и напитки'),
  ('tech',         'Technology',       'Технологии'),
  ('health',       'Healthcare',       'Здоровье'),
  ('education',    'Education',        'Образование'),
  ('energy',       'Energy',           'Энергетика'),
  ('agriculture',  'Agriculture',      'Сельское хозяйство'),
  ('retail',       'Retail & fashion', 'Торговля и мода'),
  ('tourism',      'Tourism',          'Туризм'),
  ('logistics',    'Logistics',        'Логистика'),
  ('construction', 'Construction',     'Строительство');

INSERT INTO company_stages (code, name) VALUES
  ('early',     'Early stage'),
  ('growth',    'Growth'),
  ('expansion', 'Expansion');

INSERT INTO round_statuses (code, name) VALUES
  ('under_review', 'Waiting for admin review'),
  ('raising',      'Open for investment'),
  ('funded',       'Goal reached'),
  ('closed',       'Ended without reaching the goal'),
  ('rejected',     'Rejected by an admin');

INSERT INTO payment_statuses (code, name) VALUES
  ('pending', 'Waiting for the bank'),
  ('success', 'Money received'),
  ('failed',  'Declined or cancelled');

INSERT INTO payment_methods (code, name) VALUES
  ('kaspi',         'Kaspi.kz'),
  ('card',          'Bank card'),
  ('bank_transfer', 'Bank transfer');
