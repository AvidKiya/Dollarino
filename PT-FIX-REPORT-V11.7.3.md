# گزارش توسعه‌دهنده پس از اصلاح — بند ۹ گزارش «آزمون حرفه‌ای موتورهای معاملاتی Dollarino»

**نسخه انتشار:** `V11.7.3` (ثابت نسخه در `apps/worker/src/version.ts` → `DOLLARINO_VERSION` و `apps/web/src/lib/version.ts` → `APP_VERSION`)
**مهاجرت داده:** `migrations/0060_pt_pro_trader_data_honesty.sql` (ستون‌های PT-05 / PT-07 / PT-08 / PT-12) — جمعاً **۶۰/۶۰** اسکریپت D1 با `MIGRATIONS_EXIT=0` روی D1 محلی اعمال شد.
**درباره «نسخه/commit»:** این workspace مخزن git نیست (بدون `.git`)، بنابراین به‌جای SHA، هر تغییر با **مسیر فایل + نام تابع/ثابت + نسخه انتشار `V11.7.3`** ارجاع داده می‌شود. این دقیقاً همان چیزی است که در `scripts/version-guard.mjs` و تست `deploy-parity.test.ts` قفل شده است.

**شاهد خروجی (بدون secret) — سه فایل در ریشه مخزن:**

| فایل | محتوا |
|---|---|
| `TEST-V1173.txt` | خروجی کامل `npm test`: core `2 files / 30 tests`، web `2 files / 8 tests`، worker `49 files / 252 tests` — همه سبز، `TEST_EXIT=0` |
| `SMOKE-V1173-PT.txt` | اسموک زنده HTTP روی `wrangler dev --local` (wrangler `4.169.1`، داده واقعی Bitunix): **`23/23`** بررسی قراردادی پاس |
| `VERIFY-V1173.txt` | `npm run typecheck` (core+worker+web) exit 0، `npm run build` (version-guard + core + web) exit 0، ساخت ZIP اکستنشن‌ها و باندل `86` فایل Android در `v11.7.3` |

**جمع تست‌های اختصاصی PT:** `74` تست در ۱۰ فایل (`pt01` ۳، `pt02` ۴، `pt03` ۵، `pt04` ۴، `pt05` ۸، `pt06` ۸، `pt07` ۹، `pt08-pt09` ۸، `pt12-pt13` ۱۱، `core/pt10-pt11` ۱۰) به‌علاوه `smart-copy-v2` (۴) که روی قرارداد جدید بازنویسی شد.

---

## شناسه: PT-01 — کپی‌ترید سقف سرمایه کلی را رعایت نمی‌کند

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** مسیر اجرای کپی‌ترید در `dex/smart-copy.ts` مقدار معامله/مارجین را از خودِ rule (`orderSizeUsd`، `allocatedMarginUsd`) محاسبه و مستقیماً قفل می‌کرد و هرگز `bot_budget_usd` سراسری را نمی‌پرسید. هیچ سرویس مشترک «رزرو/آزادسازی» بین پنج موتور وجود نداشت، pending LIMIT رزرو نمی‌گرفت، و کلید idempotency نبود؛ بنابراین `used/available` در هر مسیر جدا محاسبه می‌شد و کنترل rule/free-wallet جای سقف سراسری را گرفته بود.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/services/capital-budget.ts` → `resolveUserCapitalSummary` (منبع واحد used/available/locked برای همه موتورها)، `computeOrderMarginUsd`، `claimExecutionIdempotency` / `completeExecutionIdempotency` / `releaseExecutionIdempotency` (کلید اجرا + آزادسازی دقیقاً یک‌باره).
- مصرف‌کنندگان یکسان‌شده: `apps/worker/src/dex/smart-copy.ts` (مسیر اجرای کپی و `test-signal`)، `apps/worker/src/engine/listing-sniper.ts` → `executeSniperBuyForCandidate`، `apps/worker/src/engine/executor.ts` (سیگنال/دستی/LIMIT)، `apps/worker/src/routes/trading.ts` (`/orders/preview`، `/orders/manual`، `/config`، `capitalSummary` داشبورد).

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت schema برای این بند. رفتاری: اجرای کپی/اسنایپر/دستی وقتی مجموع رزروها از سقف بگذرد **رد** می‌شود (نه «نمایش remaining=0» بعد از عبور)؛ `GET /api/trading/dashboard` → `capitalSummary` از یک منبع واحد می‌آید؛ سفارش pending LIMIT پیش از صف‌شدن رزرو می‌گیرد و در لغو/خطا/پرشدن دقیقاً یک بار آزاد می‌شود.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** سناریوی بند ۵ گزارش (cap=10، rule با `orderSizeUsd:20`، `POST /api/copy-trade/rules/{ruleId}/test-signal`) پیش از اصلاح **`200` + پوزیشن `OPEN` با `locked=20` در برابر سقف ۱۰** می‌داد (مشاهده مستقیم QA در حساب PAPER). همان سناریو به‌صورت `pt01-global-budget-cap.test.ts` → تست «PT-01 core reproduction» کدگذاری شد و روی کد پیش‌اصلاح **fail** بود.

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt01-global-budget-cap.test.ts` → **۳/۳ PASS** (`9132ms` در `TEST-V1173.txt`): (۱) cap=10 و order=20 هیچ پوزیشنی فراتر از سقف نمی‌سازد و هیچ lock باقی نمی‌ماند؛ (۲) all-five + هم‌زمانی: copy + sniper + AI/manual/LIMIT با cap=20 از سقف عبور نمی‌کنند و در cancel/close تمیز آزاد می‌شوند؛ (۳) رزرو pending LIMIT + idempotency + آزادسازی یک‌باره.

**تست رگرسیون + رقابت هم‌زمان:** رقابت هم‌زمان داخل همان تست ۲ (چند موتور روی یک cap) پوشش داده شد. رگرسیون: `section1-demo-accounting-and-engines.test.ts` (۵/۵)، `section6-copy-smart-vault.test.ts`، `v1191-overhaul.test.ts` تست ۳ (Copy PAPER_SIMULATOR با `paper_balance` و `wallet_ledger`)، `section5-dex-sniper-trust.test.ts` — همه سبز در `TEST-V1173.txt`.

**شاهد خروجی:** `TEST-V1173.txt` (سطر `✓ src/__tests__/pt01-global-budget-cap.test.ts (3 tests)`) و اسموک زنده `SMOKE-V1173-PT.txt` (گام dashboard/capital summary).

**ریسک یا محدودیت باقی‌مانده:** رزرو در D1 (تراکنش) + حافظه idempotency در Worker نگه داشته می‌شود؛ در استقرار چند-ایزولیشن، هم‌زمانیِ بین instanceها به اتمیک بودن تراکنش D1 تکیه دارد. مسیر LIVE با `ALLOW_LIVE_TRADING` و دروازه onboarding بسته است و در این انتشار با سرمایه واقعی آزموده نشده.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** پیشنهاد گزارش «سرویس مشترک و اتمیک» بود؛ علاوه بر آن، کنترل دوباره **پیش از fill** نیز اضافه شد (همان چیزی که در PT-12 به `revalidatePendingOrderAtFill` ختم شد) تا تغییر قیمت/موجودی بین queue و fill سقف را دور نزند. همچنین آزادسازی روی مسیرهای خطا (نه فقط cancel صریح) پوشش داده شد.

**نیازمند بازآزمایی QA:** بله — P1؛ پیشنهاد می‌شود همان رشته‌گام بند ۵ (cap=10/order=20 + all-five + restart) روی استقرار واقعی تکرار شود.

---

## شناسه: PT-02 — اسنایپر candidate ارسالی مشتری را معتبر فرض می‌کند

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** `POST /api/trading/sniper/buy-candidate` فیلدهای امنیتی/بازاری را از payload مشتری می‌گرفت (`safetyScore`، `liquidityUsd`، `ageHours`، `priceUsd`، `riskFlags`) و فقط «غیرخالی بودن» و «مثبت بودن قیمت» را بررسی می‌کرد؛ یعنی اعتبارسنجی فرم بود، نه بازبینی منبع. هیچ provenance/انقضا برای candidate وجود نداشت.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/engine/listing-sniper.ts` → `verifyAndResolveSniperCandidateForExecution` (بازخوانی سمت سرور: chain/address/pair، quote تازه، نقدینگی، عمر، مالیات و داده امنیتی از منبع معتبر)، `registerDiscoveredSniperCandidates` و `registerSignedSniperCandidates` (candidate با provenance/امضا و تاریخ انقضا)، `executeSniperBuyForCandidate` (اجرا فقط روی candidate بازبینی‌شده).
- `apps/worker/src/routes/trading.ts` → هندلر `/sniper/buy-candidate` (کلاینت فقط شناسه می‌دهد؛ داده ناشناخته در مسیر خودکار fail-closed؛ override دستی صریح/محدود/ثبت‌شده در audit).

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت. رفتاری: payload دست‌کاری‌شده (قیمت/امتیاز/نقدینگی ساختگی) پیش از ساخت معامله رد می‌شود؛ در حالت رد هیچ معامله، کسر موجودی یا رزروی باقی نمی‌ماند؛ قرارداد در PAPER و LIVE یکسان است؛ stale quote، آدرس غلط و chain اشتباه مسیرهای رد مستقل دارند.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** payload گزارش (`symbol:"QA_UNSAFE"`، `safetyScore:0`، `liquidityUsd:0`، `ageHours:1000`، `riskFlags:["QA invalid candidate"]`) پیش از اصلاح **`200` + `tradeId`** می‌داد و معامله PAPER ساخته و بسته می‌شد. همان payload به‌صورت اولین تست `pt02-sniper-candidate-validation.test.ts` کدگذاری شد و روی کد پیش‌اصلاح fail بود.

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt02-sniper-candidate-validation.test.ts` → **۴/۴ PASS** (`5765ms`): دست‌کاری price/score در کلاینت رد می‌شود؛ stale quote / آدرس غلط / chain اشتباه / unknown safety هرکدام سناریوی مستقل؛ عدم باقی‌ماندن معامله یا رزرو در حالت رد؛ سقف پوزیشن همچنان درست کار می‌کند.

**تست رگرسیون + رقابت هم‌زمان:** `section5-dex-sniper-trust.test.ts` (۳/۳ — شامل LIVE gate روی `/trustwallet/dex-trades` و sniper و سقف `PENDING_SIGN`)، `v116-overhaul.test.ts`، `v1191-overhaul.test.ts` تست ۲ (نرمال‌سازی زنجیره‌ها و پیش‌فرض `70/$15k/5`). رقابت هم‌زمان: دو خرید پشت‌سرهم روی یک candidate (idempotency) و سقف maxOpenPositions در همان فایل pt02.

**شاهد خروجی:** `TEST-V1173.txt`؛ اسموک زنده `SMOKE-V1173-PT.txt` گام‌های PT-13 (تنظیمات اسنایپر) که مسیر پیکربندی همان موتور را روی Worker واقعی می‌سنجد.

**ریسک یا محدودیت باقی‌مانده:** کیفیت بازبینی به دسترسی به منبع quote/امنیتی وابسته است؛ اگر منبع در دسترس نباشد مسیر خودکار fail-closed رد می‌کند (که رفتار مطلوب است ولی یعنی «داده نبود = معامله نشد»). امضای تراکنش LIVE و بهره‌برداری واقعی همچنان آزموده نشده.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** علاوه بر پیشنهاد گزارش، override دستی به‌صورت **candidate امضاشده/ثبت‌شده** (`registerSignedSniperCandidates`) پیاده شد تا bypass ضمنی وجود نداشته باشد و هر override در `audit_logs` دیده شود.

**نیازمند بازآزمایی QA:** بله — P1.

---

## شناسه: PT-03 — MyAI قید جهت فارسی را از دست می‌دهد

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** عبارت‌های جهت در فارسی («فقط معاملات لانگ»، «فقط خرید») در مسیر آموزش MyAI استخراج نمی‌شدند و `directionMode` روی `BOTH` می‌ماند؛ از طرف دیگر هیچ گارد اجرایی نبود که جهت ذخیره‌شده را هنگام تولید/اجرای سیگنال تحمیل کند، و مسیر تلگرام پارسینگ جداگانه‌ای داشت.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/engine/my-ai-rules.ts` → قرارداد واحد rule (نوع `MyAiRules.directionMode: 'BOTH' | 'LONG_ONLY' | 'SHORT_ONLY'`)، نرمال‌سازی فارسی/عربی (ی/ک عربی، ZWNJ، مترادف‌ها)، نفی و تشخیص دستور متناقض.
- `apps/worker/src/routes/my-ai.ts` → ذخیره‌سازی جهت، و **مسدودسازی فعال‌سازی در ابهام** (`needsClarification`) با سؤال روشن‌کننده.
- `apps/worker/src/engine/executor.ts:462` → «PT-03 & PT-04 Hard Guard»: تحمیل `directionMode` ذخیره‌شده در سطح اجرا.
- `apps/worker/src/telegram/handler.ts` → استفاده از همان ماژول rule (بدون پارسینگ موازی).

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت. رفتاری: `GET /api/my-ai` جهت درست را برمی‌گرداند؛ فعال‌سازی در حالت مبهم ۴۰۰ می‌دهد و فعال نمی‌شود؛ هیچ SHORT وقتی خواسته تأییدشده `LONG_ONLY` است صادر نمی‌شود (API، اجرا، تلگرام).

**تست بازتولید قبل از تغییر و نتیجه واقعی:** ورودی گزارش «فقط معاملات لانگ روی BTC تایم فریم 1h حد ضرر 2 درصد حد سود 4 درصد اهرم 3» پیش از اصلاح در `GET /api/my-ai` مقدار `directionMode: BOTH` می‌داد (تایم‌فریم/نماد/درصدها درست استخراج شده بودند). همین رشته به‌عنوان تست «PT-03 core reproduction» نوشته شد و پیش از اصلاح fail بود.

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt03-myai-direction-and-guard.test.ts` → **۵/۵ PASS** (`7052ms`): پارس درست همان عبارت به `LONG_ONLY`؛ پوشش «فقط خرید»، short-only انگلیسی، نفی، ابهام و دستور متناقض؛ تحمیل سخت در compiler/evaluator/execution؛ مسدودسازی فعال‌سازی مبهم در API، اجرا و تلگرام؛ همگام‌سازی جهت پس از پاسخ روشن‌کننده.

**تست رگرسیون + رقابت هم‌زمان:** `section4-ai-myai-backtest.test.ts` (۴/۴ — گارد MyAI آموزش‌ندیده، آموزش چتی فارسی، بک‌تست، فعال‌سازی چندموتوره و reset)، `pt04` (۴/۴)، `pt05` (۸/۸) و `telegram-bot.test.ts`.

**شاهد خروجی:** `TEST-V1173.txt`.

**ریسک یا محدودیت باقی‌مانده:** پارسر زبانی است؛ عبارت‌های بسیار محاوره‌ای/نو ممکن است هنوز مبهم بمانند — در آن حالت سیستم **فعال نمی‌شود** و سؤال می‌پرسد (fail-closed)، یعنی ریسک به سمت «ترید نکردن» متمایل است نه «ترید اشتباه».

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** به‌جای افزودن پارسر جدید در هر مسیر، یک ماژول واحد (`engine/my-ai-rules.ts`) ساخته شد که API، تلگرام و موتور اجرا همه از آن می‌خوانند؛ این همان «یک قرارداد، یک پاسخ» است که PT-05 هم روی آن سوار شد.

**نیازمند بازآزمایی QA:** بله — P1 (به‌ویژه مجموعه عبارات فارسی/انگلیسی و مسیر تلگرام).

---

## شناسه: PT-04 — قرارداد درصد ریسک MyAI به ATR تبدیل می‌شود

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** compiler همیشه خروجی را به ضریب ATR بیان می‌کرد (`slAtrMult: 1.8`) حتی وقتی کاربر «حد ضرر ۲ درصد» گفته بود؛ در نتیجه SL واقعی تابع ATR همان لحظه می‌شد (در fixture گزارش: ۳٫۶٪ به‌جای ۲٪) و UI وعده درصد ثابت می‌داد.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/engine/my-ai-rules.ts` → نوع `MyAiRiskMode = 'PERCENT' | 'ATR'` و تفکیک صریح دو قرارداد (پیش‌فرض `PERCENT`)؛ توابع محاسبه SL/TP بر اساس `riskMode`.
- `apps/worker/src/engine/executor.ts:462` → گارد سخت: re-anchoring SL درصدی و split کردن TP طبق قرارداد درصد، نه ATR.
- `apps/worker/src/routes/my-ai.ts` → بازگرداندن `riskMode` در `GET /api/my-ai` و اعمال آن در بک‌تست MyAI.
- `apps/web/src/pages/MyAiPage.tsx` / `apps/web/src/components/InlineMyAiHub.tsx` → نمایش حالت ریسک (درصد یا ATR) تا UI هرگز وعده درصد ثابت در حالت ATR ندهد.

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت. رفتاری: در `riskMode: 'PERCENT'` فاصله SL دقیقاً همان درصد اعلامی کاربر است (در تلورانس tick)؛ در `'ATR'` صریحاً ضریب ATR گزارش می‌شود؛ نتیجه بک‌تست MyAI با همان قراردادی که ذخیره شده محاسبه می‌شود.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** fixture گزارش (چهار سیگنال LONG قیمت ۱۰۰ با «SL ۲٪ / TP ۴٪») پیش از اصلاح `slAtrMult:1.8` می‌ساخت و SL=96.4 / TP1=103.6 یعنی **۳٫۶٪** فاصله می‌داد؛ این fixture به‌عنوان تست «MYAI-PERCENT-CONTRACT» (بند ۶ گزارش: رد) کدگذاری شد و پیش از اصلاح fail بود.

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt04-myai-percent-vs-atr.test.ts` → **۴/۴ PASS** (`5809ms`): روی چند ATR مختلف، حالت درصد همواره SL دقیق ۲٪ می‌دهد؛ LONG/SHORT، اهرم، گپ و rounding آزموده شده؛ در حالت ATR قرارداد ATR حفظ و گزارش می‌شود.

**تست رگرسیون + رقابت هم‌زمان:** `pt03` (۵/۵)، `section4-ai-myai-backtest.test.ts` (۴/۴)، `pt05` (۸/۸). دفترچه fixture بند ۶: `MYAI-PERCENT-CONTRACT` از «رد» به «قبول» رفت.

**شاهد خروجی:** `TEST-V1173.txt`.

**ریسک یا محدودیت باقی‌مانده:** rounding به tick size صرافی می‌تواند انحراف زیر-تیک ایجاد کند (در تست با تلورانس tick سنجیده می‌شود).

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** به‌جای patch کردن compiler، «حالت ریسک» به بخشی از قرارداد ذخیره‌شده تبدیل شد تا API/اجرا/UI/تلگرام همه یک معنی از «۲ درصد» داشته باشند؛ این همان ستونی است که PT-05 (readiness) و PT-03 (direction) هم از آن استفاده می‌کنند.

**نیازمند بازآزمایی QA:** بله — P1 (fixture عددی + UI).

---

## شناسه: PT-05 — مسیرهای فعال‌سازی MyAI هم‌نظر نیستند

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** هر سطح «آماده بودن» را جدا قضاوت می‌کرد: API با پرچم خام `is_trained`، انتخابگر موتور با نبودِ ردیف، و executor با چیز دیگری. نتیجه: فعال‌سازی MyAI آموزش‌ندیده از مسیر عمومی ممکن بود، یا برعکس، MyAI آماده از جای دیگر رد می‌شد و وضعیت/پیام کاربر قابل اعتماد نبود. تفکیک «انتخاب‌شده ولی آماده نیست» هم وجود نداشت.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/engine/my-ai-readiness.ts` (جدید) → invariant واحد readiness + payload مشترک + ترمیم وضعیت ذخیره‌شده ناسازگار.
- `apps/worker/src/engine/my-ai-rules.ts` (جدید) → قرارداد rule مشترک با لایه موتور.
- `apps/worker/src/engine/exclusive-engine.ts` → `setActiveTradingEngines` با `blockedEngines` و ستون intent؛ پرچم ذخیره‌شده تابعی خالص از readiness است، نه از درخواست.
- `apps/worker/src/engine/bot-do.ts` → گارد readiness در executor (بدون agent آماده، هیچ سیگنالی تولید نمی‌شود).
- `apps/worker/src/routes/my-ai.ts` → `GET /api/my-ai` (فیلد `readiness`)، activate، reset (پاک‌کردن intent ذخیره‌شده).
- `apps/worker/src/routes/trading.ts` → `POST /api/trading/engines/toggle` و `/bot/start` + `buildMyAiReadinessPayload` (همه اندپوینت‌های موتور یک پاسخ readiness دارند).
- `apps/worker/src/telegram/handler.ts` → همان invariant.
- `apps/web/src/pages/MyAiPage.tsx` و `apps/web/src/components/InlineMyAiHub.tsx` → مصرف `readiness` و نمایش `blockedReasonFa` + حالت «انتخاب‌شده ولی آماده نیست».
- **مهاجرت داده:** `migrations/0060_pt_pro_trader_data_honesty.sql` → `ALTER TABLE bot_configs ADD COLUMN my_ai_requested INTEGER NOT NULL DEFAULT 0`.

**تغییر رفتاری API/UI و مهاجرت داده:**
`isTrained ⇔ ردیف موجود && (last_trained_at || training_notes) && !needsClarification`. هر مسیر فعال‌سازی که این شرط را نبیند **۴۰۰** با `code: MY_AI_UNTRAINED` یا `MY_AI_NEEDS_CLARIFICATION`، به‌همراه `blockedEngines` و `myAiReadiness` برمی‌گرداند. intent کاربر حفظ می‌شود (`my_ai_requested=1`) اما از `active_engines_json` بیرون می‌ماند و `strategy_key` به `my_custom_ai` تغییر نمی‌کند. داشبورد نیز `myAiReadyForTrading` / `myAiBlockedCode` را بازتاب می‌دهد.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** پیش از اصلاح، `POST /api/trading/engines/toggle` برای MY_AI آموزش‌ندیده **`200`** می‌داد و موتور در فهرست فعال قرار می‌گرفت (تست قدیمی `section1-demo-accounting-and-engines.test.ts` همین رفتار را انتظار داشت)، در حالی که `POST /api/my-ai/activate` همان حالت را رد می‌کرد — یعنی دو در، دو پاسخ.

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt05-myai-unified-readiness.test.ts` → **۸/۸ PASS** (`6291ms`). به‌علاوه در اسموک زنده (`SMOKE-V1173-PT.txt`): `GET /api/my-ai` → `readyForTrading=false, blockedCode=MY_AI_UNTRAINED`؛ `POST /engines/toggle {MY_AI,true}` → **۴۰۰** با `selectedButNotReady=true`؛ داشبورد → `activeEngines=[]` و `myAiBlockedCode=MY_AI_UNTRAINED`.

**تست رگرسیون + رقابت هم‌زمان:** سه تست قدیمی که قرارداد پیش‌اصلاح را کدگذاری کرده بودند **مهاجرت** داده شدند (نه برگشت): `section1-demo-accounting-and-engines.test.ts` تست ۲ (انتظار ۴۰۰ + `my_ai_requested=1` + عدم حضور در `active_engines_json`)، `v11-upgrade.test.ts` (برای انتخاب ۵ موتوره، اول agent آموزش داده می‌شود)، `v1191-overhaul.test.ts`. رقابت: toggle هم‌زمان MY_AI با موتور دیگر نباید intent را گم کند — در pt05 پوشش دارد.

**شاهد خروجی:** `TEST-V1173.txt` + `SMOKE-V1173-PT.txt` (۴ گام PT-05).

**ریسک یا محدودیت باقی‌مانده:** readiness از داده ذخیره‌شده مشتق می‌شود؛ اگر ردیف agent دستی/خارج از API دستکاری شود، تابع ترمیم (`my-ai-readiness.ts`) در اولین خواندن وضعیت را با invariant هم‌تراز می‌کند.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** پیشنهاد گزارش «یک invariant مشترک یا تفکیک صریح انتخاب‌شده-ولی-آماده-نیست» بود؛ **هر دو** پیاده شد: ماژول مشترک readiness + ستون `my_ai_requested` برای intent، به‌علاوه نمایش این حالت در UI (بنر readiness) تا کاربر بداند درخواستش ثبت شده ولی موتور قابل معامله نیست.

**نیازمند بازآزمایی QA:** بله — P2.

---

## شناسه: PT-06 — کندل‌های تازه نامعتبرند

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** داده خام provider مستقیماً به مصرف‌کننده‌ها (چارت، میکسر، KBOS، خلاصه AI، بک‌تست، اعتبارسنجی استراتژی) می‌رفت؛ sanitize در لایه‌های پراکنده و بدون گزارش انجام می‌شد، بنابراین نقض `low ≤ open/close ≤ high`، حجم منفی، timestamp تکراری/بی‌ترتیب و کندلِ هنوز باز **نامرئی** اصلاح یا عبور داده می‌شد. همچنین هیچ رکوردی از «کدام provider پاسخ داد» وجود نداشت.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/exchanges/markets.ts` → `sanitizeCandlesOHLCWithReport` (تنها پیاده‌سازی invariant + گزارش repaired/dropped/duplicate)، `findMarketSpec`، و `fetchBitunixKlinesFallback` که حالا ردیف‌ها را **همان‌طور که دریافت شده** برمی‌گرداند (sanitize پنهان حذف شد).
- `apps/worker/src/exchanges/base.ts` → قرارداد `ValidatedKlines` (کندل‌ها + `dataQuality`).
- `apps/worker/src/exchanges/paper.ts` → `getValidatedKlines`: مرز یکتای اعتبارسنجی برای **هر** provider + ثبت out-param اینکه کدام provider واقعاً پاسخ داد.
- آداپتورها: `exchanges/bitunix.ts`، `hyperliquid.ts`، `kcex.ts`، `toobit.ts` (همه `ValidatedKlines` برمی‌گردانند).
- `apps/worker/src/routes/trading.ts` → `GET /market/klines` و `GET /market/overview` با `dataQuality` / `htfDataQuality` و allow-list تایم‌فریم (خارج از فهرست → **۴۰۰**).
- `apps/worker/src/engine/strategy-validation.ts` → اعتبارسنجی روی مجموعه کندل خالی/ناموجود انجام نمی‌شود (وابستگی PT-06).
- `apps/web/src/pages/TerminalPage.tsx` (نوار provenance چارت) و `apps/web/src/pages/RadarLabPage.tsx` (منبع داده + repaired/dropped/duplicate پیش از نمایش نتیجه بک‌تست).

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت. `GET /api/trading/market/klines` اکنون `{ symbol, timeframe, ticker, candles, orderBook, dataQuality }` می‌دهد؛ `dataQuality = { source, receivedCount, validCount, repairedCount, droppedCount, duplicateCount, lastCandleOpen }`. معانی: `repairedCount` = کندل‌هایی که تغییر کردند، `droppedCount` = ردیف‌های حذف‌شده، `duplicateCount` = موارد جمع‌شده در مرز؛ حجم منفی → صفر؛ وقتی همه providerها down هستند `source:'NONE'` و **صفر کندل** (نه داده ساختگی). تایم‌فریم خارج از allow-list → ۴۰۰.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** مشاهده QA: **۱۰ کندل از ۱۲۰** شرط OHLC را نقض می‌کردند و پاسخ API همان داده را بدون هیچ برچسبی برمی‌گرداند. این به property-test در `pt06-klines-data-quality.test.ts` تبدیل شد و پیش از اصلاح (گزارش‌دهی/مرز یکتا) fail بود.

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt06-klines-data-quality.test.ts` → **۸/۸ PASS** (`4018ms`)؛ دو نقص واقعی محصول حین نوشتن تست پیدا و اصلاح شد. اسموک زنده: `GET /market/klines?symbol=BTCUSDT&timeframe=1h&limit=60` → `200` با `source=BITUNIX valid=60 repaired=0 dropped=0 dup=0` و `timeframe=7m` → **۴۰۰** با فهرست مقادیر مجاز (`SMOKE-V1173-PT.txt`).

**تست رگرسیون + رقابت هم‌زمان:** `section3-terminal-markets.test.ts`، `pine-v6-supercharts.test.ts`، `pt07` (که روی ۵۰۰ کندل واقعی اعتبارسنجی می‌کند)، `v1193-live-auth-chart-fixes.test.ts` — همه سبز. مسیر fallback (provider دوم) و «همه down» هر دو سناریوی مستقل دارند.

**شاهد خروجی:** `TEST-V1173.txt` + `SMOKE-V1173-PT.txt` (۲ گام PT-06 با داده شبکه واقعی Bitunix).

**ریسک یا محدودیت باقی‌مانده:** repair محافظه‌کارانه است (کندل را به محداده OHLC می‌برد) و تعدادش گزارش می‌شود، اما علت تک‌تک اصلاح‌ها در سطح کندل نگهداری نمی‌شود (فقط شمارنده). کندل آخر در تایم‌فریم جاری `lastCandleOpen=true` دارد و UI آن را «در حال تشکیل» نشان می‌دهد.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** گزارش خواسته بود «علت حذف و fallback در UI/گزارش مشخص باشد»؛ علاوه بر آن، `dataQuality` روی **هر دو** اندپوینت کندل (klines و overview، برای تایم‌فریم ورودی و بالاتر) قرار گرفت و در دو سطح UI (ترمینال و رادار/بک‌تست) نمایش داده می‌شود تا نتیجه بک‌تست هرگز تمیزتر از داده ورودی‌اش به نظر نرسد.

**نیازمند بازآزمایی QA:** بله — P1 (property test روی چند نماد/تایم‌فریم/provider).

---

## شناسه: PT-07 — کد دارای متغیر ناشناخته «معتبر» و قابل فعال‌سازی است

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** ارزیاب استراتژی سفارشی فقط «crash نکردن» را ملاک می‌گرفت؛ شناسه تعریف‌نشده به warning تبدیل می‌شد و `valid=true` باقی می‌ماند. هیچ چرخه‌حیات اعتبارسنجی وجود نداشت: ذخیره = فعال‌سازی، و ویرایش کد، اعتبار قبلی را باطل نمی‌کرد؛ بنابراین کد دارای `unknown_variable` هم VALID و هم قابل arm شدن بود.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `packages/core/src/custom-strategy-engine.ts` → تشخیص‌های خط‌آدرس‌پذیر (`diagnostics`) برای شناسه تعریف‌نشده/سینتکس/امکانات پشتیبانی‌نشده؛ `valid=false` هرگاه شناسه‌ای تعریف‌نشده باشد؛ `evaluateCustomStrategy` همیشه `diagnostics` برمی‌گرداند.
- `apps/worker/src/engine/strategy-validation.ts` (جدید) → `STRATEGY_VALIDATOR_VERSION='1.0.0-pt07'`، `hashStrategyCode` (sha256)، `validateAndPersistStrategy`، `resolveStrategyValidationGate`، `invalidateStrategyOnCodeChange`، `parseStrategyValidationReport`.
- `apps/worker/src/routes/trading.ts` → `POST /strategies` (ذخیره = `DRAFT`، بدون arm خودکار)، `POST /strategies/:id/validate`، `POST /strategies/:id/activate` (گیت)، `GET /strategies` (فهرست با `validation_status`، `tradeable`، `validation_stale` و `validation_report` **فقط** وقتی hash مطابقت کند).
- `apps/worker/src/engine/bot-do.ts` و `engine/exclusive-engine.ts` → گیت سطح executor: موتور STRATEGY فقط وقتی arm می‌شود که استراتژی ارجاع‌شده VALIDATED/ACTIVE و hash منطبق باشد.
- `apps/web/src/components/StrategyIdePanel.tsx` → دکمه Validate، بج وضعیت (INVALID / NEEDS RE-VALIDATION / VALIDATED / DRAFT)، نمایش اولین diagnostic با شماره خط، و گرفتن خطای activate به‌صورت خوانا.
- **مهاجرت داده:** `migrations/0060` → `user_strategies.validation_status` (پیش‌فرض `DRAFT`)، `validated_code_hash`، `validation_report_json`، `validated_at`، `validation_engine_version` + ایندکس `idx_user_strategies_validation`.

**تغییر رفتاری API/UI و مهاجرت داده:** وضعیت‌ها `DRAFT | VALIDATED | INVALID | ACTIVE`. شرط VALIDATED: ارزیاب valid + **صفر خطا** روی ≥۴۰ کندل واقعی و بسته؛ در نبود داده کافی → **۵۰۳ `STRATEGY_VALIDATION_UNAVAILABLE`** (نه VALIDATED خوش‌بینانه). ویرایش کد → `DRAFT` + disarm + هشدار `WARN` در audit، با **نگه‌داشتن** `validated_code_hash` و **پاک‌کردن** `validation_report_json`. گیت فعال‌سازی وقتی hash منطبق نباشد `STRATEGY_CODE_CHANGED` با `report:null` می‌دهد؛ فهرست هم گزارش کهنه را نشان نمی‌دهد (`tradeable:false`).

**تست بازتولید قبل از تغییر و نتیجه واقعی:** اسکریپ Pine گزارش با `unknown_variable` پیش از اصلاح `valid=true` می‌گرفت و با `POST /strategies/:id/activate` روی موتور arm می‌شد (QA: «تأیید و فعال‌سازی کد با متغیر ناشناخته»). نسخه fixture این رفتار در `BROKEN_PINE` (همان فایل تست) کدگذاری شد.

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt07-strategy-validation-lifecycle.test.ts` → **۹/۹ PASS** (`7174ms`). اسموک زنده روی Worker واقعی: ایجاد → `DRAFT`؛ validate روی **۵۰۰ کندل واقعی** → `VALIDATED` با `errors=0`؛ activate → `200`؛ ویرایش کد → `DRAFT`؛ activate مجدد → **۴۰۹ `STRATEGY_CODE_CHANGED`**؛ فهرست → `validation_report=null` و `tradeable=false` (`SMOKE-V1173-PT.txt`).

**تست رگرسیون + رقابت هم‌زمان:** `core.test.ts` (۲۰/۲۰ — همه ۱۳ `SAMPLE_CUSTOM_STRATEGIES` همچنان بدون خطا کامپایل می‌شوند، یعنی گیت over-block نمی‌کند)، `section4-ai-myai-backtest.test.ts` (بک‌تست Pine)، `pine-v6-supercharts.test.ts`. سناریوی «ویرایش حین فعال بودن» (arm → edit → disarm) در pt07 پوشش دارد.

**شاهد خروجی:** `TEST-V1173.txt` + `SMOKE-V1173-PT.txt` (۶ گام PT-07 با `validator=1.0.0-pt07`).

**ریسک یا محدودیت باقی‌مانده:** اعتبارسنجی «صحت اجرای آینده» را تضمین نمی‌کند، فقط «کد بدون خطا روی داده واقعی ارزیابی شد و از آن زمان تغییر نکرده»؛ این محدودیت صریحاً در پاسخ API (`status`/`report.candleCount`) و UI دیده می‌شود. اگر provider داده دان باشد، پاسخ صادقانه ۵۰۳ است.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** گزارش خواسته بود «تغییر کد اعتبار قبلی را باطل کند». پیاده‌سازی من hash را **نگه می‌دارد** و فقط report را پاک می‌کند، چون بدون hash نمی‌توان بین «هرگز اعتبارسنجی نشده» و «پس از اعتبارسنجی ویرایش شده» تفاوت گذاشت (کد خطای دوم `STRATEGY_CODE_CHANGED` است). همچنین گیت در سه لایه قرار گرفت (route، arm شدن موتور، executor) تا هیچ مسیر دیگری (تلگرام/DO) نتواند استراتژی INVALID را اجرا کند.

**نیازمند بازآزمایی QA:** بله — P2 (به‌همراه پنج نمونه فعلی و نمونه‌های syntax/NaN/unsupported).

---

## شناسه: PT-08 — بک‌تست و رتبه کپی بر تاریخچه قابل راستی‌آزمایی متکی نیست

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** شبیه‌ساز کپی، تاریخچه خالی/ساختگی را با چهار معامله synthetic پر می‌کرد و خروجی را به‌شکل «عملکرد تاریخی» (ROI/win-rate) برمی‌گرداند؛ هیچ تفکیکی بین داده قابل راستی‌آزمایی آن‌چین، داده مدل‌شده و داده نمایشی وجود نداشت و هزینه‌ها (اسلیپیج/کارمزد سواپ/گس) در نتیجه لحظه نمی‌شدند.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/dex/smart-copy.ts` → `COPY_BACKTEST_SIMULATOR_VERSION='2.0.0-pt08-pt09'`، `simulateWalletCopyBacktest`، `resolveWalletStatsProvenance`، انواع `CopyBacktestReport` / `CopyBacktestSample`.
- `apps/worker/src/routes/copy-trade.ts` → `POST /api/copy-trade/smart-wallets/:id/backtest` (بازگرداندن کامل report با provenance).
- `apps/web/src/components/SmartCopyProHub.tsx` → نمایش **اول** برچسب داده (status / dataProvenance / historySource / simulatorVersion / walletStatsProvenance / تعداد verified-unverified)، بعد هزینه‌ها و فرض‌ها، و در هر نمونه «خالص/ناخالص» + نشانگر verified.
- **مهاجرت داده:** `migrations/0060` → `smart_wallet_traders.stats_provenance` (پیش‌فرض `UNVERIFIED`)، `verified_tx_count` + ایندکس `idx_smart_wallet_provenance`.

**تغییر رفتاری API/UI و مهاجرت داده:**
- تاریخچه خالی (`[]` / `''` / `null`) → `status:'INSUFFICIENT_HISTORY'`، `historySource:'NONE'`، `dataProvenance:'INSUFFICIENT_HISTORY'`، همه متریک‌ها صفر، بدون sample، با warnings غیرخالی — **هیچ سودی ساخته نمی‌شود**.
- verified فقط وقتی tx hash ≥ ۸ کاراکتر باشد → `OK_VERIFIED` + `isHistoricalPerformance:true` + `historySource:'ONCHAIN_VERIFIED'`؛ در غیر این صورت `OK_UNVERIFIED` و `isHistoricalPerformance:false`.
- `walletStatsProvenance` دقیقاً از ردیف کیف‌پول می‌آید (`USER_CUSTOM_UNVERIFIED` / `ONCHAIN_UNVERIFIED` → `walletStatsVerifiable:false`).
- هزینه‌ها: slippage 1.0% + swapFee 0.3% = `roundTripCostPct` 2.6%، `gasFeeUsd` هر معامله، `totalCostUsd` = مجموع `costUsd` نمونه‌ها؛ `pnlPct = grossPct − costPct`.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** fixture `COPY-NO-HISTORY` در بند ۶ گزارش: کیف‌پول بدون تاریخچه → **چهار معامله مصنوعی و سود `+32.25`** بدون هیچ برچسبی (وضعیت: رد). همین fixture در `smart-copy-v2.test.ts` بازنویسی شد و پیش از اصلاح fail بود.

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt08-pt09-copy-simulation.test.ts` → **۸/۸ PASS** و `apps/worker/src/__tests__/smart-copy-v2.test.ts` → **۴/۴ PASS** (`844ms`) شامل `OK_UNVERIFIED` / `UNVERIFIED_MODEL` / `isHistoricalPerformance:false` / `simulatorVersion` / هزینه رفت‌وبرگشت 2.6 / نمونه BONK `57 → 54.4` با `TP2_HIT` / `unverifiedTradeCount=3`. اسموک زنده: افزودن کیف‌پول سفارشی (unverified) → backtest → `status=OK_UNVERIFIED provenance=DEMO_SYNTHETIC historical=false simulator=2.0.0-pt08-pt09 warnings=2` (`SMOKE-V1173-PT.txt`).

**تست رگرسیون + رقابت هم‌زمان:** `section6-copy-smart-vault.test.ts`، `v1191-overhaul.test.ts` تست ۳ (Copy PAPER_SIMULATOR)، `v105-upgrade.test.ts` (کشف/ارتقای تریدرهای سایت و انتشار عمومی) — همه سبز. توجه: اعداد تست قدیمی `smart-copy-v2` عمداً با قرارداد جدید عوض شدند (برگشت قرارداد انجام نشد).

**شاهد خروجی:** `TEST-V1173.txt` + `SMOKE-V1173-PT.txt` (۲ گام PT-08/09).

**ریسک یا محدودیت باقی‌مانده:** seedهای نمایشی همچنان برای تجربه کاربری وجود دارند، اما با `stats_provenance` برچسب‌خورده‌اند و `isHistoricalPerformance:false` می‌گیرند؛ یعنی در هیچ API/UI به‌عنوان عملکرد تاریخی فروخته نمی‌شوند. راستی‌آزمایی آن‌چین کامل (replay واقعی fillها) هنوز پیاده نشده و `verified` فقط به وجود سند tx گره خورده است.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** علاوه بر `INSUFFICIENT_HISTORY`، یک قرارداد نسخه (`simulatorVersion`) اضافه شد تا هر عدد گزارش‌شده قابل بازتولید/ممیزی باشد، و ستون `stats_provenance` در دیتابیس تا provenance در سطح ردیف (نه فقط در پاسخ لحظه‌ای) ذخیره شود.

**نیازمند بازآزمایی QA:** بله — P1.

---

## شناسه: PT-09 — ترتیب برخورد قیمت در بک‌تست کپی معلوم نیست ولی نتیجه قطعی می‌سازد

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** شبیه‌ساز از extrema یک معامله (بیشینه/کمینه) بدون دانستن ترتیب زمانی، خروجی قطعی و خوش‌بینانه می‌ساخت؛ مثلاً `BREAK_EVEN` با `+1.5%` در حالی که مسیر مجاز «اول افت تا −25%» باید پیش از فعال‌شدن سربه‌سر، در stop خارج می‌شد (حدود −5$ در اندازه 25$). هیچ فرضی هم ثبت نمی‌شد.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/dex/smart-copy.ts` → نوع `CopyOrderAssumption = NONE | ADVERSE_FIRST_CONSERVATIVE | FAVORABLE_FIRST_FROM_SOURCE | ADVERSE_FIRST_FROM_SOURCE | PATH_REPLAY_FROM_SOURCE`، فیلدهای ورودی `pathSequence` و `extremaOrder`، اولویت‌بندی ابهام، و فیلدهای خروجی `orderAssumption` / `orderAmbiguous` / `ambiguousOrderCount` / `assumptions` / `costPct` / `costUsd` / `grossPct` در هر نمونه.
- `apps/web/src/components/SmartCopyProHub.tsx` → نمایش صریح فرض ترتیب و شمار نمونه‌های مبهم + tooltip هر نمونه (`assumption=…`, `gross=…`, `cost=…`).

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت جدا (همان `0060`). اولویت حل ابهام: `pathSequence` (بازپخش مسیر منبع) → `extremaOrder` (ترتیب اثبات‌شده) → تک‌سطحی بودن (`NONE`) → در غیر این صورت **بدبینانه‌ترین حالت** `ADVERSE_FIRST_CONSERVATIVE` با `orderAmbiguous:true` و شمارش در `ambiguousOrderCount`. SL پیش از break-even هرگز به سود BE تبدیل نمی‌شود.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** fixture `COPY-EXTREMA-ORDER-AMBIGUITY` در بند ۶ گزارش (وضعیت: رد) — خروجی `BREAK_EVEN` با `+1.5%`/`+0.38$` برای اندازه 25$ در حالی که مسیر مخالف باید `−5$` می‌داد.

**تست پس از تغییر و نتیجه واقعی:** `pt08-pt09-copy-simulation.test.ts` → **۸/۸ PASS**؛ از جمله: دو مسیر با extrema یکسان و ترتیب معکوس نتایج متفاوت و درست می‌دهند؛ نمونه WIF `−22.6%` با `STOP_LOSS` و `orderAmbiguous:true` و `orderAssumption=ADVERSE_FIRST_CONSERVATIVE`؛ `winRate=50`؛ `samples=3` شامل `SKIPPED_RUG_GUARD`.

**تست رگرسیون + رقابت هم‌زمان:** `smart-copy-v2.test.ts` (۴/۴) با اعداد بازنویسی‌شده روی قرارداد جدید؛ `section6-copy-smart-vault.test.ts`. نکته ریاضی ثبت‌شده: سناریو GAIN_FIRST «سود» نیست (TP1 ۴۰٪ در +30 سپس stop روی ۶۰٪ باقی‌مانده در −20 → ناخالص صفر، خالص −2.6) و تست هم همان را انتظار دارد.

**شاهد خروجی:** `TEST-V1173.txt`؛ `SMOKE-V1173-PT.txt` گام PT-08/09 (report با `assumptions` و `warnings`).

**ریسک یا محدودیت باقی‌مانده:** اگر منبع داده ترتیب را ثابت نکند، نتیجه همچنان یک **فرض** است — با این تفاوت که اکنون بدبینانه و صریحاً اعلام‌شده است. بازپخش کامل مسیر (`PATH_REPLAY_FROM_SOURCE`) فقط وقتی در دسترس است که داده منبع `pathSequence` داشته باشد.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** گزارش خواسته بود «فرض ترتیب و هزینه در گزارش ثبت شود»؛ پیاده‌سازی من فرض را هم در سطح report (`assumptions`, `ambiguousOrderCount`) و هم در سطح **هر نمونه** (`orderAssumption`, `orderAmbiguous`, `costPct/costUsd`, `grossPct`) ثبت می‌کند تا هر عدد به تنهایی قابل حساب باشد.

**نیازمند بازآزمایی QA:** بله — P1 (fixture دو مسیر با extrema یکسان).

---

## شناسه: PT-10 — حد ضرر هنگام گپ در قیمت دست‌نیافتنی پر می‌شود

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** بک‌تستر اصلی (`packages/core/src/backtester.ts`) برخورد حد ضرر را در **قیمت تریگر ایده‌آل** پر می‌کرد حتی وقتی هیچ معامله‌ای در آن قیمت رخ نداده بود؛ در گپ نزولی، SL در ۹۵ پر می‌شد در حالی که open=80 و high=82 بود (یعنی قیمت ۹۵ در آن کندل وجود نداشت).

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `packages/core/src/backtester.ts` → طبقه‌بندی fill (مستندات خط ۵۹ به بعد)، گپ نامساعد → `NO_FILL_UNTIL_TRADED_BACK` (تا وقتی بازار واقعاً به آن قیمت معامله نشود، پر نمی‌شود)، گپ مساعد → `BAR_OPEN_PRICE_IMPROVEMENT`، برخورد هم‌زمان SL/TP در یک کندل → `intraBarConflict:'STOP_LOSS_FIRST'`.
- `packages/core/src/types.ts` → `fillKind`/`slippageUsd` هر exit، شمارنده‌های `gapFills` / `improvedFills` / `unfillableStopBars`، و قرارداد صریح `FillPolicy` روی نتیجه بک‌تست.

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت (کد core). نتیجه بک‌تست حالا قرارداد fill خود را همراه دارد: `intraBarConflict:'STOP_LOSS_FIRST'`، `adverse gap:'NO_FILL_UNTIL_TRADED_BACK'`، `favorable gap:'BAR_OPEN_PRICE_IMPROVEMENT'`.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** fixture `CORE-GAP-ADVERSE` در بند ۶ گزارش (وضعیت: رد) → `fill=95` در کندلی با `open=80/high=82`.

**تست پس از تغییر و نتیجه واقعی:** `packages/core/src/__tests__/pt10-pt11-backtester-fills.test.ts` → **۱۰/۱۰ PASS** (`12ms`): آن fixture دیگر در ۹۵ پر نمی‌شود؛ گپ صعودی برای SHORT، گپ روی TP، توقف بازار و کندل کم‌نقدشونده پوشش دارند؛ کنترل مثبت `CORE-SL-WINS-BOTH` و `CORE-TP-PARTIALS` و `CORE-FLAT-FEES` همچنان پاس می‌شوند (یعنی اصلاح over-block نکرده).

**تست رگرسیون + رقابت هم‌زمان:** `packages/core/src/__tests__/core.test.ts` (۲۰/۲۰)، بک‌تست رادار در `apps/web/src/pages/RadarLabPage.tsx` (همان `runCoreBacktest`) و `section4-ai-myai-backtest.test.ts`.

**شاهد خروجی:** `TEST-V1173.txt` (بخش `@dollarino/core`: `2 files / 30 tests`).

**ریسک یا محدودیت باقی‌مانده:** مدل fill هنوز بر اساس OHLC کندل است (نه tape واقعی)؛ بنابراین «دقت» در حد قرارداد مستند‌شده است، و این قرارداد الان روی هر نتیجه نوشته می‌شود.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** به‌جای اصلاح موردی گپ، سیاست fill به‌صورت **قرارداد نسخه‌دار روی خروجی** پیاده شد تا هر عدد بک‌تست بگوید با چه فرضی ساخته شده (و تست‌ها همان قرارداد را قفل کنند).

**نیازمند بازآزمایی QA:** بله — P1 (fixture گپ + کنترل‌های مثبت).

---

## شناسه: PT-11 — equity پیش از زمان ورود mark-to-market می‌شود

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** سیگنالِ کندل بسته بلافاصله به‌عنوان پوزیشن باز در همان کندل ثبت و mark-to-market می‌شد؛ یعنی equity در کندل سیگنال به ۹۵۰۰ می‌افتاد در حالی که ورود هنوز رخ نداده بود. مسیر equity/drawdown غلط می‌شد حتی اگر PnL نهایی درست به نظر می‌رسید.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `packages/core/src/backtester.ts` → سیگنال روی کندل بسته به **PENDING entry** تبدیل می‌شود و فقط در `open` کندل بعد materialise می‌شود (`entry: NEXT_BAR_OPEN_AFTER_CLOSED_SIGNAL`)؛ mark-to-market فقط از `entryTime` خودِ پوزیشن به بعد (`preEntryMarkToMarket:false`)؛ `highSince/lowSince` هم از همان لحظه ورود حساب می‌شوند.
- `packages/core/src/types.ts` → فیلدهای قرارداد زمانی در `FillPolicy`.

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت. نتیجه بک‌تست `preEntryMarkToMarket:false` و `entry:'NEXT_BAR_OPEN_AFTER_CLOSED_SIGNAL'` را صریحاً اعلام می‌کند.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** fixture `CORE-NO-PREENTRY-MTM` در بند ۶ گزارش (وضعیت: رد) → `equity=9500` پیش از ورود.

**تست پس از تغییر و نتیجه واقعی:** `pt10-pt11-backtester-fills.test.ts` → **۱۰/۱۰ PASS** (مشترک با PT-10): equity پیش از ورود تکان نمی‌خورد، ورود در open کندل بعد ثبت می‌شود، و drawdown از مسیر درست محاسبه می‌شود.

**تست رگرسیون + رقابت هم‌زمان:** `core.test.ts` (۲۰/۲۰) و `section4-ai-myai-backtest.test.ts`؛ رگرسیون مهم این است که PnL نهایی fixtureهای قبلی (مثل `CORE-FLAT-FEES`) بدون تغییر باقی ماند در حالی که مسیر equity اصلاح شد.

**شاهد خروجی:** `TEST-V1173.txt`.

**ریسک یا محدودیت باقی‌مانده:** یک میله تأخیر در ورود، ذاتیِ مدل «سیگنال روی کندل بسته» است و الان صریح اعلام می‌شود؛ اگر استراتژی‌ای انتظار fill در همان کندل سیگنال دارد، باید قراردادش را عوض کند (نه اینکه سیستم پنهانی همان را فرض کند).

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** همان‌طور که گزارش پیشنهاد داده بود، `highSince/lowSince` نیز از زمان ورود واقعی بازمحاسبه شد تا trailing/break-even روی داده پیش‌از-ورود تصمیم نگیرند.

**نیازمند بازآزمایی QA:** بله — P2.

---

## شناسه: PT-12 — اعتبارسنجی LIMIT از سفارش مستقیم ضعیف‌تر است

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** سفارش LIMIT مسیر اعتبارسنجی ضعیف‌تری از MARKET داشت: نماد ساختگی پذیرفته می‌شد، ترتیب TPها بررسی نمی‌شد، و قیمت صفر/منفی/NaN تا مرحله queue می‌رفت. مهم‌تر: پس از queue شدن، هیچ بازبینی‌ای هنگام fill انجام نمی‌شد، یعنی تغییر بازار بین queue و fill می‌توانست ریسک را دور بزند.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/engine/order-schema.ts` (جدید) → `ORDER_SCHEMA_VERSION='2.0.0-pt12'`، `validateOrderGeometry`، `resolveSymbolTradability` (فقط نماد موجود در universe واقعی یا major معتبر)، `revalidatePendingOrderAtFill`، و helperهای tick size / min notional / اعشار.
- `apps/worker/src/routes/trading.ts` → `validateAndPrepareManualOrder` که **هر دو** اندپوینت `POST /orders/preview` و `POST /orders/manual` از آن استفاده می‌کنند؛ رد با spread شدن `{code, violations, symbolEvidence, schemaVersion}`؛ `PATCH /positions/:id/tpsl` با همان schema و `opts.skipEntrySideChecks:true` (فقط برای ویرایش TP/SL پوزیشن باز)؛ allow-list نماد (خط ۴۴۴۶) و ذخیره شاهد روی ردیف pending (خط ۴۵۷۵).
- `apps/worker/src/engine/executor.ts:955` → اجرای **همان** schema در لحظه فعال‌شدن سفارش؛ ردیف کهنه → `CANCELLED` + هشدار `WARN` در audit (بدون fill).
- `apps/web/src/lib/api.ts` → `ApiError.payload` (بدنه کامل رد ماشین‌خوان) و `apps/web/src/pages/TerminalPage.tsx` → `extractOrderViolations` + نمایش field/code/پیام فارسی هر نقض زیر تیکت سفارش.
- **مهاجرت داده:** `migrations/0060` → `pending_orders.schema_version`، `validation_report_json` + ایندکس `idx_pending_schema_version`.

**تغییر رفتاری API/UI و مهاجرت داده:** کدهای نقض: `SYMBOL_NOT_TRADABLE | SPOT_SHORT_FORBIDDEN | PRICE_NOT_FINITE | PRICE_NOT_POSITIVE | LIMIT_PRICE_DEVIATION | SL_ON_WRONG_SIDE | SL_CROSSES_TP1 | TP1_ON_WRONG_SIDE | TP_ORDERING | TICK_SIZE | MIN_NOTIONAL | MAX_PRICE_DISTANCE_AT_FILL | STALE_PRICE_BEYOND_STOP | STALE_PRICE_BEYOND_TARGET | GEOMETRY_INVALID_AT_FILL`. هر نقض `{field, code, messageFa, detail?}` دارد. نسبت انحراف قیمت LIMIT در بازه `[0.1, 10]`. ردیف‌های pending `schema_version` و گزارش را ذخیره می‌کنند و **ردیف‌های قدیمی با `schema_version=NULL` هم هنگام fill با همان schema بازبینی می‌شوند**.

**تست بازتولید قبل از تغییر و نتیجه واقعی:** سناریوی گزارش: symbol جعلی و LONG با `TP2<TP1` و قیمت صفر/منفی/NaN پیش از اصلاح تا مرحله queue پذیرفته می‌شد (و LIMIT ضعیف‌تر از MARKET بود).

**تست پس از تغییر و نتیجه واقعی:** `apps/worker/src/__tests__/pt12-pt13-order-schema-sniper-config.test.ts` → **۱۱/۱۱ PASS** (`7673ms`) شامل: LONG با TP2<TP1 و آینه SHORT پیش از queue رد می‌شوند؛ صفر/منفی/NaN با violations سطح-فیلد رد و **هیچ رزروی** باقی نمی‌ماند؛ سفارشی که بازار از SL ذخیره‌شده‌اش گذشته هنگام fill **CANCELLED** می‌شود؛ ردیف legacy با `schema_version=NULL` با همان schema بازبینی و در صورت سلامت پر می‌شود؛ یک برخورد سالم همچنان fill می‌شود (گیت over-block نمی‌کند)؛ ویرایش TP/SL پوزیشن باز با همان schema (SL تا break-even مجاز، اما هرگز عبور از TP1). اسموک زنده: `POST /orders/preview` با SL سمت اشتباه → **۴۰۰** با `code=SL_CROSSES_TP1`، `violations=[SL_CROSSES_TP1, SL_ON_WRONG_SIDE]` و `schemaVersion=2.0.0-pt12`.

**تست رگرسیون + رقابت هم‌زمان:** `section2-promode-actions-and-popups.test.ts` تست ۱ (`PATCH /positions/:id/tpsl`: ترتیب جهت، اجازه SL سربه‌سر، پاک‌کردن TP2/TP3 با null، ابطال کش)، `section3-terminal-markets.test.ts`، `qa004-d19-lock.test.ts` (قرارداد lock شامل `previewVersion`/`feeRate`/`maxSlippagePct` و `staleConsentReviewId`)، `qa005-*`/`v1193-live-auth-chart-fixes.test.ts`. رقابت/زمان: «تغییر بازار بین queue و fill» دقیقاً سناریوی `revalidatePendingOrderAtFill` است؛ مرز «fill دقیقاً روی قیمت SL (76000)» نیز به `CANCELLED + STALE_PRICE_BEYOND_STOP` می‌رسد.

**شاهد خروجی:** `TEST-V1173.txt` + `SMOKE-V1173-PT.txt` (گام PT-12 با کد و نسخه schema).

**ریسک یا محدودیت باقی‌مانده:** triggerهای `INVALID_PENDING_ORDER_INVARIANT` (مهاجرت ۰۰۵۹) هندسه را در INSERT اجباری می‌کنند، بنابراین ردیف legacy «نامعتبر» را نمی‌توان در تست seed کرد؛ بازبینی legacy روی ردیف‌های با هندسه معتبر و `schema_version=NULL` آزموده شد. `evidence` نماد از universe گرفته می‌شود، پس نمادی که واقعاً در هیچ منبعی نباشد `SYMBOL_NOT_TRADABLE` می‌گیرد (fail-closed).

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** دو مورد فراتر از پیشنهاد گزارش اضافه شد: (۱) کد مستقل `SL_CROSSES_TP1` (چک عبور از TP1 پیش از چک سمت اشتباه اجرا می‌شود، پس SL بالای ورود **و** بالای TP1 این کد را می‌گیرد؛ برای حالت «سمت اشتباه» باید SL زیر TP1 باشد — این ترتیب در تست‌ها مستند شد) و (۲) بازبینی هنگام fill برای ردیف‌های قدیمی بدون `schema_version`.

**نیازمند بازآزمایی QA:** بله — P2 (به‌ویژه queue→fill و سناریوی stale price).

---

## شناسه: PT-13 — ورودی نامعتبر تنظیمات اسنایپر ۵۰۰ ایجاد می‌کند

**وضعیت:** رفع‌شده.

**علت ریشه‌ای:** مقادیر ورودی با `Number(...)` و clamp بی‌صدا نرمال می‌شدند؛ مقدار `NaN` تا bind به D1 می‌رفت (نقص گزارش‌شده روی `maxTaxPct`) و در مواردی به **۵۰۰** می‌رسید، و در موارد دیگر عدد نامعتبر بی‌صدا به مقدار پیش‌فرض/سقف تبدیل می‌شد (یعنی کاربر فکر می‌کرد تنظیمش ذخیره شده). سمت وب هم همان clamp را در `onChange` انجام می‌داد، بنابراین خطای سرور هرگز دیده نمی‌شد.

**فایل‌ها و توابع تغییرکرده + نسخه:** `V11.7.3`
- `apps/worker/src/routes/trading.ts` → نوع `SniperFieldError`، توابع `sniperNumberField` و `sniperBooleanField` (خطوط ~۱۸۰۲–۱۸۵۰)، و بلوک **اتمی** `422` در `POST /api/trading/sniper` (خط ~۲۰۳۱): اول همه فیلدها اعتبارسنجی می‌شوند، بعد اگر حتی یک خطا باشد **هیچ چیزی نوشته نمی‌شود**. به‌علاوه حلقه «دفاع در عمق» که پیش از هر bind finite بودن همه مقادیر را چک می‌کند.
- `apps/web/src/components/SniperWorkbench.tsx` → حذف همه clampهای سمت مشتری (`Math.min/Math.max/|| default` در `onChange`)، نگهداری مقدار تایپ‌شده به‌صورت verbatim در `drafts`، نمایش `fieldErrors` زیر همان فیلد + بنر «ذخیره انجام نشد: N فیلد نامعتبر؛ هیچ تنظیمی نوشته نشد».
- `apps/web/src/lib/api.ts` → `ApiError.payload` تا بدنه رد (شامل `fieldErrors`) در UI قابل استفاده باشد.

**تغییر رفتاری API/UI و مهاجرت داده:** بدون مهاجرت. پاسخ خطا: **۴۲۲** `{ ok:false, code:'SNIPER_CONFIG_INVALID', error, fieldErrors:[{field,code,messageFa}], schemaVersion:'2.0.0-pt12' }`. کدها: `NOT_FINITE | OUT_OF_RANGE | NOT_BOOLEAN | NOT_ENUM | NOT_ARRAY | NETWORKS_UNSUPPORTED | NOT_OBJECT`. فیلدهای **حذف‌شده/`null`** مقدار قبلی را نگه می‌دارند (رفتار «ویرایش جزئی» حفظ شد)؛ رشته عددی مثل `"12"` پذیرفته می‌شود. حدود: budget 5–5000 (پیش‌فرض 25)، safety 30–98 (70)، liquidity 1k–10M (15000)، ageMin 1–43200 (1440)، ageH 0.05–720 (24)، maxTax 0–25 (5)، tp 5–500 (35)، sl 3–80 (15)، trail 2–50 (8)، maxPos 1–25 (برای owner/admin تا 999؛ پیش‌فرض 5)، slippage 0.5–25 (3).

**تست بازتولید قبل از تغییر و نتیجه واقعی:** ارسال `maxOpenPositions:100` پیش از اصلاح **بی‌صدا به ۲۵ clamp می‌شد و `200` می‌داد** (تست قدیمی `v1191-overhaul.test.ts` دقیقاً همین clamp را انتظار داشت) و ورودی‌های غیرعدد می‌توانستند ۵۰۰ بسازند.

**تست پس از تغییر و نتیجه واقعی:** `pt12-pt13-order-schema-sniper-config.test.ts` → **۱۱/۱۱ PASS** (بخش PT-13: ۴۲۲ اتمی با `fieldErrors` برای هر فیلد، حفظ مقدار قبلی برای فیلد حذف‌شده، پذیرش `"12"`، و عدم نوشتن هیچ فیلد وقتی یک فیلد خطا دارد). `v1191-overhaul.test.ts` تست ۲ به قرارداد جدید **مهاجرت** داده شد: `maxOpenPositions:100` → **۴۲۲** با `code:'SNIPER_CONFIG_INVALID'` و `fieldErrors` شامل `maxOpenPositions`؛ سپس `25` + `chains:['sol','bnb','arb']` → `200` با networks نرمال‌شده. اسموک زنده: همان دو گام روی Worker واقعی → `422 fieldErrors=['maxOpenPositions']` و `200 networks=['solana','bsc','arbitrum']`.

**تست رگرسیون + رقابت هم‌زمان:** `section5-dex-sniper-trust.test.ts` (۳/۳)، `v116-overhaul.test.ts` (فیلترهای Pro 5m و مسیر خرید مستقیم)، `pt02` (۴/۴). رقابت: ذخیره هم‌زمان تنظیمات + اسکن، چون نوشتن اتمی است یا همه فیلدها می‌نشینند یا هیچ‌کدام (و `audit_logs` رد `WARN` با فهرست `field:code` ثبت می‌کند).

**شاهد خروجی:** `TEST-V1173.txt` + `SMOKE-V1173-PT.txt` (۲ گام PT-13).

**ریسک یا محدودیت باقی‌مانده:** UI دیگر clamp نمی‌کند، پس کاربر ممکن است عدد خارج از محدوده تایپ کند و ۴۲۲ بگیرد — این عمداً صادقانه است (پیام فارسی سرور همان‌جا نمایش داده می‌شود). فیلدهای عددی داخل `advancedFilters` به‌صورت field-level سخت‌گیرانه نیستند (فقط `NOT_OBJECT` برای کل شیء)؛ مقادیر غیرعددِ تایپ‌شده در آن سه فیلد توسط UI با پیام محلی «عدد معتبر نیست؛ مقدار ذخیره‌شده تغییر نمی‌کند» برگردانده می‌شوند و به سرور فرستاده نمی‌شوند.

**پیشنهاد تکمیلی توسعه‌دهنده و آنچه واقعاً پیاده شد:** گزارش «4xx به‌جای 500» خواسته بود؛ پیاده‌سازی من **۴۲۲** با `fieldErrors` سطح-فیلد + `schemaVersion` + **اتمی بودن نوشتن** است، و علاوه بر سرور، لایه وب هم از clamp بی‌صدا خارج شد تا قضاوت سرور تنها منبع حقیقت باشد (وگرنه خطای جدید هرگز دیده نمی‌شد).

**نیازمند بازآزمایی QA:** بله — P2.

---

## جمع‌بندی دروازه انتشار (بند ۸ گزارش)

| دروازه | نتیجه در `V11.7.3` |
|---|---|
| مهاجرت D1 | **۶۰/۶۰** اسکریپت (`0001`–`0060`) با `MIGRATIONS_EXIT=0` روی D1 محلی از صفر |
| Typecheck | `npm run typecheck` (core + worker + web) → exit **0** |
| Build | `npm run build` (version-guard + core + web) → exit **0**؛ ZIP سه مرورگر + باندل **86** فایل Android در `v11.7.3` |
| تست‌ها | `npm test` → core **30/30**، web **8/8**، worker **49 files / 252 tests** — `TEST_EXIT=0` |
| اسموک زنده | `wrangler dev --local` (4.169.1) روی `0.0.0.0:8787` → `scripts/smoke-v1173-pt.py` = **23/23** |
| هم‌سانی نسخه | `scripts/version-guard.mjs` → `✓ All surfaces on 11.7.3` |

**سه تست قدیمی که عمداً مهاجرت داده شدند (نه برگشت قرارداد):** `v11-upgrade.test.ts` (انتخاب ۵ موتوره با MyAI آموزش‌ندیده → اول آموزش داده می‌شود)، `v1191-overhaul.test.ts` (clamp بی‌صدای اسنایپر → انتظار ۴۲۲)، `section1-demo-accounting-and-engines.test.ts` تست ۲ (toggle بی‌صدا ۲۰۰ → انتظار ۴۰۰ `MY_AI_UNTRAINED`). دلیل: این تست‌ها رفتار **پیش‌اصلاحی** را قفل کرده بودند؛ اصلاح قرارداد PT-05/PT-13 به‌طور طبیعی آن‌ها را می‌شکند و درست‌کردن انتظارها همان چیزی است که گزارش در بند ۹ خواسته («حذف hard limit یا پنهان کردن شکست تست قابل قبول نیست»).

**ابزار جدید اضافه‌شده در این انتشار:** `scripts/smoke-v1173-pt.py` — مهار اسموک زنده HTTP که قرارداد PT-05/06/07/08/09/12/13 را روی Worker در حال اجرا (با داده شبکه واقعی) می‌سنجد و فقط در صورت پاس شدن همه بررسی‌ها exit 0 می‌دهد.
