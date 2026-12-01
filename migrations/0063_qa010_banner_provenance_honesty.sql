-- QA-010 / PT-08 + VD-13 (P1) — the public promise must match the provenance the product can actually show.
--
-- What QA-010 observed in a real Chromium session on the logged-out landing page, and then read back from
-- `GET /api/public/banners` (`banner_smart_copy_v2.subtitle_fa`):
--
--   «۱۰ ولت برتر یا آدرس دلخواه را رصد کنید، ۷ روز بک‌تست واقعی بگیرید و با خزانه ۲۴/۷ یا Trust Wallet معامله کنید.»
--   'Track Top-10 or custom wallets, run a 7-day backtest, and execute via 24/7 Copy-Vault or Trust Wallet 1-Click.'
--
-- In the same runtime the wallet the reviewer added produced a report with `historical = false`,
-- `verifiedTradeCount = 0` and provenance `USER_CUSTOM_UNVERIFIED` — because there is no on-chain history
-- pipeline in this build (QA009-E2E is still an open gate, and dev disclosed that). So the banner promised
-- "real 7-day backtest" while the tested path is a simulation over demo data. The list/report contract
-- being correct does not make the product's own message honest; this migration is the message.
--
-- Scope: this changes COPY, not behaviour. The seeded record from 0028 is corrected for upgraded
-- databases, and because 0028 runs before this file, a fresh database is corrected too. Any other banner
-- row (an admin-created one, or a future seed) carrying the same promise is swept by the two REPLACE
-- statements, so the fix does not depend on one row id. The public banner payload is cached in
-- `runtime_snapshots` for 120s, so those keys are dropped here — otherwise an upgraded deployment would
-- keep serving the old promise for up to two minutes after the migration.

UPDATE promo_banners
   SET subtitle_fa = '۱۰ ولت برتر یا آدرس دلخواه را رصد کنید؛ شبیه‌سازی تخمینی ۷ روزه با دادهٔ نمایشی ببینید (نه تاریخچهٔ تأییدشدهٔ کیف) و با خزانه ۲۴/۷ یا Trust Wallet معامله کنید.',
       subtitle_en = 'Track Top-10 or custom wallets, review a 7-day estimated simulation on demo data (not verified on-chain wallet history), and trade via the 24/7 Copy-Vault or Trust Wallet 1-Click.',
       updated_at = datetime('now')
 WHERE id = 'banner_smart_copy_v2';

-- Any other row promising a REAL/verified wallet backtest loses the unverifiable claim and keeps the rest
-- of its sentence.
UPDATE promo_banners
   SET subtitle_fa = REPLACE(subtitle_fa, 'بک‌تست واقعی', 'شبیه‌سازی تخمینی با دادهٔ نمایشی'),
       subtitle_en = REPLACE(REPLACE(subtitle_en, 'real 7-day backtest', 'estimated 7-day simulation on demo data'), 'real backtest', 'estimated simulation on demo data'),
       title_fa = REPLACE(title_fa, 'بک‌تست واقعی', 'شبیه‌سازی تخمینی'),
       title_en = REPLACE(REPLACE(REPLACE(title_en, 'Real 7-Day Backtest', 'Estimated 7-Day Simulation'), 'real backtest', 'estimated simulation'), 'Real Backtest', 'Estimated Simulation'),
       updated_at = datetime('now')
 WHERE subtitle_fa LIKE '%بک‌تست واقعی%'
    OR subtitle_en LIKE '%real backtest%'
    OR subtitle_en LIKE '%real 7-day backtest%'
    OR title_fa LIKE '%بک‌تست واقعی%'
    OR title_en LIKE '%real backtest%';

-- Drop the cached public banner payloads so the corrected copy is served immediately (TTL is 120s).
DELETE FROM runtime_snapshots WHERE key LIKE 'public:banners:%';
