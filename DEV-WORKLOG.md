# دفترچه رسمی گزارش کار توسعه دلارینو (`DEV-WORKLOG.md`)

> **نقش این سند در جریان کار ۳ تبه:**
> - **تب ۱ (مسئول تست پروژه / QA):** بررسی دقیق موارد نیازمند تست در هر تغییر، اجرای سناریوهای معرفی‌شده و تایید رفتار در وب، ربات، اندروید و اکستنشن.
> - **تب ۲ (مسئول آپدیت از گوگل درایو به گیت‌هاب و امنیت / Security & Release):** بررسی لیست دقیق فایل‌های تغییریافته، ریسک‌های امنیتی، Secretها و همگام‌سازی خروجی با ریپوی گیت‌هاب.
> - **تب ۳ (مسئول توسعه / Dev):** ثبت **اجباری و بلافاصله** هرگونه تغییر (حتی ویرایش یک فایل یا یک خط کد) در این فایل با ساختار یکسان زیر.

---

## اطلاعات ثابت همگام‌سازی و بیلد
- **مسیر ریشه پروژه در Workspace:** `/home/user/Dollarino`
- **نسخه هماهنگ فعلی (`version-guard.mjs`):** `11.7.3`
- **پوشه مادر کل گوگل درایو (`Dollarino & Drive — Organized Hub`):** `1elWJs6HOX614hfoYPDSiilkJg-KHFEte`
- **پوشه مشخص پروژه دلارینو (`01 — Dollarino Project`, دارای لینک عمومی):** [`01 — Dollarino Project (پروژه دلارینو)`](https://drive.google.com/drive/folders/1a3uNfjriYLCHgN4iXwuLgCk-5ALtxoPz) (`1a3uNfjriYLCHgN4iXwuLgCk-5ALtxoPz`)
- **پوشه ثابت آخرین نسخه فعال (همواره آپدیت روی همین پوشه و شناسه‌ها):** [`01 — Latest Version (همیشگی و در حال آپدیت - V11.7.3)`](https://drive.google.com/drive/folders/1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6) (`1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`)
  - `01 — Source & Android Packages` (`1jjNtxA5vT4-IWULhjKT84dM9FAAdia2f`): سورس کامل `1gGys_TOyvhmZ13dEK1lbY8nQiRe50WSv`، اندروید `1t_uRiXtyAc00KWLA2a-oGYBF4VAJxSlq`
  - `02 — Browser Extensions (Chrome, Edge, Firefox)` (`1fbhbgJ2eU-0ug7Y3cTYO0Nvx10HN2M1_`): Chrome `1_-tyj2UNAGD7sgN4XbPSmsBUxWUQ9JV0`، Edge `1J5AlQDAsirsi8NeBs26kXr1YDtkV0Y9D`، Firefox `18PPX5bp4WWX_WWOd-_R5z4m2qGqwDxIF`
  - **بسته‌های `V11.7.3` (انتشار جاری `PT-01`..`PT-13`):**
    - سورس کامل `Dollarino-V11.7.3-PT-Complete-Final.zip` → `1zS-x4VWHRgbdCJAd163Q-FxzsAAkQNtU`
    - پروژه اندروید `Dollarino-Android-App-Source-v11.7.3-PT-Final.zip` → `1bD8fauOev6BHJCyK6pmtnJPlFEYcO-_w`
    - اکستنشن Chrome `dollarino-extension-chrome-v11.7.3.zip` → `1h5Wa7GHwBBuItUub9rk1xxrcpTCQ-KQh`
    - اکستنشن Edge `dollarino-extension-edge-v11.7.3.zip` → `14lbj1I2SRnE17Whb8qcLKfAIxQ9b02wa`
    - اکستنشن Firefox `dollarino-extension-firefox-v11.7.3.zip` → `1EG2p5Gk_LaKZBIJaYggFcdJeXSY3g2pU`
  - `03 — Docs, QA & DEV-WORKLOG` (`1Dgo3Wr_lPQC_ax1mpZHQnbjhD8cCT4hq`): `DEV-WORKLOG.md` (`1FNqs4I4tV50H6U0LtdMRX46hb75N18KL`)، `QA-003-RESPONSE.md` (`17xMZ7SlXzB_VBnhPbYhFnd4BUOF88Djj`)، `QA-002-RESPONSE.md` (`1kBe4pDWuB1q1TFZiERWTAP4zOp_BAU9O`)، `AUDIT-ROADMAP-AND-REPORT.md` (`13Rilf1fH_SBx4euJTpp4ghrGBrGKfVqm`)
- **پوشه آرشیو نسخه‌های قبلی:** [`02 — Previous Versions Archive`](https://drive.google.com/drive/folders/1X15dmiVIGrDFfBwgUCK2LxmnEjlRc2zg) (`1X15dmiVIGrDFfBwgUCK2LxmnEjlRc2zg`)
- **دستور استاندارد راستی‌آزمایی پیش از ثبت گزارش:**
  ```bash
  node scripts/version-guard.mjs && npm run typecheck && npm run build && npm test
  ```

---

## قالب ثابت ثبت هر تغییر جدید (الزامی برای تمام تغییرات آینده)

```markdown
### [DEV-XXX] تاریخ | عنوان کوتاه تغییر
- **نوع تغییر:** Feature / Bugfix / Security / Refactor / Build / Docs
- **فایل‌های تغییریافته / اضافه‌شده / حذف‌شده:**
  - `path/to/file.ts` — توضیح دقیق تغییر
- **شرح فنی و دلیل تغییر:**
  - ...
- **تست‌ها و خروجی بیلد اجراشده:**
  - `npm run typecheck`: ...
  - `npm test`: ...
  - `npm run build` / Playwright: ...
- **چک‌لیست برای تب تست (QA):**
  - ...
- **چک‌لیست برای تب امنیت و انتقال به گیت‌هاب (Security / Drive->GitHub):**
  - ...
- **وضعیت همگام‌سازی گوگل درایو:** آپلودشده / نیازمند آپلود پکیج جدید
```

---

## گزارش تغییرات (Chronological — جدیدترین در بالا)

### [DEV-008] 2026-11-29 | رفع کامل ۱۳ یافته گزارش مستقل «آزمون حرفه‌ای موتورهای معاملاتی» (`PT-01`..`PT-13`) و انتشار `V11.7.3` با ۲۹۰ تست سبز، ۶۰/۶۰ مهاجرت D1 و اسموک زنده `23/23`
- **نوع تغییر:** Security / Data-Honesty / Contract-Hardening / Feature (engine gates) / UI / Tests / Docs / Release
- **فایل‌های تغییریافته و اضافه‌شده (سورس):**
  - **`PT-01` سقف سرمایه سراسری:** `apps/worker/src/services/capital-budget.ts` (`resolveUserCapitalSummary`, `computeOrderMarginUsd`, `claimExecutionIdempotency`/`completeExecutionIdempotency`/`releaseExecutionIdempotency`) به‌عنوان منبع واحد used/available/locked برای **هر پنج موتور** + رزرو pending و کلید idempotency؛ مصرف یکسان در `dex/smart-copy.ts`، `engine/listing-sniper.ts` (`executeSniperBuyForCandidate`)، `engine/executor.ts` و `routes/trading.ts`؛ کنترل دوباره پیش از fill.
  - **`PT-02` provenance نامزد اسنایپر:** `engine/listing-sniper.ts` → `verifyAndResolveSniperCandidateForExecution` (بازخوانی سمت سرور chain/address/pair + quote تازه + نقدینگی/عمر/مالیات/امنیتی)، `registerSignedSniperCandidates` (candidate امضاشده با انقضا به‌جای bypass ضمنی)، `executeSniperBuyForCandidate`؛ هندلر `/sniper/buy-candidate` در `routes/trading.ts` fail-closed در داده ناشناشته، یکسان در PAPER و LIVE.
  - **`PT-03`/`PT-04` قرارداد MyAI:** `engine/my-ai-rules.ts` (جدید) — قرارداد واحد rule با `directionMode` (`BOTH|LONG_ONLY|SHORT_ONLY`) و `MyAiRiskMode` (`PERCENT|ATR`)، نرمال‌سازی فارسی/عربی (ی/ک، ZWNJ، مترادف، نفی، تناقض)؛ `engine/executor.ts:462` گارد سخت جهت + re-anchoring SL درصدی و split TP؛ `routes/my-ai.ts` و `telegram/handler.ts` از همان ماژول می‌خوانند (بدون پارسینگ موازی).
  - **`PT-05` یک دروازه readiness:** `engine/my-ai-readiness.ts` (جدید) invariant واحد + payload مشترک + ترمیم وضعیت ناسازگار؛ `engine/exclusive-engine.ts` (`setActiveTradingEngines` با `blockedEngines` و intent ذخیره‌شده)، `engine/bot-do.ts` (گارد executor)، `routes/my-ai.ts` (`readiness` در `GET /api/my-ai`، activate، reset)، `routes/trading.ts` (`/engines/toggle` → **۴۰۰** با `blockedEngines` + `myAiReadiness`، `buildMyAiReadinessPayload`)، `telegram/handler.ts`.
  - **`PT-06` مرز یکتای اعتبارسنجی کندل:** `exchanges/markets.ts` → `sanitizeCandlesOHLCWithReport` (تنها پیاده‌سازی invariant + گزارش repaired/dropped/duplicate) و حذف sanitize پنهان در `fetchBitunixKlinesFallback`؛ `exchanges/base.ts` (قرارداد `ValidatedKlines`)، `exchanges/paper.ts` → `getValidatedKlines` (مرز مشترک همه providerها + ثبت provenance)، آداپتورهای `bitunix/hyperliquid/kcex/toobit`؛ `routes/trading.ts` → `dataQuality` در `GET /market/klines` و `dataQuality`/`htfDataQuality` در `/market/overview` + allow-list تایم‌فریم (**۴۰۰**).
  - **`PT-07` چرخه‌حیات اعتبارسنجی استراتژی سفارشی:** `packages/core/src/custom-strategy-engine.ts` (تشخیص‌های خط‌آدرس‌پذیر `diagnostics`، `valid=false` برای شناسه تعریف‌نشده)؛ `engine/strategy-validation.ts` (جدید) با `STRATEGY_VALIDATOR_VERSION='1.0.0-pt07'`، `hashStrategyCode`، `validateAndPersistStrategy`، `resolveStrategyValidationGate`، `invalidateStrategyOnCodeChange`، `parseStrategyValidationReport`؛ `routes/trading.ts` (`POST /strategies` = `DRAFT` بدون arm، `POST /strategies/:id/validate`، `POST /strategies/:id/activate` با گیت، `GET /strategies` با `tradeable`/`validation_stale` و گزارش فقط هنگام انطباق hash)؛ گیت executor در `engine/bot-do.ts` و `engine/exclusive-engine.ts`.
  - **`PT-08`/`PT-09` صداقت بک‌تست کپی:** `dex/smart-copy.ts` → `COPY_BACKTEST_SIMULATOR_VERSION='2.0.0-pt08-pt09'`، `simulateWalletCopyBacktest`، `resolveWalletStatsProvenance`، انواع `CopyBacktestReport`/`CopyBacktestSample`/`CopyOrderAssumption` (`NONE|ADVERSE_FIRST_CONSERVATIVE|FAVORABLE_FIRST_FROM_SOURCE|ADVERSE_FIRST_FROM_SOURCE|PATH_REPLAY_FROM_SOURCE`)، هزینه‌های صریح (slippage 1.0 + swapFee 0.3 = `roundTripCostPct` 2.6، `gasFeeUsd`، `totalCostUsd`)، `INSUFFICIENT_HISTORY` برای تاریخچه خالی و بدبینانه‌ترین فرض در ابهام ترتیب؛ `routes/copy-trade.ts` (`POST /smart-wallets/:id/backtest`).
  - **`PT-10`/`PT-11` قرارداد fill و زمان‌بندی بک‌تستر:** `packages/core/src/backtester.ts` (طبقه‌بندی fill، `STOP_LOSS_FIRST`، `NO_FILL_UNTIL_TRADED_BACK`، `BAR_OPEN_PRICE_IMPROVEMENT`، `NEXT_BAR_OPEN_AFTER_CLOSED_SIGNAL`، `preEntryMarkToMarket:false`، بازمحاسبه `highSince/lowSince` از لحظه ورود) و `packages/core/src/types.ts` (`FillPolicy` + شمارنده‌های `gapFills`/`improvedFills`/`unfillableStopBars`).
  - **`PT-12` یک schema سفارش برای MARKET و LIMIT:** `engine/order-schema.ts` (جدید) با `ORDER_SCHEMA_VERSION='2.0.0-pt12'`، `validateOrderGeometry`، `resolveSymbolTradability`، `revalidatePendingOrderAtFill` و helperهای tick/min-notional/اعشار؛ `routes/trading.ts` (`validateAndPrepareManualOrder` مشترک بین `/orders/preview` و `/orders/manual` با spread شدن `{code, violations, symbolEvidence, schemaVersion}`، `PATCH /positions/:id/tpsl` با `skipEntrySideChecks`)؛ `engine/executor.ts:955` بازبینی همان schema هنگام fill (ردیف کهنه → `CANCELLED` + `WARN`).
  - **`PT-13` اعتبارسنجی سخت تنظیمات اسنایپر:** `routes/trading.ts` → `SniperFieldError`، `sniperNumberField`، `sniperBooleanField` و بلوک **اتمی ۴۲۲** `SNIPER_CONFIG_INVALID` با `fieldErrors` + `schemaVersion` پیش از هر نوشتن، به‌علاوه حلقه دفاع در عمق (finite بودن همه مقادیر پیش از bind).
  - **UI (مصرف قراردادهای جدید):** `apps/web/src/components/StrategyIdePanel.tsx` (دکمه Validate، بج `INVALID/NEEDS RE-VALIDATION/VALIDATED/DRAFT`، نمایش اولین diagnostic با شماره خط، گرفتن ردِ activate)، `apps/web/src/pages/MyAiPage.tsx` و `apps/web/src/components/InlineMyAiHub.tsx` (مصرف `readiness` و نمایش `blockedReasonFa` + «انتخاب‌شده ولی آماده نیست»)، `apps/web/src/components/SniperWorkbench.tsx` (**حذف همه clampهای سمت مشتری**، ارسال verbatim مقدار تایپ‌شده، نمایش `fieldErrors` زیر هر فیلد + بنر «هیچ تنظیمی نوشته نشد»)، `apps/web/src/components/SmartCopyProHub.tsx` (برچسب provenance **پیش از** هر عدد، هزینه‌ها، فرض ترتیب، خالص/ناخالص هر نمونه)، `apps/web/src/pages/TerminalPage.tsx` (نوار `dataQuality` چارت + `extractOrderViolations` برای نمایش نقض‌های سطح-فیلد `PT-12`)، `apps/web/src/pages/RadarLabPage.tsx` (منبع داده و repaired/dropped/duplicate پیش از نتیجه بک‌تست)، `apps/web/src/lib/api.ts` (`ApiError.payload` تا بدنه ماشین‌خوان هر رد در UI قابل استفاده باشد).
  - **مهاجرت داده:** `migrations/0060_pt_pro_trader_data_honesty.sql` — `user_strategies.validation_status/validated_code_hash/validation_report_json/validated_at/validation_engine_version` (+index)، `bot_configs.my_ai_requested`، `smart_wallet_traders.stats_provenance/verified_tx_count` (+index)، `pending_orders.schema_version/validation_report_json` (+index).
  - **تست‌ها:** ۹ فایل تست جدید worker (`pt01`..`pt08-pt09`، `pt12-pt13`) + `packages/core/src/__tests__/pt10-pt11-backtester-fills.test.ts`؛ بازنویسی `smart-copy-v2.test.ts` روی قرارداد جدید؛ **مهاجرت** (نه برگشت) سه تست قدیمی که رفتار پیش‌اصلاحی را قفل کرده بودند: `v11-upgrade.test.ts`، `v1191-overhaul.test.ts`، `section1-demo-accounting-and-engines.test.ts`؛ نسخه‌محور کردن assertionهای نسخه در `section10-security-and-surfaces.test.ts`، `v1172-release.test.ts`، `telegram-bot.test.ts`، `v1191-overhaul.test.ts` (از `DOLLARINO_VERSION` مشتق می‌شوند تا bump فقط روی drift واقعی بشکند).
  - **ابزار/اسناد جدید:** `scripts/smoke-v1173-pt.py` (مهار اسموک زنده ۲۳ بررسی قراردادی)، `PT-FIX-REPORT-V11.7.3.md` (گزارش بند ۹ برای هر `PT-xx`)، `RELEASE-MANIFEST-V1173.json`، شواهد `TEST-V1173.txt` / `SMOKE-V1173-PT.txt` / `VERIFY-V1173.txt`.
  - **نسخه:** `apps/worker/src/version.ts`، `apps/web/src/lib/version.ts`، `package.json` → `11.7.3` و `node scripts/sync-version.mjs` روی `sw.js`، manifestهای Chrome/Edge/Firefox و `apps/android/app/build.gradle.kts` (versionCode `110703`)؛ همگام‌سازی fallback در `apps/web/src/lib/mobile-bridge.ts` و `apps/worker/src/routes/mobile.ts`.
- **شرح فنی و دلیل تغییر:** هر ۱۳ یافته با همان «دلیل ریشه‌ای» گزارش رفع شد، نه با patch سطحی: یک سرویس سرمایه برای همه موتورها (`PT-01`)، بازبینی سمت سرور به‌جای اعتماد به کلاینت (`PT-02`)، یک قرارداد rule/readiness برای همه مسیرها (`PT-03`..`PT-05`)، یک مرز اعتبارسنجی داده با گزارش provenance (`PT-06`)، چرخه‌حیات hash-محور اعتبارسنجی استراتژی (`PT-07`)، برچسب‌گذاری صادقانه عملکرد کپی + ثبت فرض ترتیب و هزینه (`PT-08`/`PT-09`)، قرارداد صریح fill/زمان‌بندی در بک‌تستر (`PT-10`/`PT-11`)، یک schema سفارش با بازبینی دوباره هنگام fill (`PT-12`) و اعتبارسنجی اتمی سطح-فیلد (`PT-13`). در همه موارد، شکست **ماشین‌خوان** (`code` + `fieldErrors`/`violations`/`blockedEngines`) و در UI قابل نمایش است؛ هیچ hard limit حذف و هیچ شکست تستی پنهان نشد.
- **تست‌ها و خروجی بیلد اجراشده (Node `v22.23.5`، npm `10.9.9`، Wrangler `4.169.1`، Vitest `4.1.12`):**
  - `npx wrangler d1 migrations apply dollarino-db --local`: **۶۰/۶۰** اسکریپت (`0001`–`0060`) با `MIGRATIONS_EXIT=0` از D1 خالی.
  - `npm run typecheck` (core + worker + web): **`EXIT_CODE=0`**.
  - `npm run build` (`version-guard.mjs` + core + `vite build`): **`EXIT_CODE=0`**؛ `node scripts/build-extensions.mjs` (Chrome/Edge/Firefox `v11.7.3`) و `node scripts/build-android.mjs --skip-web-build` (**۸۶** فایل وب در assets اندروید، `v11.7.3`): موفق.
  - `npm test`: **core `2 files / 30 tests` + web `2 files / 8 tests` + worker `49 files / 252 tests` — همه PASSED، `TEST_EXIT=0`** (جمعاً ۲۹۰ تست؛ ۷۴ تست اختصاصی `PT`).
  - **اسموک زنده:** `wrangler dev --local` روی `0.0.0.0:8787` + `python3 scripts/smoke-v1173-pt.py` → **`23/23`** (health/version `11.7.3`، افشای نسخه در ۴۰۴، ۴۰۱ بدون توکن، ثبت‌نام → پذیرش ریسک → داشبورد `no-store`، `PT-05` readiness و ۴۰۰ `MY_AI_UNTRAINED` با `selectedButNotReady=true`، `PT-13` ۴۲۲ با `fieldErrors=['maxOpenPositions']` و سپس ۲۰۰ با `networks=['solana','bsc','arbitrum']`، `PT-12` ۴۰۰ با `code=SL_CROSSES_TP1` و `schemaVersion=2.0.0-pt12`، `PT-06` `source=BITUNIX valid=60` و ۴۰۰ برای تایم‌فریم نامعتبر، `PT-07` چرخه `DRAFT → VALIDATED (۵۰۰ کندل واقعی) → activate ۲۰۰ → ویرایش → ۴۰۹ STRATEGY_CODE_CHANGED → گزارش کهنه در فهرست نشان داده نمی‌شود`، `PT-08/09` `OK_UNVERIFIED` با `isHistoricalPerformance=false`).
  - `node scripts/version-guard.mjs`: **`✓ All surfaces on 11.7.3`**.
- **چک‌لیست برای تب تست (QA):**
  - `PT-01`: رشته‌گام بند ۵ گزارش (cap=10 و order=20) روی PAPER + سناریوی all-five هم‌زمان + لغو/خطا (آزادسازی دقیقاً یک‌بار) + restart.
  - `PT-02`: همان payload `QA_UNSAFE` و دست‌کاری price/score؛ stale quote، آدرس/chain غلط، unknown safety؛ اطمینان از نبود معامله/کسر/رزرو در حالت رد.
  - `PT-03`/`PT-04`: مجموعه عبارات فارسی/انگلیسی جهت + نفی و تناقض؛ درصد SL/TP روی چند ATR مختلف؛ نمایش `riskMode` در UI.
  - `PT-05`: فعال‌سازی MyAI آموزش‌ندیده از هر سه مسیر (API، انتخابگر موتور، تلگرام) باید ۴۰۰ با `blockedReasonFa` بدهد و `my_ai_requested=1` بماند؛ پس از آموزش/شفاف‌سازی باید فعال شود.
  - `PT-06`: چند نماد/تایم‌فریم/provider، کندل بسته و باز، fallback و «همه providerها down» (`source:'NONE'` و صفر کندل)؛ نمایش `dataQuality` در ترمینال و رادار.
  - `PT-07`: پنج نمونه فعلی + نمونه‌های syntax/NaN/unsupported؛ draft ذخیره ولی activate مسدود؛ ویرایش پس از اعتبارسنجی → `DRAFT` و `409`.
  - `PT-08`/`PT-09`: کیف‌پول بدون تاریخچه → `INSUFFICIENT_HISTORY`؛ کیف‌پول unverified → `OK_UNVERIFIED` و `isHistoricalPerformance=false`؛ دو مسیر با extrema یکسان و ترتیب معکوس؛ نمایش هزینه ۲٫۶٪ و فرض ترتیب در UI.
  - `PT-10`/`PT-11`: fixture گپ نامساعد/مساعد، گپ روی TP، توقف بازار، و مسیر equity پیش از ورود.
  - `PT-12`: symbol جعلی، `TP2<TP1` در LONG و SHORT، قیمت صفر/منفی/NaN، rounding مرزی، و تغییر بازار بین queue و fill؛ `PATCH /positions/:id/tpsl`.
  - `PT-13`: هر فیلد خارج از محدوده/غیرعدد → ۴۲۲ با `fieldErrors` و **عدم نوشتن** بقیه فیلدها؛ فیلد حذف‌شده مقدار قبلی را نگه دارد؛ UI دیگر clamp نکند.
- **چک‌لیست برای تب امنیت و انتقال به گیت‌هاب (Security / Drive->GitHub):**
  - بسته‌ها بدون secret: `.dev.vars` از همه ZIPها مستثنی است (فقط `.dev.vars.example` با placeholder)؛ `node_modules`، `.wrangler` و `apps/web/dist` نیز مستثنی‌اند.
  - `ALLOW_LIVE_TRADING='false'` در همه محیط‌های تست؛ اسموک زنده فقط در PAPER.
  - مهاجرت `0060` پیش از deploy روی D1 مقصد اعمال شود (۶۰ اسکریپت، ترتیبی).
  - چون workspace مخزن git نیست، ارجاع تغییرات با «فایل + تابع + نسخه `V11.7.3`» است؛ پیشنهاد تگ `v11.7.3-pt` پس از commit توسط maintainer.
  - `sha256` بسته‌ها در `RELEASE-MANIFEST-V1173.json` ثبت شد.
- **وضعیت همگام‌سازی گوگل درایو:** بسته‌های `V11.7.3` (سورس کامل، پروژه اندروید، بسته شواهد PT و سه اکستنشن) در `/home/user/exports` ساخته و در پوشه `01 — Latest Version` آپلود شدند؛ فایل‌های `V11.7.2/QA-005` با یادداشت redirect به نسخه جاری علامت‌گذاری شدند.

### [DEV-007] 2026-11-29 | سخت‌گیرانه‌کردن کامل قرارداد `D19` (۲۰فیلدی + Abort/Review-Lock)، رفع بریدگی AI Orb و ارتقای Touch Targetهای `D12`، و اجرای مجدد بخش ۷ (`236/236`) روی Node 22 + Wrangler 4.169.1
- **نوع تغییر:** Security / Contract-Hardening / UI-Responsive / Regression Tests / Docs
- **فایل‌های تغییریافته و اضافه‌شده (سورس و تنظیمات):**
  - `apps/worker/src/routes/trading.ts` — افزودن مقادیر پیش‌فرض قراردادی کارمزد و اسلیپیج (`0.05%` هر سمت / `1.5%` پیش‌فرض `maxSlippagePct`)، ارتقای `computeLockedSetupHash` به پوشش کامل **۲۰ فیلد قراردادی** (افزودن صریح `entryFeeRatePct`, `exitFeeRatePct`, `serviceFeePct`, `maxSlippagePct`, `previewVersion`, `marketType`, `marginPct`, و کلیه اجزای TP/SL/Margin/Mode/Timestamp)، صدور شناسه یکتای `previewVersion` و فیلدهای تفکیکی کارمزد/اسلیپیج در `/orders/preview` و `/scanner`، کنترل‌های `409` صریح در `/signals/execute` برای `feeRateMismatch`، `maxSlippagePct` و `staleConsentReviewId`، و پشتیبانی `ManualOrderRequestBody.maxSlippagePct` (`D19`).
  - `apps/web/src/components/ConfirmTradeSheet.tsx`، `apps/web/src/pages/RadarLabPage.tsx`، `apps/web/src/pages/TerminalPage.tsx` — تطابق سخت‌گیرانه async پیش‌نمایش با **`AbortController`** (و پاکسازی هنگام unmount)، رفرنس‌های `activeReviewIdRef` / `previewSeqRef` برای جلوگیری از تداخل پاسخ‌های دیررس، اتصال رضایت سیگنال قدیمی به **`staleConsentReviewId`** یکتا به جای فلگ عمومی (`consentMatchesReview`)، انتقال دقیق `previewVersion`/`feeRate`/`maxSlippagePct` به شیت تایید و اجرا، اسکرول‌پذیری مطمئن بدنه مودال در صفحه‌های کوتاه (`844×390` و `390×460`) همراه دکمه‌های `44px` (`Confirm`/`Cancel`)، و ارتقای چیپ‌های انتخاب نماد و تب `Futures/Spot` در ترمینال به حداقل ارتفاع `28px` (`D19` + `D12`).
  - `apps/web/src/index.css`، `apps/web/src/components/FloatingAiChat.tsx` — رفع کامل بریدگی و ناپایداری کلیک روی Floating AI Orb در حالت docked (`--dock: 6px`/`5px`، توقف انیمیشن `dzFloat` در حالت `.dz-orb.docked .dz-wrap` با `scale(0.92)` و ارتقای حداقل اندازه `--size` در ارتفاع `<=500px` به `44px` تا اندازه واقعی روی صفحه همیشه `>=40px` بماند و ۱۰۰٪ داخل viewport جای گیرد)، هماهنگ‌سازی `clampOrbY`/`currentOrbSize`، افزودن `aria-label="Minimize to orb"`، و تنظیم `max-height` شیت چت AI برای نمایش کامل دکمه ارسال در `390×460` (`D12`).
  - `apps/web/src/components/{Layout,ProDropdown,PromoBannerCarousel}.tsx`، `apps/web/src/components/tv/TvSuperChart.tsx`، `apps/web/src/pages/{Overview,Markets,Portfolio,RadarLab}Page.tsx` — ارتقای ناحیه لمس کنترل‌های زیر `28px` کشف‌شده در ممیزی Playwright (`min-h-[28px]` تا `min-h-[32px]` و `30×30px` روی دکمه‌های ستاره `MarketsPage`، ابزارهای رسم و تایم‌فریم‌های `TvSuperChart`، لینک‌های فوتر سایدبار و پیل موجودی `Layout`، سوئیچرهای `Demo/Trust Live` و دکمه‌های موتور `OverviewPage`، سوئیچ `SlidingSwitch` در `ProDropdown`، نقاط ناوبری `PromoBannerCarousel`، سوئیچ `PortfolioPage` و `topMovers` در `RadarLabPage`) (`D12`).
  - `apps/worker/src/__tests__/qa004-d19-lock.test.ts`، `apps/web/src/__tests__/qa004-d16-d19-react.test.tsx` — افزودن تست جدید Miniflare 5 برای رد دست‌کاری `previewVersion`/`feeRate`/`maxSlippagePct` و تست جدید React RTL برای لغو `AbortController`، جداسازی `staleConsentReviewId` per-review، retry و اجرای نهایی در `RadarLabPage` (`D19`).
  - `RELEASE-MANIFEST-QA005.json`، `QA-005-RESPONSE.md` — مانیفست جدید تفکیک سورس از بسته‌های تولیدی و گزارش رسمی پاسخ QA-005 (`D14`).
- **تست‌ها و خروجی بیلد/ممیزی پس از آخرین ویرایش سورس (Node `v22.23.5`، npm `10.9.9`، Wrangler `4.169.1`، Miniflare `5.20261127.1-beta`):**
  - `npm audit --omit=dev` و `npm audit` (کامل): هر دو **`found 0 vulnerabilities`** (`D13`).
  - `npm run typecheck` (`core` + `worker` + `web`): **`EXIT_CODE=0`** (`0` خطا).
  - `npm run build` (`version-guard.mjs` `14/14` روی `11.7.2` + `core` + `vite build` `1699` ماژول): **`EXIT_CODE=0`**.
  - `npm run build:android` (`86` فایل وب در `apps/android/app/src/main/assets/public`) و `node scripts/build-extensions.mjs` (۳ اکستنشن Chrome/Edge/Firefox `v11.7.2`): **`EXIT_CODE=0`**.
  - `npm test`: **`47/47` فایل تست و `236/236` تست PASSED (`0 failed`, `0 skipped`, `EXIT_CODE=0`)** شامل `@dollarino/core` (`1/1`, `20/20`)، `@dollarino/web` (`2/2`, `8/8`) و `@dollarino/worker` (`44/44`, `208/208`).
  - **اجرای زنده `wrangler dev --local` (`4.169.1`) با `59/59` D1 migration و E2E مرورگر Playwright (`Chromium 159.0.8154.6`):**
    - `D19` HTTP live: `4/4` کنترل پاس (`previewVersion` متمایز از `scannerVersion`, رد `previewVersion` قدیمی با `409`, رد `feeRateMismatch` با `409`, رد `maxSlippagePct` دستکاری‌شده با `409`) و چرخه کامل `PAPER` open + close.
    - `D16` reload E2E (`1440×900`): `2×2` پس از `page.reload()` با موفقیت بازیابی شد (`passed: true`, `canvasCountAfterReload: 28`).
    - ماتریس `D12` (`5 viewports × 6 views = 30 rows`): `anyOverflow = 0`، `anyClipped = 0` (با جداسازی کشوی بسته `[aria-hidden="true"]` و تیکر متحرک `[data-testid="live-ticker-bar"]`)، `allOrbsFullyInside = true` در هر ۳۰/۳۰ حالت؛ کلیک واقعی لمسی/موس روی AI orb در حالت docked در `360×780` (`40×40`)، `390×460` (`40×40`) و `1440×900` (`53×53`) در ۳/۳ مورد پنل چت و دکمه ارسال را داخل کادر باز کرد؛ اسکرول مودال `ConfirmTradeSheet` در شبیه‌سازی کیبورد نرم (`390×460`) و افقی (`844×390`) دکمه‌های `44px` را کامل قابل لمس نشان داد.
- **محدودیت‌های شفاف باقی‌مانده:**
  - `D14`: فقدان `.git` و دسترسی push گیت‌هاب در sandbox؛ بسته‌بندی کامل + `RELEASE-MANIFEST-QA005.json` جهت commit/tag و deploy توسط مسئول مجاز مخزن آماده شده است.
  - `D12`: آزمون دستگاه فیزیکی واقعی iOS/Android و کیبورد نرم واقعی سیستم‌عامل موبایل در Linux Headless Chromium ممکن نیست (شبیه‌سازی ارتفاع `390×460` به‌عنوان پروکسی ارتفاع محدود مستند شده است)؛ همچنین چند کنترل ثانویه زیر `28px` باقیمانده (`2×..50×` `36×27px`، `Set` `37×25px` و نوار داخلی ویجت چارت) در `QA-005-RESPONSE.md` صادقانه لیست شده‌اند.

### [DEV-006] 2026-11-29 | تکمیل موارد باقی‌مانده QA-004 (`D19`، `D16`، `D13`، `D14`، `D12`) و پذیرش بومی محیط اجرا (بخش ۷) روی Node 22 + Wrangler 4.169.1 / Miniflare 5
- **نوع تغییر:** Security / Bugfix / State-Sync / Toolchain / Responsive UI / Regression Tests / Docs
- **فایل‌های تغییریافته و اضافه‌شده (سورس و تنظیمات):**
  - `.nvmrc`، `package.json`، `.github/workflows/deploy.yml`، `.github/workflows/android-apk.yml`، `package-lock.json` — استانداردسازی محیط اجرا و CI روی Node `>=22.12.0` (`22`) و `npm >=10.0.0`، و ارتقای `wrangler@^4.169.1` (به همراه `miniflare@5.20261127.1-beta`, `undici@7.30.2`, `ws@8.21.0`, `sharp@0.35.5`, `esbuild@0.28.2`)؛ نتیجه `npm audit` کامل و `npm audit --omit=dev` هر دو به **۰ هشدار آسیب‌پذیری** رسید (`D13`).
  - `apps/worker/package.json`، `apps/worker/src/__tests__/helpers/miniflare.ts` و ۴۳ فایل تست در `apps/worker/src/__tests__/*` — ساخت `createTestMiniflare` سازگار با Miniflare 5 (`5.20261127.1-beta`) و مهاجرت کل ۴۳ سوئیت کارگر برای اجرای کامل بدون fallback ابزار قدیمی (بخش ۷).
  - `apps/worker/src/routes/trading.ts`، `apps/worker/src/engine/executor.ts` — پوشش کامل ۱۶ فیلد قراردادی در `computeLockedSetupHash` (شامل `TP2`، `TP3`، `mode`، `marginUsd`، `feeRate`، `slippage`، `setupTimestamp` و ...)؛ بازبینی `marginUsdMismatch` و `feesMismatch` در `/signals/execute`؛ بازگرداندن `previewVersion`/`marginUsd`/`feeBreakdown` در `/orders/preview`؛ تکمیل `SELECT *` روی `bot_configs` و fallbackهای امن `Number.isFinite` در `rowToBotConfig` (`D19`).
  - `apps/web/src/components/ConfirmTradeSheet.tsx`، `apps/web/src/pages/RadarLabPage.tsx` — اتصال پاسخ async پیش‌نمایش به `reviewId` منحصربه‌فرد برای جلوگیری از بازنویسی setup جدید توسط پاسخ دیررس؛ قفل دکمه تایید در حالت `loadingPreview` یا خطای preview؛ و قراردادی‌کردن `staleConsentAccepted` برای سیگنال‌های قدیمیِ معتبر (`D19`).
  - `apps/web/src/lib/multichart-state.ts`، `apps/web/src/components/tv/MultiChartGrid.tsx`، `apps/web/src/pages/TerminalPage.tsx`، `apps/web/src/App.tsx` — بازگردانی اتمیک `activePaneId` + نماد + تایم‌فریم اصلی هنگام mount/reload، افزودن `pendingInternalSyncRef` برای رفع race hydration و سخت‌گیری `sanitizeSymbol` (`/^[A-Z0-9]{3,24}$/`) (`D16`).
  - `apps/web/src/index.css`، `apps/web/src/components/Layout.tsx` — رفع دو نقص واقعی مشاهده‌شده در بازبینی بصری ماتریس ریسپانسیو (`D12`): (۱) مخفی‌سازی داک پایین موبایل (`.liquid-shell`) در ارتفاع کم (`@media (max-height: 500px)`) هنگام نمای افقی (`844x390`) و بازبودن کیبورد نرم (`390x460`) برای جلوگیری از پوشاندن ابزارهای چارت و فرم‌ها؛ (۲) اصلاح چیدمان ریسپانسیو هدر در بازه `640px–1023px` جهت جلوگیری از بیرون‌زدگی دکمه‌های `Wallet`، موجودی و `Start Bot` در لبه راست صفحه، و افزایش حداقل ارتفاع دکمه‌های هدر/سوییچر به `28–32px`.
  - `apps/worker/src/__tests__/qa004-d19-lock.test.ts`، `apps/web/src/__tests__/qa004-d16-d19-react.test.tsx`، `apps/web/package.json` — افزودن سوئیت تست `D19` (۳ تست worker روی Miniflare 5) و `D16`/`D19` React RTL (`jsdom` + `@testing-library/react`، ۴ تست).
  - `RELEASE-MANIFEST-QA004.json` — ثبت مانیفست رسمی تفکیک تغییرات سورس از خروجی‌های تولیدی بسته‌بندی برای تحویل شفاف به مسئول انتشار مخزن (`D14`).
- **تست‌ها و پذیرش بومی بخش ۷ (اجراشده پس از آخرین ویرایش سورس روی Node `v22.23.5`، npm `10.9.9`، Wrangler `4.169.1`، Miniflare `5.20261127.1-beta`):**
  - `npm ci --no-audit --no-fund`: موفق (`added 295 packages`, `EXIT_CODE=0`).
  - `npm audit --omit=dev` و `npm audit` (کامل): هر دو **`found 0 vulnerabilities`**.
  - `npm run typecheck` (`core`, `worker`, `web`): موفق (`EXIT_CODE=0`, `0` خطا).
  - `npm run build` (`version-guard.mjs` `14/14` روی `11.7.2` + `core` + `vite build` `1699` ماژول): موفق (`EXIT_CODE=0`).
  - `npm test`: **`47/47` فایل تست و `234/234` تست PASSED (`0 failed`, `0 skipped`, `NPM_TEST_EXIT_CODE=0`)** شامل `@dollarino/core` (`1/1`, `20/20`), `@dollarino/web` (`2/2`, `7/7`), `@dollarino/worker` (`44/44`, `207/207`).
  - **مهاجرت و Staging محلی Wrangler `4.169.1` (`--local`):** اعمال کامل همه `59` اسکریپت D1 (`0001`–`0059`, `MIGRATIONS_EXIT=0`)؛ اجرای زنده `wrangler dev --local` روی `0.0.0.0:8787` و پاس کردن ۱۰/۱۰ گام HTTP Smoke امنیتی/مالی PAPER (`health`, `401`/`403` admin guards, ثبت‌نام -> تکمیل پروفایل -> پذیرش ریسک, `dashboard` با `no-store`, preview، رد دست‌کاری `TP2` با `409 SETUP_CHANGED_CONFIRM_REQUIRED`، رد `allowStale` بدون رضایت با `409 STALE_SIGNAL_REVALIDATION_REQUIRED`، اجرای معتبر PAPER، بستن موقعیت با کارمزد سرویس `0%` `D22`).
  - **E2E مرورگر واقعی Playwright (`Chromium 159.0.8154.6`):** تایید `D16` پس از `page.reload()` کامل (`2×2` روی کاشی `p2` `ETHUSDT 1h` فعال، همگام با هدر و تیکت، بدون تغییر `BTCUSDT 15m` در `p1`، `pageErrors=0`)؛ تایید ماتریس `D12` در ۳۵ سناریو across ۵ viewport (`360x800`, `390x844`, `844x390` landscape, `390x460` soft-kb, `1440x900` desktop) روی صفحات landing/auth/overview/terminal/markets/radar/confirm-sheet/copy/portfolio/services و منوی کشویی با `overflowPx=0`, `pageErrors=0`, `consoleErrors=0` و بازبینی بصری تصاویر (`QA-004-RESPONSE.md` شامل جزئیات ماتریس، SHA256 بسته‌ها و شناسه‌های Drive است).
  - `npm run build:android` و `node scripts/build-extensions.mjs`: موفق (`86` فایل وب در `apps/android/app/src/main/assets/public`, ۳ بسته اکستنشن Chrome/Edge/Firefox `v11.7.2`).
- **محدودیت‌های شفاف باقی‌مانده:**
  - `D14`: محیط توسعه فاقد `.git` و دسترسی push مستقیم به GitHub است؛ بنابراین بسته‌بندی کامل سورس، مانیفست تفکیک سورس از artifacts بسته‌بندی (`RELEASE-MANIFEST-QA004.json`) و آرشیو درایو برای تحویل مستقیم به مسئول انتشار مخزن آماده شده‌اند (جهت commit/tag روی `main`).
  - `D12`: آزمون دستگاه فیزیکی iOS Safari و Android WebView به دلیل نبود سخت‌افزار فیزیکی در محیط sandbox اجرا نشده است (تمامی ابعاد و وضعیت‌ها با Chromium 159 و viewportهای ۵گانه شبیه‌سازی و به‌صورت بصری بازبینی شدند).

### [DEV-005] 2026-11-29 | تکمیل رفع تمامی یافته‌های QA-003 (D01, D12, D13, D14, D16, D17, D19, D21, D22, D23)، همگام‌سازی GitHub CI و تست جامع رگرسیون
- **نوع تغییر:** Security / Bugfix / Toolchain / Accounting / UI-UX / Tests / Docs
- **فایل‌های تغییریافته و اضافه‌شده در Core، Worker و تنظیمات:**
  - `package.json`، `apps/web/package.json`، `apps/worker/package.json`، `package-lock.json` — ارتقای `vite@^8.4.0`، `@vitejs/plugin-react@^6.3.0` و `vitest@^4.1.12`، افزودن اسکریپت `test` به `@dollarino/web` و اتصال به `npm test` ریشه (`D13`)؛ حفظ `wrangler@4.86.0` در `devDependencies` به‌علت الزام Node `>=22.12` در `wrangler >=4.114` (پکیج‌های تولیدی `npm audit --omit=dev` = ۰ آسیب‌پذیری).
  - `vitest.config.base.mts`، `apps/*/vitest.config.mts`، `scripts/{run-tests.mjs,cf-step.sh}`، `.github/workflows/{deploy,android-apk}.yml`، `.gitignore`، `proguard-rules.pro`، `DollarinoWebViewClient.java` — همگام‌سازی کامل با ساختار CI/Android/Vitest کامیت `f611ecab` گیت‌هاب (`D14`).
  - `apps/worker/src/env.ts`، `apps/worker/src/auth.ts`، `apps/worker/src/routes/admin.ts` — افزودن `AuthUser.totpEnabled`، اعمال middleware اجباری `ADMIN_2FA_REQUIRED` روی تمام `/api/admin/*`، و مسدودکردن `POST /api/auth/2fa/disable` برای `owner`/`admin` با `403 ADMIN_2FA_MANDATORY` (`D01`).
  - `apps/worker/src/routes/my-ai.ts` — بهبود Regex عبارات فارسی پیوسته و بدون فاصله (`فریم5دقیقه`، `تایمفریم1h`، `اهرم50`، پشتیبانی املای `اسکلپ`/`اسکالپ`)، تولید راهنمای شفاف برای پیام‌های مبهم و برگرداندن `riskWarnings` در `/api/my-ai/chat` (`D17`).
  - `apps/worker/src/services/portfolio-accounting.ts`، `apps/worker/src/routes/trading.ts` — اصلاح خطای محاسبه بازده پس از ریست مکرر کیف‌پول دمو (`useCashflowAdjustedPaperBaseline`، ثبت دلتای `DEMO_RESET`/`DEMO_BALANCE_SET`، هم‌سویی کامل `stats.totalDeposited`/`allTimePct` با `portfolioBreakdown`) (`D23`)؛ تفکیک شفاف کارمزد سرویس `0%` در برابر کارمزد شبیه‌سازی‌شده اجرای صرافی `0.05%/side` در `POST /orders/preview` و `closedTrades[].feeBreakdown` (`D22`)؛ افزودن `setupTimestamp`/`signalAgeSec`/`setupHash`/`scannerVersion`/`setupPreview` به `/scanner` و محافظ‌های `409` (`SETUP_CHANGED_CONFIRM_REQUIRED`، `STALE_SIGNAL_INVALIDATED`، `STALE_SIGNAL_REVALIDATION_REQUIRED`) در `POST /signals/execute` (`D19`).
  - `apps/worker/src/__tests__/qa003-fixes.test.ts` و ۱۸ فایل تست `/api/admin/*` قبلی — افزودن سوئیت تست کامل `D01`، `D17`، `D19`، `D22`، `D23` و تنظیم `totp_enabled = 1` در seed مدیر/مالک تست‌های قدیمی متناسب با سیاست امنیتی `D01`.
- **فایل‌های تغییریافته و اضافه‌شده در Frontend (`apps/web`) و مستندات:**
  - `apps/web/vite.config.ts` — تبدیل `manualChunks` به تابع سازگار با Vite 8 / Rolldown (`D13`).
  - `apps/web/src/App.tsx`، `apps/web/src/pages/ServicesPage.tsx` — قفل دائمی 2FA مدیران در UI و هدایت تب `admin` بدون 2FA به گیت راه‌اندازی امنیت (`D01`).
  - `apps/web/src/lib/types.ts`، `apps/web/src/components/ConfirmTradeSheet.tsx`، `apps/web/src/pages/{RadarLabPage,TerminalPage,PortfolioPage}.tsx` — اصلاح Regex `Stop:` در `RadarLabPage.tsx`، دریافت preview و تفکیک کارمزدها، نمایش برچسب دقیق سن کندل و تایید مجدد سیگنال قدیمی (`D19`، `D22`)، و نمایش دقیق کارمزد تفکیکی در تاریخچه بسته پورتفوی (`D22`).
  - `apps/web/src/lib/time-ranges.ts`، `apps/web/src/components/tv/TvSuperChart.tsx`، `apps/web/src/pages/PortfolioPage.tsx` — محاسبه دقیق `YTD` از `00:00 UTC` اول ژانویه، هشدار کمبود تاریخچه چارت (`insufficientHistory`) و یکنواخت‌سازی صعودی تایم‌استمپ نمودار پورتفوی (`D21`).
  - `apps/web/src/lib/multichart-state.ts`، `apps/web/src/components/tv/MultiChartGrid.tsx`، `apps/web/src/pages/TerminalPage.tsx` — نگهداری مستقل تایم‌فریم هر کاشی هنگام جابه‌جایی/انتخاب نماد همراه با ذخیره وضعیت در `localStorage` (`D16`).
  - `apps/web/src/pages/MarketsPage.tsx` — ایمن‌سازی `.toUpperCase()` برای `liveIrtSource` و `exchangeSymbol` (کشف‌شده در تست Playwright).
  - `apps/web/src/__tests__/qa003-web-logic.test.ts` — افزودن تست‌های واحد `D16` و `D21`.
  - `QA-003-RESPONSE.md` — نگارش گزارش کامل پاسخ ۲۳گانه برای تیم QA و تیم انتشار.
- **تست‌ها و خروجی بیلد اجراشده:**
  - `node scripts/version-guard.mjs`: پاس (**۱۴/۱۴** چک روی `11.7.2`).
  - `npm run typecheck`: پاس (`0` خطا در هر ۳ پکیج).
  - `npm run build` / `npm run build:android` / `node scripts/build-extensions.mjs`: پاس (`1699` ماژول، `86` فایل اندروید، ۳ بسته اکستنشن `v11.7.2`).
  - `npm test`: پاس کامل — **`45/45` فایل تست (`227/227` تست)** (`20/20` در `core` + `3/3` در `web` + `204/204` در `worker`).
  - Playwright Chromium (`390x844`، `360x800`، `1440x900` across ۷ تب + گیت ادمین): `overflow = 0`، `pageErrors = 0`، تایید نمایش نسخه `11.7.2`.
  - `npm audit --omit=dev`: **`found 0 vulnerabilities`**.
- **چک‌لیست برای تب تست (QA):**
  - دیپلوی Worker جدید روی Cloudflare و تایید `/api/health` (`11.7.2`).
  - اجرای سناریوهای پذیرش روی Worker جدید برای `D01`، `D16`، `D17`، `D19`، `D21`، `D22`، `D23` و تایید نهایی روی دستگاه فیزیکی موبایل (`D12`).
- **چک‌لیست برای تب امنیت و انتقال به گیت‌هاب (Security / Drive->GitHub):**
  - همگام‌سازی فایل‌های پروژه از روی بسته نهایی v11.7.2 (دارای workflowهای `f611ecab` و بدون وابستگی dev پرریسک در production).
- **وضعیت همگام‌سازی گوگل درایو:** همگام‌سازی و آپلودشده روی پوشه `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`.

### [DEV-004] 2026-11-19 | رفع کامل یافته‌های QA-002 v1.3 (D01/D02 edge-cases, D08, D14, D15–D21) و بهبودهای تجربه کاربر تازه‌کار (FTU-01..FTU-09)
- **نوع تغییر:** Security / Bugfix / Engine / UX-Onboarding / Docs
- **فایل‌های تغییریافته در Backend (`apps/worker`) و `packages/core`:**
  - `packages/core/src/custom-strategy-engine.ts` — افزودن چک دقیق شناسه‌های تعریف‌نشده (`undefinedIdents`, `KNOWN_PINE_IDENTIFIERS`, `KNOWN_PINE_IDENT_PREFIXES`, پشتیبانی صحیح متغیرهای محلی توابع سطح بالا در `lookupVar`, و ردیابی شماره خط برای پیام خطای دقیق) (`D08`).
  - `packages/core/src/__tests__/core.test.ts` — افزودن تست رگرسیون رد شناسه‌های تعریف‌نشده و پذیرش پارامترهای توابع کاربر (`20/20` پاس).
  - `apps/worker/src/index.ts` — افزودن Middleware سراسری `/api/*` برای اعتبارسنجی JSON در درخواست‌های `POST`/`PUT`/`PATCH` و رد بدنه خراب/خالی/`null`/اسکالر/آرایه با پاسخ ساختاریافته `400 INVALID_JSON_BODY` (`D20`).
  - `apps/worker/src/auth.ts` — حذف `SESSION_JWT_SECRET` و `MASTER_ENCRYPTION_KEY` از بررسی `bootstrapSecret` در `/bootstrap-token/issue` و `/bootstrap-owner` (الزام استفاده از `ADMIN_BOOTSTRAP_SECRET` اختصاصی یا یک‌بارمصرف)، الزام رمز عبور ≥۱۰ کاراکتر در `/bootstrap-owner` و `/complete-admin-setup`، ست‌کردن `must_change_credentials = 1` پس از بوت‌استرپ تا فعال‌سازی اجباری 2FA قبل از دسترسی به مسیرهای `/api/admin/*`، و افزودن مسیرهای `/api/auth/2fa/status` و `/api/auth/2fa/enable` به `SETUP_BYPASS_PATHS` (`D01`/`D14`).
  - `apps/worker/src/exchanges/markets.ts` و `apps/worker/src/exchanges/paper.ts` — افزودن و اعمال سراسری `sanitizeCandlesOHLC` (حذف کندل‌های نامعتبر/غیرمثبت، مرتب‌سازی صعودی و یکتاسازی زمان، و اصلاح سقف و کف OHLC حول open/close) (`D15`).
  - `apps/worker/src/routes/trading.ts` — سخت‌گیرانه‌کردن `validateAndPrepareManualOrder` (regex نماد + تطبیق وجود در بازار، کران `0.1..100` برای `marginPct`، پذیرش انحصاری `ISOLATED`/`CROSS`، بازه منطقی `0.1x..10x` قیمت بازار در سفارش `LIMIT`، کنترل رقم اعشار/tick، ترتیب اکید `TP1 < TP2 < TP3` و `LIMIT` از طریق `evaluateRiskGates`) (`D02`)؛ اعتبارسنجی `ALLOWED_KLINE_TIMEFRAMES` و نام نماد با `400`/`404` در `/market/klines` و `/market/overview` (`D15`)؛ افزودن فیلدهای `signalDirection`، `signalLeverage`، `signalConfidence` و `isStaleSetup` به `/scanner` (`D19`)؛ و ادغام غیروحشی `risk_profile_json` در `PATCH /config` برای حفظ `seenEngineGuides` (`FTU-03`).
  - `apps/worker/src/routes/my-ai.ts` — گسترش Regex استخراج جهت معاملات به عبارات چندکلمه‌ای فارسی و انگلیسی (`فقط معاملات لانگ باز کن`, `شورت نگیر`) (`D17`).
  - `apps/worker/src/ai/assistant.ts` — افزودن پاسخ زمینه‌محور بر اساس تب فعال و موجودی واقعی کاربر برای سؤالات راهنمای تازه‌واردان/صفحه اول (`FTU-04`).
  - `apps/worker/src/__tests__/{clean-admin-bootstrap,v10-upgrade,qa002-fixes-verification}.test.ts` — همگام‌سازی تست‌های بوت‌استرپ با جریان سخت‌گیرانه `ADMIN_BOOTSTRAP_SECRET` + 2FA و افزودن تست‌های جامع برای `D01`، `D02` (edge-caseها)، `D15`، `D17`، `D20` و `FTU-03`.
- **فایل‌های تغییریافته در Frontend (`apps/web`) و مستندات:**
  - `apps/web/src/components/tv/MultiChartGrid.tsx` — رفع هم‌پوشانی کاشی‌های چندنموداری با پیگیری `activePaneId`؛ انتخاب کاشی دوم (`ETHUSDT`) دیگر کاشی اول (`BTCUSDT`) را بازنویسی نمی‌کند (`D16`).
  - `apps/web/src/lib/types.ts`, `apps/web/src/components/FloatingAiChat.tsx`, `apps/web/src/pages/TerminalPage.tsx` — انتقال کامل `leverage`، `autoOpenChart` و تغییر خودکار به حالت `PRICE` همراه با حفظ سطوح هنگام سوئیچ نماد و نمایش بنر/خطوط چارت در حالت ساده (`D18`) + دکمه «پیشنهاد هوشمند AI» و شفاف‌سازی کارمزد ۳٪ سود واقعی و دمو (`FTU-07`).
  - `apps/web/src/pages/RadarLabPage.tsx` — نمایش `signalDirection`/`signalConfidence` واقعی اسکنر و هدایت کلیک «اجرای سیگنال / Execute Setup» به پنجره بازبینی `ConfirmTradeSheet` پیش از ثبت (`D19`).
  - `apps/web/src/components/tv/TvSuperChart.tsx` — سوئیچ هوشمند بازه‌های زمانی (`1D`/`5D`/`1M`/`3M`/`6M`/`YTD`/`1Y`/`5Y`/`All`) متناسب با تایم‌فریم و کندل‌های واقعی (`D21`)، ترکیب تصویر SVG رسم‌ها روی PNG اسکرین‌شات چارت، و رندر حالت Fullscreen درون `createPortal(..., document.body)`.
  - `apps/web/src/components/{OnboardingAcademyModal,TrustWalletConnectInline}.tsx`, `apps/web/src/pages/{OverviewPage,PortfolioPage,LandingPage}.tsx`, `apps/web/src/index.css` — افزودن «شروع سریع با دمو ($10K)» در آکادمی و کارت راهنمای ۳۰ ثانیه‌ای + دکمه «تنظیم خودکار ایمن AI» در پیشخوان (`FTU-01`/`FTU-02`)، راهنمای اتصال QR/آدرس روی دسکتاپ بدون افزونه (`FTU-05`)، فیلتر زمانی واقعی و برچسب کارمزد در تاریخچه پورتفوی (`FTU-08`)، ایزوله‌سازی عددی `.font-num` (`FTU-09`) و اصلاح ادعای `820+` در `LandingPage.tsx`.
  - `README.md` — به‌روزرسانی مستندات بوت‌استرپ مالک (الزام رمز ≥۱۰ کاراکتر و تکمیل 2FA پیش از دسترسی به پنل ادمین).
- **تست‌ها و خروجی بیلد اجراشده (پس از آخرین ویرایش):**
  - `node scripts/version-guard.mjs`: پاس (**۱۴/۱۴** چک روی `11.7.2`).
  - `npm run typecheck`: پاس (`0` خطا در `@dollarino/core`، `@dollarino/worker`، `@dollarino/web`).
  - `npm run build`, `npm run build:android`, `node scripts/build-extensions.mjs`: پاس کامل (`1760` ماژول، `81` فایل اندروید، ۳ بسته اکستنشن `v11.7.2`).
  - `npm test`: پاس کامل — **`20/20`** در `@dollarino/core` + **`183/183`** در `@dollarino/worker` (**۳۸/۳۸ فایل تست پاس**).
  - `npm audit --omit=dev`: **`found 0 vulnerabilities`**.
- **وضعیت همگام‌سازی گوگل درایو:** همگام‌سازی کامل با پکیج‌های بازسازی‌شده در پوشه `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`.

### [DEV-003] 2026-11-29 | رفع کامل یافته‌های QA-001 (D01–D14)، مهاجرت 0059، تست‌های یکپارچه و ممیزی ریسپانسیو
- **نوع تغییر:** Security / Bugfix / Integrity / UI-Responsive / Docs
- **مهاجرت D1 جدید:**
  - `migrations/0059_qa_fixes_security_and_integrity.sql` — افزودن ستون‌های `users.token_version` (پیش‌فرض `1`)، `users.must_change_credentials`، جدول `revoked_tokens`، شاخص‌های ابطال JWT، و Trigger پایگاه‌داده (`trg_users_role_lock` و `trg_users_single_owner`) جهت جلوگیری از ارتقای نقش/تعدد Owner در سطح دیتابیس.
- **فایل‌های تغییریافته و اضافه‌شده در Backend (`apps/worker`) و `packages/core`:**
  - `apps/worker/src/env.ts` — افزودن `ADMIN_BOOTSTRAP_SECRET?: string`.
  - `apps/worker/src/crypto.ts` — افزودن `jti` به توکن‌های JWT در `signJwt` برای ابطال دقیق در Logout و چرخش کلید.
  - `apps/worker/src/auth.ts` — ابطال JWT در `/api/auth/logout` (ثبت `jti` در `revoked_tokens` و کش حافظه)، افزودن `POST /api/auth/logout-all`، پیاده‌سازی `tok_ver` در `signSessionJwt` و `requireAuth` و `/api/auth/session`، قفل کردن ویرایش `newPassword` در `PATCH /api/auth/profile` برای کاربران دارای رمز قبلی بدون `currentPassword` (و عدم ابطال نشست جاری هنگام ست‌کردن اولین رمز برای کاربران تلگرام/کیف‌پول)، الزام حداقل ۱۰ کاراکتر و پیچیدگی در `POST /api/auth/complete-admin-setup` همراه TOTP اجباری، و جایگزینی seed ناامن مالک با جریان `POST /api/auth/bootstrap-owner` (محافظت‌شده با `ADMIN_BOOTSTRAP_SECRET` یا دیتابیس بدون مالک و کد یک‌بارمصرف در جدول `owner_bootstrap_tokens`).
  - `apps/worker/src/index.ts` — چک `revoked_tokens` و `token_version` در مسیر Admin Maintenance Bypass و استفاده از `DOLLARINO_VERSION` در `/api/health`.
  - `apps/worker/src/routes/trading.ts` — اعتبارسنجی یکپارچه `validateAndPrepareManualOrder` برای سفارش‌های MARKET و LIMIT (SL/TP/اهرم، ریسک اسپات شورت و کران قیمت)، افزودن مسیر `POST /api/trading/orders/preview` بدون عارضه جانبی، و حل مشکل dust باقیمانده در `partial-close` با `EPSILON = 1e-12` و فرمول واحد سود خالص (`realized_pnl`).
  - `apps/worker/src/engine/executor.ts` — همگام‌سازی `manualConfirmed` در `RiskEngine`، اصلاح `closeChunk` با اپسیلون `1e-12` برای بستن کامل پوزیشن و ثبت دقیق `fees_paid` و `realized_pnl`.
  - `apps/worker/src/services/paper-wallet.ts` — رفع خطای گردشدن با افزایش دقت `ROUND(..., 4)` به `%.4f`.
  - `apps/worker/src/ai/assistant.ts` و `apps/worker/src/ai/providers.ts` — برچسب‌گذاری صریح پاسخ‌های Fallback داخلی با `provider: 'builtin'` و `isFallback: true` و جایگزینی `V11.9` با `V${DOLLARINO_VERSION}`.
  - `apps/worker/src/services/trustwallet-universe.ts` و `apps/worker/src/telegram/{formatter,handler}.ts` — همسان‌سازی رشته نسخه با `DOLLARINO_VERSION`.
  - `packages/core/src/types.ts`, `packages/core/src/risk-engine.ts`, `packages/core/src/custom-strategy-engine.ts` — افزودن `'builtin'` به `AIProviderId`، پشتیبانی از `manualConfirmed` برای احترام به اهرم تاییدشده کاربر (`D05`)، و اعتبارسنجی سینتکس سخت‌گیرانه Pine v5/v6 و Python بدون پذیرش ورودی خام نامعتبر (`D08`).
  - `apps/worker/src/__tests__/helpers/split-sql.ts` + اصلاح ۳۵ فایل تست در `apps/worker/src/__tests__/*.test.ts` (پشتیبانی از `CREATE TRIGGER ... BEGIN ...; END;` در مهاجرت `0059`) + افزودن تست‌های `qa002-fixes-verification.test.ts` و ۲ تست رگرسیون جدید در `packages/core/src/__tests__/core.test.ts`.
- **فایل‌های تغییریافته در Frontend (`apps/web`), Extension و Scripts:**
  - `apps/web/src/pages/TerminalPage.tsx` — استفاده از `maxSymbolLeverage`، افزودن پیش‌نمایش زنده Debounced از `/api/trading/orders/preview`، نرمال‌سازی عددی عدم توازن دفتر سفارش (`0..100`) و حذف عدم تطابق اهرم (`D05`/`D09`).
  - `apps/web/src/pages/OverviewPage.tsx` — رفع `undefined` روی شمارش معاملات باز (`D06`: اولویت `pb.openPositionsCount` با گارد `Number.isFinite`)، رفع بریدگی و چیدمان موبایل `360/400/726px` (`D12`: ردیف دکمه‌های CTA، گرید واکنش‌گرا `grid-cols-1 sm:grid-cols-3` در بخش ۳، ردیف جهت معاملات با `flex-wrap`، و هدر `flex-wrap` در تراز ۵ موتور).
  - `apps/web/src/components/SniperWorkbench.tsx` — اصلاح شکست `726px` هدر اسنایپر از `sm:flex-row` به `lg:flex-row lg:items-start` تا تیتر و شرح در عرض ۶۴۰–۱۰۲۳ پیکسل عرض کامل بگیرند (`D12`).
  - `apps/web/src/components/QuickWidgetsBar.tsx`, `TrustWalletTradePlaybook.tsx`, `FloatingAiChat.tsx`, `AdminSecuritySetupGate.tsx`, `OnboardingAcademyModal.tsx`, `App.tsx`, `LandingPage.tsx`, `ServicesPage.tsx` — نمایش هشدار واضح پاسخ AI داخلی (`isFallback`)، همسان‌سازی `APP_VERSION` (`11.7.2`)، گارد safe-access روی `data?.modes?.find`، پیش‌فرض `'MANUAL_CONFIRM'` در آکادمی، الزام رمز عبور ۱۰ کاراکتری ادمین و اصلاح `min-w` ویجت اکستنشن در موبایل.
  - `apps/extension/{manifest.json,manifests/manifest.{edge,firefox}.json,popup.html,sidepanel.html,README.md,app.js}` — همسان‌سازی `version_name = "11.7.2"` و `V11.7.2` در تمام سطوح و بازسازی زیپ‌های دانلودی Chrome/Edge/Firefox.
  - `scripts/{build-extensions,sync-version,version-guard}.mjs`, `README.md` — گسترش `version-guard.mjs` از ۹ به ۱۴ چک (شامل `version_name` و جلوگیری از بازگشت رشته `11.9`) و به‌روزرسانی مستندات نصب و bootstrap مالک.
- **تست‌ها و خروجی بیلد اجراشده (پس از آخرین ویرایش):**
  - `node scripts/version-guard.mjs`: پاس (**۱۴/۱۴** چک روی `11.7.2`).
  - `npm run typecheck`: پاس (`0` خطا در `@dollarino/core`، `@dollarino/worker`، `@dollarino/web`).
  - `npm run build`: پاس (`@dollarino/core` + `vite build` برای `1760` ماژول).
  - `npm run build:android`: پاس (همگام‌سازی کامل ۸۱ فایل بسته وب در `apps/android/app/src/main/assets/public/`).
  - `node scripts/build-extensions.mjs`: پاس (تولید زیپ‌های Chrome، Edge و Firefox نسخه `11.7.2`).
  - `npm test`: پاس کامل — **`19/19`** در `@dollarino/core` + **`182/182`** در `@dollarino/worker` (**۳۸/۳۸ فایل تست پاس**).
  - بازبینی مرورگر واقعی Chromium (Playwright) برای `D06` و `D12`: عرض‌های `360×800`، `400×727` و `726×900` در فارسی (RTL) و انگلیسی (LTR) و حالت‌های Pro/Simple/Landing با `scrollWidth === innerWidth` (`0` خطای overflow)، تغییر هدر اسنایپر در `726px` از ستون ۹۵ پیکسلی به `408px` (عرض کامل) و بدون هیچ `undefined` یا `NaN` در DOM.
  - `D13` (`npm audit`): در وابستگی‌های Production (`npm audit --omit=dev`) **صفر (`0`)** آسیب‌پذیری؛ در زنجیره devDependencies (`vitest`/`vite`/`wrangler`) ۱۳ مورد Dev-only وجود دارد که در بیلد تولید وارد نمی‌شود و ارتقای major آن‌ها در برنامه کنترل‌شده قرار دارد.
- **چک‌لیست برای تب تست (QA-002):**
  - فایل کامل گزارش پاسخ `QA-002-RESPONSE.md` در ریشه پروژه و گوگل درایو قرار داده شده است.
  - در سرور هدف/پروداکشن حتماً مهاجرت `0059_qa_fixes_security_and_integrity.sql` را اعمال کنید و `ADMIN_BOOTSTRAP_SECRET` را در Secrets تنظیم کنید.
  - سناریوهای `D01` تا `D14` را مطابق بخش ۳ سند `QA-002-RESPONSE.md` دوباره اجرا و تیک بزنید.
- **چک‌لیست برای تب امنیت و انتقال به گیت‌هاب (Security / Drive->GitHub):**
  - مهاجرت `0059` به لیست مهاجرت‌های D1 اضافه شود (`0001..0059`).
  - کلید `ADMIN_BOOTSTRAP_SECRET` فقط از طریق `wrangler secret put` در محیط واقعی تنظیم شود و هرگز داخل `.dev.vars` یا گیت کامیت نشود.
- **وضعیت همگام‌سازی گوگل درایو:** همگام‌سازی کامل با نسخه جدید پکیج کامل (`11.7.2`)، اپ اندروید (`11.7.2`)، ۳ زیپ اکستنشن (`v11.7.2`)، `DEV-WORKLOG.md` و `QA-002-RESPONSE.md` در پوشه `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`.

---

### [DEV-002] 2026-11-28 | ایجاد دفترچه ثابت گزارش کار توسعه (`DEV-WORKLOG.md`) برای هماهنگی تیم ۳ تبه
- **نوع تغییر:** Docs / Workflow
- **فایل‌های اضافه‌شده:**
  - `/home/user/Dollarino/DEV-WORKLOG.md` — ایجاد فایل ثابت ثبت تاریخچه تغییرات کد، تست، نکات امنیتی و همگام‌سازی گوگل درایو.
- **شرح فنی و دلیل تغییر:**
  - برقراری یک نقطه مرجع واحد بین تب توسعه، تب تست (QA) و تب انتقال گوگل درایو به گیت‌هاب و امنیت؛ از این پس هر تغییری در کد، اسکریپت، مهاجرت SQL، تنظیمات یا فایل‌های خروجی بلافاصله در بالای همین بخش ثبت و روی گوگل درایو همگام‌سازی می‌شود.
- **تست‌ها و خروجی بیلد اجراشده:**
  - تغییر صرفاً مستنداتی (`DEV-WORKLOG.md`) بدون دست‌کاری کد؛ وضعیت بیلد و تست خط مبنا (`DEV-001`) دست‌نخورده و سبز (`17/17` Core + `179/179` Worker).
- **چک‌لیست برای تب تست (QA):**
  - برای تست رگرسیون پایه از گزارش `[DEV-001]` و فایل `AUDIT-ROADMAP-AND-REPORT.md` استفاده کنید.
- **چک‌لیست برای تب امنیت و انتقال به گیت‌هاب (Security / Drive->GitHub):**
  - اضافه شدن `DEV-WORKLOG.md` به ریشه ریپو بدون هیچ Secret یا داده حساس.
- **وضعیت همگام‌سازی گوگل درایو:** آپلودشده به‌صورت فایل مستقل در پوشه `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`.

---

### [DEV-001] 2026-11-28 | خط مبنای تاییدشده پس از اتمام ممیزی ۱۰ بخشی و سخت‌سازی تولید (`V11.7.2`)
- **نوع تغییر:** Security / Bugfix / Build / Docs
- **فایل‌های تغییریافته و اضافه‌شده در بخش ۱۰ (آخرین سری تغییرات روی خط مبنای ۱–۹):**
  - `apps/worker/src/crypto.ts` — حذف Fallbackهای پیش‌فرض ناامن از `getAesKey`، `signJwt` و `verifyJwt` (الزام حداقل ۱۶ کاراکتر برای کلیدها؛ رفتار Fail-Closed) و افزودن `resolveCardHmacSecret`.
  - `apps/worker/src/services/account-verification.ts` — الزام وجود `SESSION_JWT_SECRET` (حداقل ۱۶ کاراکتر) در `hashOtpCode` و حذف نمک پیش‌فرض `'dollarino-otp-salt'`.
  - `apps/worker/src/index.ts` — افزودن `Cache-Control: no-store` خودکار روی پاسخ‌های خصوصی API و جایگزینی امضای کارت سود با `resolveCardHmacSecret`.
  - `apps/worker/src/routes/trading.ts`, `apps/worker/src/routes/copy-trade.ts`, `apps/worker/src/services/public-proof.ts`, `apps/worker/src/telegram/handler.ts` — حذف رشته fallback `'dollarino-card-hmac-secret'` و استفاده از `resolveCardHmacSecret`.
  - `apps/relay/lib/forward.mjs`, `apps/relay/server.mjs`, `apps/relay/api/relay.mjs` — افزودن `verifyRelaySecret` با `crypto.timingSafeEqual` و مسدودسازی Path Traversal (`..`، `%2e%2e`، `\`).
  - `apps/extension/app.js`, `apps/extension/sidepanel.js` — افزودن `isSafeApiUrl`، `isSafeExternalUrl` و سخت‌سازی `buildSimpleUrl` علیه پروتکل‌های غیرمجاز و `userinfo`؛ بازسازی ZIPهای دانلودی اکستنشن در `apps/web/public/downloads/`.
  - `apps/android/app/src/main/java/com/dollarino/app/SecureSessionStore.java` — سخت‌سازی `isSafeApiBase` با `android.net.Uri` (منع `userInfo`، فضاهای خالی و محدودسازی HTTP لوکال صرفاً به `BuildConfig.DEBUG`).
  - `apps/android/app/src/main/java/com/dollarino/app/NotificationChannels.java` — اعتبارسنجی scheme `dollarino` روی `deepLink` اعلان‌ها.
  - `apps/android/README.md` — اصلاح دستورالعمل بیلد و حذف ارجاع به workflow ناموجود؛ بازتولید ۸۱ فایل بسته آفلاین وب در `apps/android/app/src/main/assets/public/`.
  - `apps/web/public/_headers` — افزودن کش `immutable` برای `/assets/*` و کش ۳۰۰ ثانیه‌ای برای `/manifest.webmanifest` بدون ایجاد اختلال در iframe تلگرام و Sidepanel.
  - `scripts/sync-version.mjs`, `scripts/version-guard.mjs`, `scripts/deploy-production.sh` — پوشش مانیفست‌های Edge/Firefox و نسخه Gradle اندروید در همگام‌سازی و گارد نسخه؛ به‌روزرسانی اسکریپت استقرار برای `11.7.2` و مهاجرت‌های `0001..0058`.
  - `apps/worker/src/__tests__/section10-security-and-surfaces.test.ts` — افزودن ۴ تست یکپارچه برای رمزنگاری Fail-Closed، هدرهای امنیتی، گارد Relay و parity اندروید/اکستنشن.
  - `AUDIT-ROADMAP-AND-REPORT.md` — تکمیل و تایید بخش‌های ۱ تا ۱۰ (۳۸ نمای زنده دسکتاپ/موبایل + اکستنشن).
- **تست‌ها و خروجی بیلد اجراشده:**
  - `node scripts/version-guard.mjs`: پاس (`9/9` بررسی روی `11.7.2`).
  - `npm run typecheck`: پاس (`0` خطا در `core`، `worker` و `web`).
  - `npm run build` و `npm run build:android` و `node scripts/build-extensions.mjs`: پاس کامل.
  - `npm test`: `17/17` Core (`1` فایل) + `179/179` Worker (`37` فایل) — همه پاس.
  - Playwright E2E (بخش ۱۰): ۳۸ نمای وب (`1440×900` و `390×844`) + `popup.html` (`420×600`) + `sidepanel.html` (`360×780`) با `0px` سرریز، `0` خطای کنسول/صفحه/`5xx`.
- **چک‌لیست برای تب تست (QA):**
  - هنگام تست محلی یا پروداکشن همیشه مقدار معتبر (`>= 16` کاراکتر) برای `SESSION_JWT_SECRET` و `MASTER_ENCRYPTION_KEY` در `.dev.vars` یا Cloudflare Secrets قرار داشته باشد (تغییر Fail-Closed عمدی است).
  - در اندروید، بیلد نهایی APK را با Android SDK 35 روی سورس `apps/android/` تست و امضا کنید.
- **چک‌لیست برای تب امنیت و انتقال به گیت‌هاب (Security / Drive->GitHub):**
  - بررسی کنید `.dev.vars`، `.env`، `.wrangler/` و `node_modules/` وارد گیت‌هاب نشوند (در فایل زیپ گوگل درایو حذف شده‌اند؛ `.dev.vars.example` و `.env.example` الگوهای امن هستند).
  - مطمئن شوید روی Cloudflare Secrets مقادیر `SESSION_JWT_SECRET` و `MASTER_ENCRYPTION_KEY` حداقل ۳۲ بایت واقعی تنظیم شده‌اند.
- **وضعیت همگام‌سازی گوگل درایو:** آپلودشده در پوشه `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6` (شامل پکیج کامل زیپ `16.16 MB`، سورس اندروید، اکستنشن‌ها و گزارش ممیزی).

---

## DEV-009 — QA-007 round 2 (R2): PT-05 / PT-07 / PT-08 / QA007-C01 / light mode / contrast / D14

**Date:** 2026-11-30 · **Version:** 11.7.3 · **Mode:** local + PAPER only (`ALLOW_LIVE_TRADING=false`, no deploy, no real money)

### Scope delivered (per `Dollarino-QA-007-Issues.csv` + §5 delivery order)
PT-08 (evidence honesty / provenance) → PT-07 (validator identity + staleness) → PT-05 (sticky OFF / armed invariant) → QA007-C01 (manual order error contract v2.0.0-pt12) → light-mode artwork variants (31 derived `-light` siblings + themed registry) → readability/contrast (VD-06 half) → D14 (local git identity) → D12 (artifact rebuilds only).

### Gate results (all re-run after the final `apps/web/src` edits)
| Gate | Result | Log |
|---|---|---|
| `npm run typecheck` (core/worker/web) | exit 0 | `VERIFY-QA007R2.txt` |
| `npm run build` | green, "✓ All surfaces on 11.7.3" | `VERIFY-QA007R2.txt` |
| `scripts/build-extensions.mjs` | chrome/edge/firefox ZIPs | `/home/user/exports` |
| `scripts/build-android.mjs --skip-web-build` | 115 bundled web files | `VERIFY-QA007R2.txt` |
| D1 local `.wrangler/state-pt113` | **61/61** applied == 61 migration files | `VERIFY-QA007R2.txt` |
| `npm test` (isolated) | **exit 0 — 52 worker files / 304 tests** | `TEST-QA007R2.txt` |
| Live local worker smoke | **26/26** (incl. 3 new QA-007 HTTP checks) | `SMOKE-V1173-QA007R2.txt` |
| Contrast audit (`audit-text-contrast.py`) | 605 usages resolved → **0 flags** | `AUDIT-CONTRAST-QA007.txt` |
| Version guard | 11.7.3 on all surfaces | `VERIFY-QA007R2.txt` |

### New worker suites
`qa007-pt05-sticky-off` 9/9 · `qa007-c01-order-error-contract` 9/9 (76-cell matrix) · `qa007-pt08-evidence-honesty` 25/25 · `pt07-strategy-validation-lifecycle` 18/18.

### D14 — local release identity
git `main` commit `9f6646a2e5a6f70fe668fdb614fe5ef4de900879` · annotated tag `v11.7.3-qa007-r2` · **610 tracked files** (`.dev.vars` gitignored; only `.dev.vars.example` tracked).
`scripts/package-release.py` proves membership: the complete ZIP contains exactly `git ls-files` — 610 members, **0 byte mismatches** against the working tree.
**Push NOT performed:** this environment has no GitHub token, no connector, no `~/.git-credentials`. `github.com/AvidKiya/Dollarino` main is still `e860ae41…` (QA reported 69 differ / 52 missing). Owner must run `git push origin main v11.7.3-qa007-r2` after authenticating.

### Artifacts (sha256 authoritative in `RELEASE-MANIFEST-V1173-QA007R2.json`)
- `dollarino-complete-project-v11.7.3.zip` — 14,683,096 B — `e615ed8ce4c3f1caeef9a4f09a38ece96a1ec243760c91a9c4c012fcdcea08e3`
- `dollarino-android-studio-project-v11.7.3.zip` — 5,141,339 B — `c3ad701af3a308e9fb6ad30c37536119b9f208c05d90ded49264f5d8a0a7e273`
- `dollarino-qa007-r2-evidence-v11.7.3.zip` — 35,743 B — `0e9eb715a60d72f03663085124757bbbc981f51c58e1b176c0b7bb2172f1aab8`
- `dollarino-extension-chrome-v11.7.3.zip` — 423,668 B — `b312e30400079fda4a39eca08ab7ee001e8f1160a65449bcf9830dfdebfc903f`
- `dollarino-extension-edge-v11.7.3.zip` — 423,676 B — `8779ba9fefab719a51975a25adc76c48f349f6d8c64873c3f04bec49c5838fd1`
- `dollarino-extension-firefox-v11.7.3.zip` — 423,745 B — `f949a28c71303f809a20f03cc4196a105aaa2c161cb54de1ddeb40ba3f0f75cc`

### Drive handoff (R2 — FINAL)
- `Dollarino-V11.7.3-QA007R2-Complete.zip` → `1gFJ0fLYN4FVPVvXiT_jv437j0U6P5l7H`
- `Dollarino-Android-App-Source-v11.7.3-QA007R2.zip` → `12JmhM9ePCv1WmRcwyMn93UZGbflx-ddx`
- `dollarino-qa007-r2-evidence-v11.7.3.zip` → `1Fu4wf9Khh7dcQN7H-mnug8XTK9-2QG3f`
- `RELEASE-MANIFEST-V1173-QA007R2.json` → Drive docs folder (authoritative: artifact sha256s, `gitIdentity`, `packaging`, `driveUploads`)
- `QA007-RESPONSE-V11.7.3-R2.md` → `1Jzfa7lO7G596f-13TmHr_CaxvpL-NvQs`
- `dollarino-extension-chrome-v11.7.3-qa007r2.zip` → `1dJ7LdLL_qOhmsb_U18I-1jS1RTII61IC`
- `dollarino-extension-edge-v11.7.3-qa007r2.zip` → `1__PBNcoMsh0XRDbG47GzKW2GXMNIGA-L`
- `dollarino-extension-firefox-v11.7.3-qa007r2.zip` → `1PiWLaTuhhrrOTPs0t2zHaL__zfgbDzhg`
- `HANDOFF-QA007-R2.md` → Drive docs folder (referenced by name per rule 3 of `DRIVE-HANDOFF-PROCEDURE.md`; ids live in the manifest)
- `DEV-WORKLOG-V11.7.3-QA007R2.md` → this file, uploaded to the docs folder beside the report (previous `DEV-WORKLOG-V11.7.3.md` renamed `[SUPERSEDED-QA007-R1] …`)
- R1 copies renamed `[SUPERSEDED-QA007-R1] …`: `1zS-x4VWHRgbdCJAd163Q-FxzsAAkQNtU`, `1bD8fauOev6BHJCyK6pmtnJPlFEYcO-_w`, `1h5Wa7GHwBBuItUub9rk1xxrcpTCQ-KQh`, `14lbj1I2SRnE17Whb8qcLKfAIxQ9b02wa`, `1EG2p5Gk_LaKZBIJaYggFcdJeXSY3g2pU`, `1dOq7GxtY4iPOvmR3V1WOElWzQm6LVEaQ`, `1CD-fi4XJKahb8wAJ09Qo2lEwZ_0ncrC7`
- Intermediates uploaded then trashed while the tag-exact repack was finalised: `14nWbFqarrDamLDD2UqX0qu1CLXDSLFJE`, `1Kq8WMIr0PG7_6az9FQ_XpWg55pYpMohv`, `1oimZo4tK5LM8Gqv0X-97mQsmhbpPnhtp`, `1Hsu4jL5HaRn7K9DYDzqOP_isT_Cw8SXo`, `1gVzgBVWMR-DxC1-LBhFsSfKTcaIS4Nlf`, `1YKmxFcjM6YUNh1rhgskXkJtd_Go94wUt`

### Packaging note (D14 precision)
The release ZIPs are built with `scripts/package-release.py --from-tag v11.7.3-qa007-r2`: membership is `git ls-tree -r --name-only <tag>` (**610** files) and every member is read with `git show <tag>:<path>`, with deterministic ZipInfo timestamps. `--verify-tag` re-checks the built ZIP against the tag and reports **IDENTICAL — 0 member-set diffs, 0 byte mismatches** (run twice: before and after the final evidence rebuild). The report's phrase "membership = `git ls-files`" was accurate when written; the tag-exact mode supersedes it, and `main` HEAD (611+ files) now carries only post-release bookkeeping — DEV-009 worklog, `HANDOFF-QA007-R2.md`, and the packager's `--from-tag`/`--verify-tag` modes — none of which are inside the ZIPs.

### Explicitly NOT done
1. GitHub push (blocked on credentials) — local commit/tag only.
2. D12 physical-device and browser-extension acceptance matrix — needs real hardware; only the installable artifacts were rebuilt.
3. FTU-01…FTU-09 and VD-01…VD-24 ledgers — deliberately untouched. VD-06's contrast half is fixed in code and VD-13's honesty half is covered by PT-08, but both stay open until QA re-observes them.
4. PT-08 discovery seeding still synthesises `sampleTrades` (`DEMO_SEED`/`SYNTHETIC_DEMO`) and `POST /smart-wallets/custom` validation is narrow — honesty is enforced by provenance/badges, not by removing the seeds.
### Decision log (2026-11-30, owner)
1. **GitHub push: OWNER-DEFERRED.** The owner chose to leave the release unpushed; the Drive ZIP + manifest + tag are the QA-007 R2 delivery. D14 is therefore recorded as **PARTIAL**, not closed. No remote was touched, nothing force-pushed. To finish later: `git remote add origin https://github.com/AvidKiya/Dollarino.git && git push origin main v11.7.3-qa007-r2`.
2. **Next round: WAIT FOR QA.** No FTU work started. FTU-01…09, VD-01…24 and D12 stay open and untouched until QA re-verifies PT-05 / PT-07 / PT-08 / QA007-C01 / light mode / contrast on the R2 build.
3. **Ledger:** `OPEN-ITEMS-LEDGER.md` added at the repository root as the living open-items ledger (per-ID status, decision log, evidence index) and uploaded to the Drive docs folder as `OPEN-ITEMS-LEDGER-QA007R2.md` (Drive docs folder, file `OPEN-ITEMS-LEDGER-QA007R2.md`).

---

## DEV-010 — رویه تحویل گوگل‌درایو + بازیابی هویت انتشار پس از ری‌استارت محیط (2026-11-30)

### ۱. رویه رسمی درایو (درخواست کاربر)
- **`DRIVE-HANDOFF-PROCEDURE.md`** (repo ریشه): قواعد سخت، نقشه پوشه‌ها با شناسه‌ها، پیش‌نیازهای گیت، بسته‌سازی tag-exact، سه قاعده manifest (خودارجاعی ممنوع / دو پاس evidence / ضد-آبشار شناسه‌ها)، جاروب secrets، نام‌گذاری و سیاست `[SUPERSEDED-…]`، ترتیب ۱۰ گانه تماس‌ها، تأیید پایانی، بازیابی توسط QA، دام‌های شناخته‌شده، چک‌لیست کپی-پیست.
- **`scripts/prepare-drive-handoff.py`**: نیمه اجرایی رویه — هویت تگ، `--verify-tag` (هارد گیت)، موجودی artifact ها با sha256، بررسی لاگ‌های گیت، جاروب secrets (سخت + نرم) روی همه اعضای ZIP، نوشتن `exports/drive-handoff-plan.json` و چاپ چک‌لیست. در صورت هر خطا `exit 1` و **ممنوعیت آپلود**.

### ۲. رخداد محیطی و بازیابی (D14)
ری‌استارت sandbox بین دو نوبت → `.git` از بین رفت (snapshot آن را شامل نمی‌شود)؛ `node_modules` و Node 22 هم پاک شدند. جزئیات کامل، دستورات تکرارپذیر و مواردِ صریحاً غیرقابل‌بازیابی در **`D14-RECONSTRUCTION-QA007R2.md`**.
- سالم ماند: هر ۶ artifact با **۶/۶ مطابقت sha256** با manifest، و همه آپلودهای درایو.
- راستی‌آزمایی بازگردانی: از ۶۱۰ عضو ZIP فقط ۲ فایل متفاوت (ویرایش‌های پس از تگ) → بدون فاسدشدگی.
- بازیابی: tree از ZIP منتشرشده بازسازی شد (`515763320156ed6d58d2a51b54114b586900d3ed`)، کامیت `d52e83f0bab3b3eae23086ece8a3db5093dd59f8` با trailer شفاف، تگ annotated `v11.7.3-qa007-r2`، و `--verify-tag` → **IDENTICAL (۶۱۰/۶۱۰، ۰ اختلاف بایت)**.
- SHA اصلی `9f6646a2e5a6f70fe668fdb614fe5ef4de900879` غیرقابل بازسازی است (timestamp/بدنه پیام ثبت نشده بود) و فقط به‌عنوان سابقه در manifest و اسناد می‌ماند.
- قاعده پیشگیری اضافه شد: پس از هر تگ یک **git bundle** در `exports/` ساخته و تحویل داده شود.

### ۳. وضعیت گیت پس از بازیابی
`main` = کامیت بازسازی‌شده + کامیت مستندات DEV-010؛ تگ `v11.7.3-qa007-r2` روی کامیت بازسازی‌شده؛ درخت کاری تمیز؛ push همچنان OWNER-DEFERRED.

### ۴. انجام‌نشده / آزمون‌نشده (صریح)
- گیت‌ها (typecheck/build/test/smoke) پس از ری‌استارت **دوباره اجرا نشدند** — نیاز به `npm ci` + Node 22؛ هیچ کد محصولی تغییر نکرده و artifact ها با manifest مطابقت دارند.
- push به GitHub انجام نشد (تصمیم مالک).
- پذیرش دستگاه/اکستنشن D12 و دفاتر FTU/VD بدون تغییر باز مانده‌اند.

## DEV-011 — راستی‌آزمایی مستقلِ دوبارهٔ QA-007 R2 با اجرای کامل همهٔ گیت‌ها (2026-11-30)

### ۱. چرا
ری‌استارت محیط بین اجرای اصلی گیت‌های R2 و این پاس، `.git`، `node_modules` و `/home/user/.nodedl` را از بین می‌برد و Node سیستم را به v20 برمی‌گرداند؛ بنابراین نتیجهٔ گیتِ قبل از ری‌استارت به‌تنهایی قابل اتکا نیست. تصمیم کاربر: `verify_r2` + دامنهٔ `full`. این پاس **راستی‌آزمایی مستقل ماست، نه راند کد R3** — هیچ فایل سورس محصولی ویرایش نشد؛ تنها فایل جدید، پروب read-only `scripts/reverify-qa007.py` است.

### ۲. محیط بازسازی‌شده
Node v22.23.5 در `/home/user/.nodedl` + `npm ci` (۲۹۵ پکیج). هویت بررسی‌شده: تگ `v11.7.3-qa007-r2` → `d52e83f0bab3b3eae23086ece8a3db5093dd59f8` (tree `515763320156ed6d58d2a51b54114b586900d3ed`، ۶۱۰ فایل)؛ HEAD هنگام گیت‌ها `c664065`، درخت کاری تمیز. `ALLOW_LIVE_TRADING=false`، فقط PAPER، بدون deploy/push.

### ۳. نتایج گیت (همه سبز)
typecheck EXIT=0 · version:guard EXIT=0 · build EXIT=0 (۲.۹۲ ثانیه) · contrast **۶۰۵/۰** · D1 **۶۱/۶۱** (آخرین `0061_qa007_strategy_verdict_identity.sql`) · تست کامل ایزوله **۵۲ فایل / ۳۰۴ تست، ۲۲۲.۷۲ ثانیه، EXIT=0** (بازتولید دقیق اجرای اصلی) · smoke زندهٔ PAPER **۲۶/۲۶ EXIT=0** · پروب مستقل **۲۲/۲۲ EXIT=0**. `/api/health` = `11.7.3 / V11.7.3 / 1173 / worker`.

### ۴. یافته‌های per-ID
- **PT-05 تأیید شد** — سناریوی اصلی QA (ایجنت **آموزش‌دیده**) به‌طور کامل روی HTTP بازتولید شد: `POST /api/my-ai/chat` → `isTrained=true`، `readyForTrading=true`؛ ARM → `armed=true, effectiveActive=true, active=1` و داشبورد هم‌راستا؛ OFF صریح → همه false/0؛ **۵ بار خواندن پیاپی روی هر دو سطح** یکسان ماند و **پس از جاروی cron** (`/cdn-cgi/local/scheduled`) هم OFF ماند، در حالی که `readyForTrading=true` حفظ شد (disarm صلاحیت را نابود نمی‌کند و هیچ خواندنی بات را مسلح نمی‌کند). ایجنت آموزش‌ندیده هم روی هر سه سطح مسلح نمی‌شود: `my-ai/activate` و `engines/toggle` → **400 `MY_AI_UNTRAINED`**، `POST /api/trading/engines` → 200 با `activeEngine:"NONE"`/`activeEngines:[]` (فقط intent ثبت می‌شود).
- **QA007-C01 تأیید شد** — این بار روی **`/api/orders/manual`** (smoke خودِ راند فقط preview را می‌زند) + برابری قرارداد preview↔manual؛ ۶ ردِ دیگر در ۵ کد متمایز، همه با code/schemaVersion/field/messageFa و **بدون `orderId`**؛ `marginMode:"  cRoSs "` نرمال می‌شود؛ ردّها snapshot سفارش/رزرو داشبورد را تغییر نمی‌دهند.
- **PT-07 تأیید شد** — `validatorVersion=1.1.0-qa007-pt07`؛ تغییر فقط زبان → `STRATEGY_LANGUAGE_CHANGED` (activate=409، گزارش withheld، DRAFT، `tradeable=false`)؛ فقط تایم‌فریم → `STRATEGY_TIMEFRAME_CHANGED`؛ **تست منفی**: ویرایش فقط نام/توضیحات VALIDATED می‌ماند و activate=200.
- **PT-08 تأیید شد** — hashهای ۶۴-هگز ساخته‌شده → provenance `DEMO_SYNTHETIC`، `isHistoricalPerformance=false`، verdict **`OK_UNVERIFIED`**؛ discovery: ۱۸ ردیف، ۰ provenance غایب، ۰ ادعای verified توسط demo.
- **VD-06/لایت‌مود تأیید شد** — contrast ۶۰۵/۰ و ۳۱ واریانت `-light` با اصلِ بایت-یکسان.
- **D14 = PARTIAL** (بدون تغییر): `--verify-tag` → IDENTICAL ۶۱۰/۶۱۰؛ push همچنان OWNER-DEFERRED، remote main = `e860ae41…`. **D12 = PARTIAL** (بدون سخت‌افزار).

### ۵. مشاهدات ثبت‌شده
- **OBS-1**: کدهای خانوادهٔ قیمت روی SL/TP1 غایب (`PRICE_NOT_FINITE`، `PRICE_NOT_POSITIVE`، `SL_CROSSES_TP1`، `SL_ON_WRONG_SIDE`) رفتار صحیح PT-12 است نه پسرفت قرارداد.
- **OBS-2**: `GET /api/trading/engines` **۴۰۴ است** — سطح خواندن موتور وجود ندارد؛ وضعیت موتور فقط از `/api/my-ai` و `/api/trading/dashboard`.
- **OBS-3**: اندپوینت آموزش `POST /api/my-ai/chat` است (`POST /api/my-ai` = ۴۰۴)؛ یک پیام مبهم پس از پیام مشخص، ایجنت را به `MY_AI_NEEDS_CLARIFICATION` می‌برد و `isTrained` را false می‌کند.
- **OBS-4**: `/api/auth/register` محدود است (429، پنجرهٔ ~۹۶ ثانیه) و `/api/orders/manual` محدودیت ۳۰/۶۰ ثانیه دارد؛ پروب‌ها باید یک ثبت‌نام در هر اجرا داشته باشند.
- **تصحیح پروب**: بدنهٔ پاسخ `POST /api/my-ai/activate` فیلدهای `armedByUser`/`effectiveActive` را **ندارد**؛ محورهای PT-05 باید با readback سنجیده شوند (نسخهٔ اولیهٔ پروب آن‌ها را در بدنهٔ پاسخ مقایسه می‌کرد و به‌غلط `armed_ok=false` گزارش داد).

### ۶. اجرا نشد / تغییر نکرد (صریح)
`build-extensions.mjs` (خروجی hardcode به `exports/` → ZIPهای فریزشده را بازنویسی می‌کرد) و `build-android.mjs` (assets ردیابی‌شده را کثیف می‌کرد) **اجرا نشدند**؛ ZIPها به‌جای آن read-only بررسی شدند (۶/۶ هش مطابقت، اعضای extension بایت-یکسان با کپی ردیابی‌شده، android ۱۵۶ عضو/۱۱۵ asset وب). deploy تولید، پذیرش دستگاه/مرورگر D12 و `git push` اجرا نشدند. هر ۶ ZIP منتشرشده، باندل فریزشدهٔ git (۹٬۰۸۲٬۰۱۴ بایت، `c4bbdf01…439f6b4f`)، تگ و کامیت آن، و `.dev.vars` **بدون تغییر بایتی** باقی ماندند.

### ۷. انضباط دفاتر
هیچ دفتری به‌خاطر بسته‌شدن دفتر دیگر بسته نشد. FTU-01…09 و VD-01…24 OPEN؛ PT-05/PT-07/PT-08 + QA007-C01 + لایت‌مود + نیمهٔ کنتراست VD-06 + نیمهٔ صداقت VD-13 = **CODE-COMPLETE / AWAITING QA** (این پاس شاهد ماست نه پذیرش QA). باقی‌ماندهٔ مستندشدهٔ PT-08 بدون تغییر: `apps/worker/src/dex/smart-copy.ts:~1408–1500` هنوز `sampleTrades` می‌سازد و اعتبارسنجی `POST /api/copy-trade/smart-wallets/custom` محدود است.

### ۸. لاگ‌ها
`exports/VERIFY-QA007R2-RV.txt` (۱۴٬۹۵۰ بایت، شامل بیانیهٔ دامنهٔ «اجرا شد / نشد / تغییر نکرد») · `AUDIT-CONTRAST-QA007-RV.txt` · `TEST-QA007R2-RV.txt` (۳۶٬۹۷۶) · `SMOKE-QA007R2-RV.txt` (۳٬۴۵۴) · `REVERIFY-QA007R2.txt` (۱۳٬۶۱۰ + ترنسکریپت OBS-1/OBS-2) · گزارش `REVERIFICATION-QA007R2.md` (۱۲٬۸۱۲ بایت).

---

## DEV-012 — QA-008 round 3 (R3): سه ریشهٔ باقی‌ماندهٔ PT-08 + مرز reachability + کیت D14 (2026-11-30)

### ۱. دامنه و مجوز
پاسخ به بستهٔ QA-008 (`/home/user/uploads/Dollarino-QA-Handoff-3.md` نسخهٔ **v1.9**، سطرهای ۱۳–۱۶۷؛ `Dollarino-QA-008-Issues.csv`؛ `Dollarino-QA-008-Verification.json`). دامنه با تصمیم کاربر («هرطور خودت صلاح میدونی»): **فقط PT-08 (ریشه‌های A/B/C) + بیانیهٔ reachability + کیت push برای D14 + به‌روزرسانی رویهٔ Cloudflare + برنامهٔ پذیرش D12**. هیچ کاری روی FTU-01…09 و VD-01…24 انجام نشد و هیچ دفتری به‌خاطر دفتر دیگر بسته نشد. **فقط LOCAL/PAPER**: بدون مجوز LIVE، بدون deploy تولید، بدون پول واقعی، بدون ساخت یا ارسال هیچ تراکنش واقعی روی زنجیره. نسخهٔ انتشار با تفویض کاربر («خودت تصمیم بگیر»): **11.7.4** و تگ **`v11.7.4-qa008-r3`**.

### ۲. بازیابی محیط پیش از هر کاری
`git log` نشان داد HEAD دوباره به عقب برگشته (`ded6e3f` شیء معتبر نبود). بازیابی از باندل post-freeze: `git bundle list-heads` → `git fetch <bundle> 'refs/heads/main:refs/recovered/main'` → `git update-ref refs/heads/main ded6e3f…` → `git update-ref -d refs/recovered/main` → `git reset -q` (ایندکس مستقل از working tree عقب رفته بود) → اثبات با `git diff --stat HEAD` = **NONE** و ۶۱۷ فایل ردیابی‌شده. سپس `package-release.py --verify-tag v11.7.3-qa007-r2` → **IDENTICAL ۶۱۰/۶۱۰**. Node v22.23.5 دوباره دانلود و `npm ci` (۲۹۵ بسته؛ `typescript` واقعی ۵.۹.۳ — shim جعلی `tsc@2.0.4` با exit 0 چاپ «not the tsc command» می‌دهد و قابل اعتماد نیست).

### ۳. ریشهٔ A — هویت شبکهٔ canonical به‌جای «خانواده»
**علت:** `tx-evidence.ts` زنجیره‌ها را با `chainFamilyOf()` مقایسه می‌کرد و `EVM_IDS` هم `ethereum`/`1` و هم `base`/`8453` را دارد، پس گارد `receiptFamily !== family` برای دو شبکهٔ متفاوتِ هم‌خانواده هرگز اجرا نمی‌شد؛ و وقتی یک طرف `unknown` بود (مثلاً `chainId:"not-a-real-chain"`) کل مقایسه **skip** می‌شد. همچنین `chainId = trade?.chainId ?? opts.chainId ?? ''` فقط fallback بود: تناقض تریدر↔نمونه هرگز سنجیده نمی‌شد.
**تغییر:** نقشهٔ `CANONICAL_CHAIN_BY_ALIAS` + `canonicalChainId()` (بازگشت `null` = **fail closed**) + `knownCanonicalChainIds()`. مقایسهٔ **سه‌طرفه** نمونه↔تریدر↔رسید در دو گام: گام ۳b (پیش از رسید، تا گزارش مشکل واقعی را نام ببرد) و گام ۷. کد تشخیصی جدید **`CHAIN_UNRESOLVED`** (مجموعاً ۱۳ کد). aliasهای واقعی یک شبکه در هم ادغام می‌شوند (`ethereum`↔`eth`↔`mainnet`↔`1`) و شبکه‌های متمایز هرگز (`ethereum`↔`base`، `1`↔`8453`، `solana-mainnet`↔`solana-devnet`، هر زنجیرهٔ Cosmos جدا). `devnet`/`testnet` برهنه عمداً alias نیستند. `900` در `SOLANA_IDS` ماند (برای قالب hash) اما **هیچ ورودی canonical ندارد** → fail closed.
**رگرسیون واقعی که حین نوشتن تست پیدا شد:** `chainFamilyOf()` ورودی را `normalizeChainId()` می‌کند (جداکننده‌ها را حذف می‌کند)، پس هر عضوِ دارای جداکننده در مجموعه‌های alias **هرگز مچ نمی‌شد**: `mainnet-beta`، `solana-mainnet`، `solana_mainnet`، `arbitrum-one`، `zksync-era`، `cosmos-hub` عمداً مرده بودند و به `unknown` → `CHAIN_UNSUPPORTED_FOR_VERIFICATION` می‌رسیدند. همهٔ مجموعه‌ها حالا با `toAliasSet()` در فرم نرمال‌شده ساخته می‌شوند و یک invariant تست‌شده دارد: هر aliasِ canonical باید خانوادهٔ شناخته‌شده هم داشته باشد.
**پیش/پس:** رسید `base` برای نمونهٔ `ethereum` → `verified:true, codes:[]` ⟶ `verified:false, codes:[CHAIN_MISMATCH]`. `chainId:"not-a-real-chain"` → `verified:true` ⟶ `verified:false, codes:[CHAIN_UNRESOLVED]`. `ethereum`↔`1` → تأییدشده می‌ماند (کنترل مثبت).

### ۴. ریشهٔ B — قرارداد صریح نوع برای کارمزد
**علت:** `Number(null)` و `Number('')` و `Number(false)` هر سه `0` می‌شوند، پس `isNonNegativeFinite`/`isPositiveFinite` کارمزدی را که **هرگز تأمین نشده** بود از کارمزدِ صفرِ واقعی تشخیص نمی‌دادند؛ و `trade?.sourceFeeUsd !== null` باعث می‌شد `null` صریحِ سمت نمونه «بی‌نظر» خوانده شود — یعنی نمونه و رسید دو تفسیر متفاوت داشتند.
**تغییر:** `parseStrictNumber()` با ۱۰ دلیل ردِ متمایز (`ABSENT`, `NULL`, `BOOLEAN`, `BIGINT`, `SYMBOL_OR_FUNCTION`, `ARRAY`, `OBJECT`, `EMPTY_STRING`, `NON_NUMERIC_STRING`, `NOT_FINITE`) پیش از هر coercion؛ `inspectFeeUsd()` (بعلاوهٔ `NEGATIVE`) و `isStrictlyPositiveNumber()` برای قیمت/مقدار fillها. دو تابع قدیمی **حذف** شدند (نه نگه‌داشته) تا هیچ مسیر دیگری نتواند از آن‌ها عبور کند. رشتهٔ عددیِ مطابق `STRICT_NUMERIC_RE` پذیرفته می‌شود (مستند و محدود: D1/JSON اعشار را به‌صورت متن حمل می‌کنند). **صفر عددی واقعی همچنان مجاز است** (کنترل مثبت). تشخیص دقیق: کارمزدِ *حاضر ولی غیرعدد* → فقط `COST_DATA_INCOMPLETE`؛ کارمزدِ *غایب* → `RECEIPT_INCOMPLETE` + `COST_DATA_INCOMPLETE`.
**نیمهٔ net/gross:** `clampFinitePct` (که `Number(value)` بود) با `clampStrictSetting` جایگزین شد و `parseCopyBacktestSettings()` به‌عنوان **تنها دروازهٔ** بدنهٔ درخواست صادر شد؛ مسیر `POST /smart-wallets/:id/backtest` دیگر `Number(body.x ?? 25)` نمی‌کند. پیش‌تر `gasFeeUsd:""` → گس **صفر** و `tp1Pct:""` → حد سود **صفر** می‌شد (یعنی شبیه‌سازیِ رایگان و فوری‌سود). حالا هر مقدار غیرعدد به default مستند برمی‌گردد و `0` صریح محترم است.

### ۵. ریشهٔ C — قالب امضای Solana
**علت:** `BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/` بازهٔ **آدرس** ۳۲-بایتی است، نه امضا. نتیجه: امضای واقعی Ed25519 (۶۴ بایت = ۸۸ کاراکتر base58) **رد** می‌شد و یک رشتهٔ ۴۱-کاراکتری **پذیرفته** می‌شد.
**تغییر:** `base58Decode()` بدون throw + `SOLANA_SIGNATURE_BYTE_LENGTH=64` + `SOLANA_ADDRESS_BYTE_LENGTH=32` و دو پیش‌گویی **جدا**: `isValidSolanaSignature()` / `isValidSolanaAddress()`. `isValidTxHashFormat()` برای solana طول بایتِ امضا را می‌سنجد. **معیار کاراکتر نیست**: پیشوندِ ۸۷-کاراکتریِ یک امضای معتبر هنوز ۶۴ بایت decode می‌شود، در حالی که fixtureهای ۶۳ و ۶۵-بایتی به‌ترتیب ۸۶ و ۸۹ کاراکترند — پس هر بازهٔ `{n,m}` کاراکتری آزمون غلطی است.
**تصحیح fixture اشتباه خودمان (خواست صریح QA):** `SOL_TX` در `qa007-pt08-evidence-honesty.test.ts` (۴۱ کاراکتر = ۳۰ بایت) و در `pt08-pt09-copy-simulation.test.ts` با امضای واقعی ۶۴-بایتی جایگزین شد (`sha512('qa008-fixture-signature-1')`، ۸۸ کاراکتر، round-trip اثبات‌شده). هیچ ادعای وجودِ روی‌زنجیره‌ای برای آن نیست — صرفاً fixture **قالب** است. آدرس ۳۲-بایتی (`SOL_ADDRESS`) به‌عنوان کنترل منفی اضافه شد.
**موفقیتِ قالب ≠ VERIFIED:** موفقیتِ قالب به‌تنهایی هیچ‌وقت `VERIFIED` نمی‌دهد (تست‌شده: hash معتبر بدون رسید → `NO_RECEIPT`).

### ۶. مرز reachability (پاسخ صریح به مشاهدهٔ QA)
QA درست گفت: مسیر تزریق HTTP برای رسید **اثبات نشده** بود. به‌جای استدلال، مرز حالا **اعمال و تست‌شدنی** است: `inspectCustomWalletInput()` با allow-list صریح `CUSTOM_WALLET_ALLOWED_FIELDS = [walletAddress, chainId, displayName]` و فهرست `EVIDENCE_SMUGGLING_FIELDS` (۳۵ فیلد: `sourceReceipt`, `sourceTxHash`, `sourceFeeUsd`, `fills`, `recent_trades_json`, `sampleTrades`, `txHash`, `stats_provenance`, `verified_tx_count`, `roi_*`, `win_rate`, …). هر تلاش → **400 `EVIDENCE_FIELDS_NOT_SETTABLE`** با **نام بردن** فیلدهای ردشده (نه حذف بی‌صدا) و case-insensitive. مسیر writer رسید همچنان فقط pipeline تأیید است که **وجود خارجی ندارد**؛ پس هر مسیر قابل‌دسترس `NO_SOURCE_TX` → `USER_CUSTOM_UNVERIFIED` / `DEMO_SYNTHETIC` / `isHistoricalPerformance=false` می‌ماند.

### ۷. گیت‌ها (همه سبز)
`typecheck` EXIT=0 · `version:guard` EXIT=0 («All surfaces on **11.7.4**») · `build:android` EXIT=0 (۱۱۵ فایل وب، meta **v11.7.4**) · `build-extensions.mjs` EXIT=0 (chrome/edge/firefox **11.7.4**، ۱۴ عضو؛ خروجی‌های `-v11.7.4.zip` **نام جدید** دارند و ۱۸ artifact فریزشدهٔ R2 با `sha256 -c` **بدون تغییر بایتی** تأیید شدند) · contrast **۶۰۵/۰** · D1 **۶۱/۶۱** روی state **تازه** (`.wrangler/state-qa008r3`، از `0001_init.sql` تا `0061_qa007_strategy_verdict_identity.sql`) · تست کامل **۵۷ فایل / ۳۸۴ تست، EXIT=0** (core ۳۰/۲، web ۸/۲، worker ۳۴۶/۵۳) · smoke زندهٔ PAPER **۲۶/۲۶** · پروب مستقل QA-007 (مهاجرت‌داده) **۲۳/۲۳** · پروب مستقل **جدید** QA-008 **۲۶/۲۶** → مجموعاً **۷۵ بررسی HTTP زنده، ۰ شکست**. `/api/health` = `11.7.4 / V11.7.4 / 1174 / worker`.
`ALLOW_LIVE_TRADING` در `.dev.vars` **موقتاً** به `false` gesetzt شد و پس از اجرا با تطابق `sha256` (`e0359a0e…fcb25d1`) **بایت‌به‌بایت بازگردانده** شد.

### ۸. مهاجرت تست/پروب قدیمی (نه بازگرداندن)
دو مورد رفتار **پیش از اصلاح** را کدگذاری کرده بودند و مهاجرت داده شدند: (۱) `qa007-pt08-evidence-honesty.test.ts` — `{feeUsd: Number.NaN}` دیگر `RECEIPT_INCOMPLETE` نیست بلکه `COST_DATA_INCOMPLETE` (تشخیص دقیق‌تر)، و `TX_EVIDENCE_POLICY_VERSION` از `1.0.0-qa007-pt08` به **`1.1.0-qa008-pt08`**؛ (۲) `scripts/reverify-qa007.py` — بدنهٔ شامل `sampleTrades` ساختگی حالا **۴۰۰** می‌گیرد (قبلاً بی‌صدا نادیده گرفته می‌شد)، و نسخهٔ policy/simulator به‌جای رشتهٔ hardcode **از سورس** خوانده می‌شود. `scripts/smoke-v1173-pt.py` هم پینِ `RELEASE_VERSION="11.7.3"` را از دست داد و نسخه را از `apps/worker/src/version.ts` می‌خواند (پین hardcode کل smoke را در هر bump به FAIL کاذب تبدیل می‌کرد). `scripts/sync-version.mjs` حالا `package.json` ریشه را هم sync می‌کند و `version-guard.mjs` آن را می‌پاید — علتِ ریشه‌ایِ `android-bundle-meta.json` روی نسخهٔ قبل.

### ۹. اجرا نشد / تست نشد (صریح)
**بدون pipeline واقعی تأیید تراکنش، هیچ رسید واقعی روی هیچ زنجیره‌ای واکشی نشد** — نه Solana، نه EVM. پس «تأییدشدگی واقعیِ یک کیف‌پولِ دارای تاریخچهٔ واقعی» همچنان **تست‌نشده** است؛ آنچه تست شد قراردادِ رد/قبول با fixtureهای معتبر و نامعتبر است. `git push` انجام نشد (کاربر خودش انجام می‌دهد؛ کیت در `D14-PUSH-KIT-QA008R3.md`). deploy تولید و پذیرش دستگاه/کیبورد/نصب افزونه (D12) انجام نشد (`D12-ACCEPTANCE-PLAN-QA008R3.md`). Gradle/APK واقعی ساخته نشد (فقط asset bundle). مرورگری در این sandbox نیست، لذا رندر UI فقط با typecheck + قرارداد داده‌ای سنجیده شد، نه با DOM واقعی.

### ۱۰. انضباط دفاتر
PT-08 = CODE-COMPLETE / AWAITING QA (این پاس شاهد ماست، نه پذیرش QA). D14 = PARTIAL (هویت محلی اثبات‌شده؛ remote عمومی همچنان `e860ae41…`). D12 = PARTIAL. FTU-01…09 و VD-01…24 **OPEN** و بدون تغییر. هیچ ID تاریخیِ پذیرفته‌شدهٔ QA دوباره مطالبه نشد.

### ۱۱. لاگ‌ها
`exports/TEST-QA008R3.txt` · `SMOKE-QA008R3.txt` (۲۶/۲۶) · `REVERIFY-QA007R3.txt` (۲۳/۲۳) · `REVERIFY-QA008R3.txt` (۲۶/۲۶) · `MIGRATIONS-QA008R3.txt` (۶۱/۶۱ روی state تازه) · گزارش `QA008-RESPONSE-V11.7.4-R3.md`.

### ۱۲) Handoff execution (post-freeze)

The Drive handoff for this round was executed inside the same working session, after the tag and every
packaged artifact were frozen:

* Previous-round copies in all three sanctioned folders were **renamed** `[SUPERSEDED-QA007-R2] …`
  (11 files) — renamed, never deleted, sharing left inherited.
* New V11.7.4 artifacts and documents were uploaded to the **same folders and the same public link**.
* `DRIVE-HANDOFF-PROCEDURE.md` v1.1 was uploaded as a **new file** and the v1.0 copy was **renamed**
  `[SUPERSEDED-QA007-R2] …`. The original plan was to replace its content in place so the long-standing
  file id would survive; that proved unreliable for an 18.5 KB Persian document through the connector, so
  the round's own rename-never-delete convention was used instead. The folder, its public link and the
  document name are unchanged — only the current copy's file id is new. Both the handoff note and this
  worklog were corrected before the final upload rather than left carrying the wrong claim.
* The manifest was uploaded **last** and carries the authoritative `driveUploads` id table; no document
  contains its own id or hash.
* Secret sweep: **0 hard hits over 18 artifacts**, every ZIP member included. `.dev.vars` gitignored,
  never zipped, never uploaded.
* The post-freeze bundle was rebuilt once after **each** documentation commit, because a bundle always
  lags the commit that records it. Every same-round intermediate copy was superseded with `trash_file` —
  never `delete_file` — and their ids are listed in `driveUploads.trashedSupersededR3Intermediates` in
  the manifest (the count is deliberately not repeated here: it is a fact about the Drive calls, and the
  manifest is the single home of those facts). The bundle that stays published is the one created
  **after the last documentation commit**, so it covers `main` exactly. The same treatment was applied to
  the handoff note and this worklog whenever a later commit corrected them.
* For the same reason the bundle's id and byte count are referenced **through the manifest** rather than
  written into a document: any id inside a document would be stale the moment that document was committed.
* Per procedure §5 rule 3, volatile identifiers live only in the manifest and this note's Drive copy;
  documents reference each other **by name**.

Two engineering fixes were made while executing the handoff, both of the same "stale pin" class that
this round has been eliminating:

1. `scripts/prepare-drive-handoff.py` resolved **every** artifact `EXPORTS`-first, so documents silently
   resolved to the previous round's copy left in `exports/` (a stale `OPEN-ITEMS-LEDGER.md` at 16,060 B
   and `DRIVE-HANDOFF-PROCEDURE.md` at 14,189 B were hashed into the plan while the current 23,360 B /
   18,552 B files were the ones uploaded). Documents now resolve `ROOT`-first (`prefer_root`); binaries
   still resolve `EXPORTS`-first because that is where the packager writes them.
2. The same script derived the round's report name with `^qa0*(\d+)-r(\d+)$`, which ate the zero
   padding and demanded `QA8-RESPONSE-V11.7.4-R3.md` — a false "missing artifact" error that aborted
   the handoff. The capture group now keeps the padding (`QA008-…`).

**Repository-state regression (third occurrence).** At the start of this segment `git log` showed HEAD at
`c664065` and `git tag -l 'v11.7.4*'` was empty: the sandbox snapshot had rolled `.git` back again, and
the executable bit on `scripts/deploy-production.sh` was lost with it (mode 100755 → 100644, blob
identical). Recovery was the documented one — `git bundle list-heads` on the post-freeze bundle,
`git fetch <bundle> 'refs/heads/main:refs/recovered/main' 'refs/tags/v11.7.4-qa008-r3:…'`,
`git update-ref refs/heads/main 3bee547…`, `git update-ref -d refs/recovered/main`, `git reset -q`,
`chmod 755` — then re-proved: HEAD `3bee547`, tag `v11.7.4-qa008-r3` → `63d7761`, tree `eec0476…`,
620 files, `git status --porcelain` empty, `--verify-tag` **IDENTICAL**, and `sha256sum -c` over every
artifact hash in the manifest **OK**. No artifact was rebuilt and no hash changed.

---

## DEV-013 — QA-009 round 4 (R4): هویت chain-aware کیف‌پول (QA009-D) + allowlist واقعی §6 + جاروب موارد هم‌خانواده (2026-12-01)

**Version:** 11.7.5 · **Tag:** `v11.7.5-qa009-r4` · **Mode:** local + PAPER only (`ALLOW_LIVE_TRADING=false`, `.dev.vars` sha256 `e0359a0e…fcb25d1` unchanged). No LIVE authorization, no deploy, no `git push`, **no chain/RPC/explorer call of any kind**.

### 1. QA009-D — the defect, exactly as QA proved it

`tx-evidence.ts` compared wallet ownership with `a.trim().toLowerCase() === b.trim().toLowerCase()` and called it from three checks **without a chain**. Case folding is right for EVM hex and destroys identity for base58/base64/bech32, so QA's pair — `9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2` (trader/sample) vs `9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2` (receipt), both valid, both 32 bytes — produced `VERIFIED` / `OK_VERIFIED` + `HISTORICAL_VERIFIED` + `ONCHAIN_VERIFIED` / `statsVerifiable:true` + `verified_tx_count:1`.

### 2. What was built

* **New module** `apps/worker/src/dex/chain-address-identity.ts` (37,115 B): non-throwing `base58Decode/Encode`, `bech32Decode`, `crc16Xmodem`, EIP-55 (`keccak_256`), Tron base58check (double SHA-256), TON base64+CRC16 and raw `wc:hash`, Cosmos bech32 polymod with **network-specific HRP**; `canonicalWalletIdentity()` (9 rejection reasons), `compareWalletIdentity()` → `SAME|DIFFERENT|MALFORMED|CHAIN_UNRESOLVED`, `sameWalletOnChain()`, chain-unknown keys (`walletIdentityKey`, `walletIdentityKeyForSlot`, `assetKey`), and the published `WALLET_IDENTITY_RULES` matrix (5 families × alphabet/prefix/bytes/checksum/canonical form/case-flip effect).
* Canonical identities are **family-prefixed** (`solana:`, `evm:0x`, `tron:`, `ton:<wc>:`, `cosmos:<hrp>:`), so cross-family collision is structurally impossible.
* All-lower/all-upper input is treated as "no checksum supplied" for EVM and Cosmos only; everywhere else case is identity.
* `tx-evidence.ts`: `sameWallet()` deleted, three ownership checks now chain-aware, **new code `WALLET_MALFORMED`** (+ Persian reason), union 13 → **14 codes**, `TX_EVIDENCE_POLICY_VERSION` → **`1.2.0-qa009-d`**.
* **Dead-code correction:** the first draft added `WALLET_IDENTITY_UNRESOLVED` next to `CHAIN_UNRESOLVED`; reachability review showed the chain checks fire first, so the new code was unreachable. It was removed and `pushOwnershipCodes` pushes `CHAIN_UNRESOLVED` (de-duplicated). One root cause ⇒ one code.

### 3. The sweep — same defect class in four more places, two of them payment paths

| site | before | after |
|---|---|---|
| `routes/subscriptions.ts` (TRON TRC20 **subscription payment**) | `(t.to_address).toLowerCase() === expectedWallet.toLowerCase()` | `sameWalletOnChain('tron', …)` for recipient **and** contract |
| `services/treasury.ts` (TRON **treasury deposit**) | `(tx.from)/(tx.to)` lowercased | `sameWalletOnChain('tron', …)` |
| `services/server-fee.ts` (four-slot **referral-fraud** set) | one `normAddr()` lowercasing EVM+TRON+Solana+TON | `walletIdentityKeyForSlot(slot, value)` per slot |
| `routes/trustwallet.ts` (**SQL** twin) | `LOWER(COALESCE(trust_wallet_tron,'')) = ?` ×3 | EVM keeps `LOWER()=LOWER()`; TRON/Solana/TON compared exactly (BINARY collation), values bound raw |

Left case-folding **with justifying comments**: EVM ABI topic padding, EVM log topics, EVM-only provider queries (Moralis/Bitquery), EVM signature recovery, `dex/evm-tx.ts`, and `LOWER(tx_hash)` where the id is hex.

### 4. Two shipped demo seeds were not addresses (data repaired, matcher not loosened)

`0x5a52E96BACdabb82fd05763E25335261B270Efcb` failed EIP-55 → corrected case, **same account**. `EQC8zQ7tP4M9R3nL2xH5V8bW6aJ1dK9fY0sG3uN4cM7pQ2z` was 47 chars, not a TON address → replaced with `EQDI9KHZK35QY/Go1MK55/OhXYwrTm8anTx7Xi+KTRybbquf` (workchain 0, bounceable, CRC16 verified). Seed matching now goes through one chain-scoped index: `findCuratedSmartSeed(chainId, wallet)` keyed `${canonical network}|${identity}`; `isCuratedSmartSeedWallet()` delegates. **A test had pinned the defect** (`isCuratedSmartSeedWallet(seedWallet.toUpperCase()) === true` for a Solana seed) — migrated to `false` with an EVM positive control added; the fix was not reverted to satisfy it.

### 5. §6 — the allowlist is now literal

`inspectCustomWalletInput` refuses **any** key outside `walletAddress`/`chainId`/`displayName`; `CustomWalletInputResult` gained `unknownFields`; the route returns **400 `UNKNOWN_FIELDS_NOT_ACCEPTED`** naming them and echoing `allowedFields`. QA's `nested:{sourceReceipt:{}}` body: 200 → 400, nothing persisted. The seven known evidence fields keep `EVIDENCE_FIELDS_NOT_SETTABLE` (QA's original finding re-proven). Output is still rebuilt from allowed fields only; wrong-typed allowed fields are dropped, never coerced. Real clients unaffected (web/Android send exactly the three).

### 6. Tests and gates (all executed, all green)

* New: `qa009-pt08-wallet-identity` **30**, `qa009-wallet-identity-sweep` **21** (incl. the real SQL predicate on a real D1 after 61 migrations + source guards), `qa009-section6-custom-wallet-contract` **10** (validator + real worker over HTTP with JWT, no-persist, provenance).
* Migrated: the three legacy PT-08 suites now use **real per-chain addresses** (the old fixtures were not addresses on any chain), helpers derive the wallet from the chain under test, pinned code count 13 → 14, policy pin bumped ⇒ **75/75**.
* Full gate: typecheck 0 · `npm test` **445 tests / 60 files** exit 0 (`TEST-QA009R4.txt`) · D1 **61/61** fresh state · contrast **605/0** · version guard "✓ 11.7.5" · web build ✓ · Android 115 files · extensions 423,669 / 423,677 / 423,745 B.
* Live PAPER worker (`wrangler dev --ip 0.0.0.0 --port 8799`, fresh migrated state): **`reverify-qa009` 38/38** (new probe: identity source invariants + §6 HTTP matrix + "no reachable path verifies"), `reverify-qa008` 26/26, `reverify-qa007` 23/23, smoke 26/26 ⇒ **113 HTTP checks, 0 failures**. Disclosed artifact: an immediate second probe run hits the register rate limiter (429) — the published log is one clean run on a fresh instance.

### 7. Environment incident (fifth of its kind) and recovery

At the start of the round the workspace had regressed again: HEAD `c664065`, the `v11.7.4-qa008-r3` tag object gone, 110 dirty paths (R3's committed work sitting as uncommitted changes). Recovered from `exports/dollarino-postfreeze-qa008r3.bundle` (sha256 `534a8862…a061`, verified before use): `git bundle list-heads` → `git fetch <bundle> 'refs/heads/main:refs/recovered/main' 'refs/tags/v11.7.4-qa008-r3:…' 'refs/tags/v11.7.3-qa007-r2:…'` → `git update-ref refs/heads/main ab66a7f…` → `git update-ref -d refs/recovered/main` → `git symbolic-ref HEAD refs/heads/main` → `git reset -q` → `chmod 755 scripts/{deploy-production.sh,build-release-manifest.py}` (mode-only diffs). Re-proved: HEAD `ab66a7f`, tag → `63d7761`, `--verify-tag v11.7.4-qa008-r3` **IDENTICAL** 620/620, and `git status --porcelain` showing **only** this round's work. Toolchain rebuilt (Node v22.23.5 into `/home/user/.nodedl`, `npm ci`, TypeScript 5.9.3 verified through `node_modules`, not the `tsc` shim).

### 8. Explicitly NOT done / NOT tested

No verification pipeline exists ⇒ no receipt was ever fetched, no chain/RPC/explorer call happened, no on-chain read or write. QA acceptance (d) (positive + negative end-to-end with traceable read-only provenance) **could not be executed** and stays open as `QA009-E2E` — a precondition for enabling a pipeline, not a defect in this build. No `git push` (owner, `D14-PUSH-KIT-QA009R4.md`), no deploy, no Gradle/APK, no extension install, no device/keyboard/touch/safe-area/orientation test, no browser ⇒ no DOM verification of the new Persian reason strings (present in the source table and in API payloads only). FTU-01…09 and VD-01…24 untouched. New ledger items: `QA009-E2E`, `QA009-ASSET` (`LOWER(token_address)` in three queries — asset identity, needs its own review), `QA009-TONSQL` (friendly ≢ raw in SQL; equally true before), `QA009-DOC-CJK` (one `U+300D` glyph in the frozen `DEPLOY-CLOUDFLARE-V11.7.4.md`; not edited, corrected in the V11.7.5 copy and disclosed).

---

## DEV-014 — اجرای تحویل درایو QA-009 R4 (همان پوشه‌ها و همان لینک عمومی) (2026-12-01)

**ورودی:** `drive-handoff-plan-QA009R4.json` (خروجی `scripts/prepare-drive-handoff.py --tag v11.7.5-qa009-r4 --round QA009-R4 --version 11.7.5 --prev-round QA008-R3`) با نتیجهٔ `READY FOR HANDOFF`: تطابق ZIP↔تگ IDENTICAL، inventury کامل، و جاروی secret با **۰ برخورد سخت** روی همهٔ artifactها شامل تک‌تک اعضای ZIPها.

**اجرا (به ترتیب):**
1. `list_files` روی هر سه پوشه — تنها منبع idها؛ هیچ idی حدس زده نشد.
2. **۱۸ تغییرنام** `[SUPERSEDED-QA008-R3] …` (۱۱ در docs، ۴ در source، ۳ در extensions) — تغییرنام، نه حذف؛ sharing دست‌نخورده.
3. آپلود باینری‌ها: ZIP کامل (تگ‌دقیق، ۶۳۸ عضو)، ZIP پروژهٔ اندروید، باندل تگ‌دقیق، سه ZIP افزونه.
4. آپلود مستندات: بستهٔ شواهد، گزارش دور، یادداشت handoff، کارلاگ (همین نسخه)، دفتر موارد باز، کیت D14، فرم D12، رویهٔ کلادفلر V11.7.5، و plan JSON.
5. دو سند دور-مستقل (`DRIVE-HANDOFF-PROCEDURE.md` و `DEPLOY-CLOUDFLARE.md`) **byte-identical** با نسخهٔ موجود در درایو بودند (sha256 مقایسه شد) ⇒ دوباره آپلود نشدند و تغییرنام هم نخوردند.
6. کامیت مستندات پس‌از-freeze → ساخت باندل `--all` روی همان HEAD → آپلود باندل postfreeze (یک‌بار، بدون نسخهٔ میانی).
7. manifest در دو pass (A پیش از ZIP شواهد، B پس از آن) و **آخر از همه** آپلود شد؛ جدول کامل idها فقط در `driveUploads` آن است.
8. دو کامنت روی گزارش و یادداشت handoff برای اصلاحیه‌های پس‌از-فریز (حادثهٔ بازتولید manifest فریزشدهٔ R3، نویسهٔ CJK در سند فریزشدهٔ R3، artifact نرخ‌محدودیت ۴۲۹، و بازبودن QA009-E2E).

**نتیجه:** ۱۷ آپلود جدید + ۱۸ تغییرنام + **۰ trash** در این دور (هیچ نسخهٔ میانی هم‌دور جایگزین نشد، چون ترتیب بالا زنجیرهٔ id-محور را از ابتدا قطع کرد) + ۲ کامنت. پوشه‌ها، نام پوشه‌ها و لینک عمومی همان‌های همیشگی‌اند؛ `anyoneWithLink reader` دست‌نخورده ماند (با `list_permissions` پس از اجرا تأیید شد).

**قاعدهٔ تازهٔ ثبت‌شده:** id و حجم artifactهای در-حرکت (bundle، worklog، manifest، plan) در متن اسناد نوشته نمی‌شود؛ فقط در manifest. به‌همین دلیل این بخش هیچ id و هیچ عدد حجمی از آن چهار قلم ندارد.
