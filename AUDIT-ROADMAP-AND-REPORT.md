# نقشه راه ممیزی، اصلاح و تست جامع دلارینو (بخش‌به‌بخش)

> **تاریخ شروع:** ۲۰۲۶-۱۱-۱۹  
> **دامنه پروژه:** `/home/user/Dollarino` (Frontend Web + Cloudflare Worker API + Durable Object Bot Coordinator + Telegram Bot + Core Quant Engine + Android Capacitor)  
> **روش اجرا:** ممیزی و تست دقیق بخش‌به‌بخش — پیش از اتمام کامل اصلاحات، تست‌های خودکار (Vitest) و تست واقعی مرورگر (Playwright) برای هر بخش، وارد بخش بعدی نمی‌شویم.

---

## نقشه راه ۱۰ بخشی ممیزی کل سیستم

| بخش | نام بخش | وضعیت | خلاصه حیطه بررسی و تست |
|---:|---|---|---|
| **۱** | **خانه حالت ساده (`Simple Mode Home`) + هسته حسابداری و اجرای دمو** | ✅ تکمیل و تایید شده | سوییچ دمو/واقعی، خودکار/قبلش‌بپرسه، ریست دمو، ۵ موتور همزمان، مدیریت سرمایه، اهرم، استارت/توقف، باگ پرش `$10k -> $12.5k`، رگبار ۸ ترید ۶ ثانیه‌ای، نادیده‌گرفتن `MANUAL_CONFIRM`، اجرای `MY_AI` آموزش‌ندیده، دقت اعشار میم‌کوین‌ها |
| **۲** | **خانه حالت حرفه‌ای (`Pro Mode Home`) + فید زنده و پاپ‌آپ‌ها** | ✅ تکمیل و تایید شده | نمودارها، باکس سقف سرمایه، مدیریت ریسک پیشرفته، لیست پوزیشن‌ها، اکشن‌های یکجا، پاپ‌آپ‌ها و همگام‌سازی کامل با `/live-ticks` |
| **۳** | **ترمینال معاملاتی (`TerminalPage`) و بازارها (`MarketsPage`)** | ✅ تکمیل و تایید شده | ثبت سفارش مارکت/لیمیت، چارت با Overlay، اصلاح SL/TP، بستن دستی/پله‌ای، اتصال صرافی‌ها و مبدل تومانی |
| **۴** | **هوش مصنوعی (`AiAssistantPage`) و هوش من (`MyAiPage`) + بکتست** | ✅ تکمیل و تایید شده | چت هوشمند، آنالیز تصویر چارت، آموزش قوانین `My AI`، بکتست، اجرای امن ستاپ‌ها، کنترل مدل‌های AI |
| **۵** | **دنیای دکس (`DexTrustPage`)، رادار/اسنایپر (`CopyConnectPage`/`SniperWorkbench`) و Perp DEX + Trust Wallet** | ✅ تکمیل و تایید شده | اسکنر DexScreener، اسنایپر لیستینگ و میم‌کوین (`PENDING_SIGN` cap و `peak_price_usd`)، بستن اتمیک `Perp DEX` + کارمزد `PERP_LIVE`، ایزوله‌سازی دمو/واقعی و گیت‌های `403`/`402` در Trust Wallet و یکپارچه‌سازی فرانت‌اند |
| **۶** | **کپی‌ترید هوشمند (`CopyConnectPage` / `SmartCopyV2`)** | ✅ تکمیل و تایید شده | تریدرهای تاییدشده سایت، کپی نهنگ‌ها V2، مارجین ایزوله، پله‌ای TP1/TP2/TP3، Dev-Sell Auto Exit و شبیه‌ساز دمو |
| **۷** | **پورتفولیو، تاریخچه و کارت سود (`PortfolioPage` & `WeeklyCardPage`)** | ✅ تکمیل و تایید شده | حسابداری ۵ حالت، انطباق ۱۰۰٪ آمار برد/باخت، فیلتر و خروجی CSV امن، کارمزد ۳٪ سود، تولید و استعلام کارت سود |
| **۸** | **خدمات، کیف‌پول و پلن‌ها (`Services`, `Pricing`, `FAQ`) و احراز هویت** | ✅ تکمیل و تایید شده | ثبت‌نام/ورود، OTP ایمیل، بازیابی رمز، ریفرال، کد هدیه، شارژ اعتبار کارمزد ۳٪ و خزانه، تایید حساب واقعی و حذف حساب |
| **۹** | **ربات تلگرام (`telegram/*`) و پنل مدیریت (`AdminPage`)** | ✅ تکمیل و تایید شده | منوهای کاربر/ادمین، KYC، لینک‌کد امن، دکمه تایید دستی دو مرحله‌ای، انتشار سیگنال/نتایج کانال، مدیریت کاربران |
| **۱۰** | **اپ اندروید، ریسپانسیو، امنیت و آمادگی نهایی تولید (`Production`)** | ✅ تکمیل و تایید شده | بیلد Capacitor اندروید، تست موبایل (`390×844`) بدون اسکرول افقی، امنیت کلیدها/Auth، Typecheck، بسته‌بندی نهایی |

---

## گزارش ممیزی بخش ۱: خانه حالت ساده (`Simple Mode Home`) و هسته حسابداری/اجرا

### ۱. یافته‌های جرم‌شناسی دیتابیس و کد (Root Causes تاییدشده)

در بررسی اکانت آزمایشی واقعی `usr_3f717f6fe99fa0a6ed2be705` (`Aaaaaa`) که با موجودی دمو `$10,000` وارد **حالت ساده** شد، حالت اجرا را روی **«قبلش بپرسه» (`MANUAL_CONFIRM`)** گذاشت، موتورها را روشن کرد و دکمه شروع ربات را زد، این **۷ ایراد اساسی** با شواهد دقیق در کد و جداول `bot_configs`، `trades` و `audit_logs` اثبات شد:

1. **باگ بحرانی خلق پول جعلی (`$10,000 -> $12,585.08`) بر اثر Race Condition همزمان در `paper_balance`:**
   - در `bot-do.ts` اسکن هر دسته ۴ نمادی با `Promise.all` به‌طور همزمان وارد `executeSignalForUser` می‌شد و `GET /api/trading/dashboard` نیز همزمان با `POST /api/trading/bot/start` درخواست `/tick` می‌فرستاد بدون هیچ قفل (Mutex) به ازای هر کاربر.
   - در `executor.ts` مقدار `cfgRow.paper_balance` پیش از درخواست‌های شبکه خوانده و در انتها با `UPDATE bot_configs SET paper_balance = ?` مقدار قدیمی رونویسی می‌شد.
   - **اثر واقعی روی دیتابیس:** در ثانیه `20:41:49` دو معامله `SOLUSDT` و `ETHUSDT` هر دو از `10000` خواندند، `$800` مارجین قفل کردند و هر دو `9198` نوشتند (`+$798` پول خیالی -> جمع `$10,798`). در موج دوم (`20:41:50`: `NEAR`, `LINK`, `SUI`) و موج سوم (`20:41:54`: `WIF`, `UNI`, `ZEC`) همین خطا تکرار شد تا مجموع دارایی به `$12,585.08` (`5596.52` آزاد + `6988.56` درگیر در معامله) پرش کرد، در حالی که `wallet_ledger` کاملاً خالی ماند.
   - همین الگوی غیر-اتمیک `read-modify-write` در `reconcileOpenPositionsForUser` (هم فیوچرز و هم `dex_trades` بدون بررسی `changes >= 1`)، `closeOpenPositionEarly` در `bot-do.ts`، `bot/stop`، `bot/kill-switch`، `positions/close-batch` در `trading.ts`، `listing-sniper.ts` و `smart-copy.ts` نیز وجود داشت.

2. **رگبار ۸ معامله سنگین در ۶ ثانیه (`~35,000$` حجم اسمی و قفل شدن ۶۹٪ کل موجودی):**
   - نبود قفل تک‌اجرایی (`per-user tick mutex`) و اجرای موازی ۴ نمادی در `bot-do.ts` همراه با `lookback = 2..6` کندل عقب‌گرد روی ۱۶ نماد در اولین استارت و نداشتن سقف تعداد ورودی در هر تیک (`maxNewEntriesPerTick`) باعث شد تمام ۸ اسلات `max_open_positions` ظرف ۶ ثانیه پر شوند.
   - همچنین در `bot-do.ts` متغیر `user_ai_throttle_ms` بین ۴ نماد موازی همزمان خوانده می‌شد و اثر خود را از دست می‌داد.

3. **نادیده‌گرفتن کامل حالت «قبلش بپرسه» (`MANUAL_CONFIRM`) در کیف‌پول دمو (`PAPER`):**
   - با وجود ثبت `MANUAL_CONFIRM` در ساعت `20:41:09`، ربات در `20:41:47–20:41:55` بدون پرسش از کاربر همه ۸ معامله دمو را خودکار باز کرد؛ زیرا شرط `MANUAL_CONFIRM` فقط در شاخه `LIVE + provider === 'paper'` بررسی شده بود!

4. **معامله خودکار موتور «هوش مصنوعی شخصی من» (`MY_AI`) بدون حتی یک کلمه آموزش کاربر:**
   - با روشن‌کردن سوییچ `MY_AI` از خانه ساده، یک رکورد خالی با `training_notes = ''` و `last_trained_at = NULL` ساخته می‌شد و `bot-do.ts` بلافاصله قوانین پیش‌فرض `DEFAULT_TRAINED_RULES` را اجرا کرده و ۴ معامله باز می‌کرد (`NEAR`, `LINK`, `UNI`, `ZEC`).

5. **حذف صفرهای اعشار میم‌کوین‌ها و رد سیگنال `PEPEUSDT` (`SHORT TP2 must be below TP1`):**
   - در `packages/core/src/strategies.ts` خط ۶۷۲، دقت اعشار برای قیمت‌های زیر `1` روی `6` ثابت بود؛ قیمت‌هایی مثل `PEPEUSDT (~0.0000084)` به `'0.000008'` گرد می‌شدند و `TP1` با `TP2` برابر و سیگنال با خطای `INVALID_LEVELS` رد می‌شد.

6. **عدم کسر سهم بسته‌شده در `PaperExchangeAdapter.getBalance()` و کش/همگام‌سازی ناقص پنل:**
   - `PaperExchangeAdapter.getBalance()` (`exchanges/paper.ts`) کل `margin_used` را بدون ضریب `remaining_quantity / initial_quantity` می‌خواند (پس از TP1/TP2 مبلغ قفل‌شده اضافی نشان می‌داد).
   - `App.tsx` در پولینگ ۱۲ ثانیه‌ای `/api/trading/live-ticks?poll=1` فقط `balance` و `openTrades` را آپدیت می‌کرد ولی `portfolioBreakdown` و `walletSummary` را به‌روز نمی‌کرد؛ در نتیجه `OverviewPage` برای تا ۱۲۰ ثانیه اعداد قدیمی `pb` را نمایش می‌داد.
   - `wallet/reset` و `kill-switch` و `config/reset-defaults` کش‌های `LIVE_TICKS_POLL_CACHE` و `DASHBOARD_LITE_META_CACHE` را پاک نمی‌کردند و `recommended-preview` بر خلاف `reset-defaults` فقط موجودی آزاد را ملاک می‌گرفت.

7. **ناهماهنگی UI حالت ساده در `OverviewPage.tsx`:**
   - وقتی کاربر فقط `COPY_TRADE` را انتخاب می‌کرد (`simpleModel === 'copy'`)، کل «قدم ۲: مدیریت سرمایه و اهرم» مخفی می‌شد؛ و وقتی `COPY_TRADE` را همزمان با AI/Strategy انتخاب می‌کرد، لیست تریدرهای کپی در حالت ساده دیده نمی‌شد.
   - نبود بنر وضعیت برای `MY_AI` آموزش‌ندیده و نبود صف تایید یک‌کلیکی برای حالت «قبلش بپرسه» (`MANUAL_CONFIRM`) در حالت ساده.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۱

1. **قفل اجرای تک‌کاربره و حسابداری اتمیک دمو (`apps/worker/src/services/paper-wallet.ts`, `executor.ts`, `bot-do.ts`, `listing-sniper.ts`, `smart-copy.ts`, `routes/trading.ts`, `routes/dex.ts`, `routes/trustwallet.ts`, `telegram/handler.ts`):**
   - پیاده‌سازی `runWithUserExecutionLock(userId, fn)` برای سریال‌سازی کامل باز و بسته کردن معاملات، تیک‌های `TradingBotCoordinator` و تغییرات کیف‌پول دمو.
   - جایگزینی تمامی به‌روزرسانی‌های `read-modify-write` با `atomicDebitPaperBalance` (`WHERE CAST(paper_balance AS REAL) >= ? - 0.01`) و `atomicCreditPaperBalance` همراه با ثبت خودکار دفترکل `wallet_ledger` (`recordPaperWalletLedger`).
   - اضافه شدن گارد اتمیک `AND status = 'OPEN'` و بررسی `meta.changes >= 1` در تمام مسیرهای بستن معامله (`reconcileOpenPositionsForUser` برای CEX و `dex_trades`، `closeOpenPositionEarly`، `/bot/stop`، `/bot/kill-switch`، `/positions/:id/close`، `/positions/close-batch`، `smart-copy.ts`، `telegram/handler.ts`).

2. **حذف رگبار ۶ ثانیه‌ای، بافر داشبورد، و گارد آموزش‌ندیدن `MY_AI` (`bot-do.ts`, `routes/trading.ts`):**
   - حذف اسکن موازی ۴ نمادی در `bot-do.ts` و تبدیل به حلقه ترتیبی با سقف حداکثر `2` ورودی جدید در هر تیک (`maxNewEntriesPerTick`), سخت‌تر شدن پنجره عقب‌گرد کندل شروع (`outputs.length - 2` با اختلاف `<= 0.8%`) و اعمال `DASHBOARD_TICK_COOLDOWN` (`25s`) در `GET /api/trading/dashboard`.
   - جلوگیری کامل از اجرای `MY_AI` بدون آموزش کاربر (`last_trained_at` یا `training_notes` غیرخالی)، حذف Fallback روی `computeStrategySignals` و ارسال فیلد `myAiTrained` به فرانت‌اند.

3. **پشتیبانی کامل از حالت «قبلش بپرسه» (`MANUAL_CONFIRM`) در دمو و وب (`executor.ts`, `bot-do.ts`, `listing-sniper.ts`, `routes/trading.ts`, `telegram/handler.ts`):**
   - تمام سیگنال‌های خودکار (ربات/AI/اسنایپر) در حالت `MANUAL_CONFIRM` (حتی در حساب دمو) با وضعیت `PENDING_CONFIRM` صف‌بندی و به وب و تلگرام ارسال می‌شوند؛ بدون تایید کاربر معامله‌ای باز نمی‌شود.
   - افزوده شدن اندپوینت‌های `POST /api/trading/signals/:id/confirm` (با قفل idempotent روی `status = 'CONFIRMING'`) و `POST /api/trading/signals/:id/dismiss` همراه با کارت تایید/رد یک‌کلیکی در خانه ساده.

4. **دقت اعشار میم‌کوین‌ها و همگام‌سازی زنده حسابداری (`packages/core/src/{tpsl,strategies,tv-alerts}.ts`, `exchanges/paper.ts`, `routes/trading.ts`, `apps/web/src/{App,pages/OverviewPage}.tsx`):**
   - افزوده شدن `priceDecimalsFor(price)` (تا ۱۰ رقم اعشار برای ارزهای زیر `$0.0001` مثل `PEPE`) و به‌کارگیری آن در `strategyOutputToDollarinoSignal` و `tv-alerts.ts`.
   - اصلاح `PaperExchangeAdapter.getBalance()` برای محاسبه سهم باقیمانده پوزیشن‌های بسته‌شده پله‌ای + مارجین باز DEX و Copy.
   - افزودن `liveAccounting` (با ۰ کوئری D1 اضافه) به `GET /api/trading/live-ticks` و همگام‌سازی آن با `portfolioBreakdown`، `capitalSummary` و `walletSummary` در `App.tsx`؛ ابطال کش در `PATCH /config`، `config/reset-defaults`، `wallet/reset` و `kill-switch`؛ اصلاح `recommended-preview` با `resolveUserCapitalSummary`.
   - بهبود UI خانه ساده (`OverviewPage.tsx`): چیپ‌های شفاف «آزاد / در معامله / سود-زیان باز» زیر موجودی، نمایش دائمی قدم ۲ کنار کپی‌ترید، هشدار `MY_AI` آموزش‌ندیده، کارت‌های `PENDING_CONFIRM` و گزینه اختیاری `closeOpenPaper` در ریست دمو.

### ۳. تاییدیه تست‌های بخش ۱ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web):** `0` خطا.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (۲۸ فایل تست شامل فایل جدید `section1-demo-accounting-and-engines.test.ts`):** `150/150` پاس (`0` خطای همزمانی و حسابداری).
- **Playwright Live E2E (Chromium `1440×900` و `390×844`):** چیپ‌های Free/Locked/Unrealized، هشدار `MY_AI` آموزش‌ندیده، همزمانی `COPY_TRADE + قدم ۲`، صف `PENDING_CONFIRM` و تایید واقعی معامله، و ریست دمو با `closeOpenPaper` (`$5,000`) با `0px` اسکرول افقی و `0` خطای سرور (`5xx`) تایید و اسکرین‌شات‌ها بازبینی شد.

---

## گزارش ممیزی بخش ۲: خانه حالت حرفه‌ای (`Pro Mode Home`) + فید زنده و پاپ‌آپ‌ها

### ۱. یافته‌های ممیزی کد و تست مرورگر (Root Causes تاییدشده)

1. **اسکن فوری هوش مصنوعی (`POST /api/trading/ai-scan-now`) حالت `MANUAL_CONFIRM` را دور می‌زد:**
   - با کلیک کاربر روی دکمه «شکار و اجرای فوری AI» در حالت حرفه‌ای (`OverviewPage.tsx`)، اگر `trade_execution_mode === 'MANUAL_CONFIRM'` و حساب روی دمو (`PAPER`) بود، اسکن فوری بدون صف‌بندی تایید معامله را مستقیم باز می‌کرد و پاسخ فرانت‌اند پیام `اسکن فوری با موفقیت اجرا شد` بدون اطلاع از تعداد سیگنال‌های در انتظار تایید نمایش می‌داد.

2. **بستن یکجا در `POST /api/trading/bot/stop` و `POST /api/trading/bot/kill-switch` فقط پوزیشن‌های CEX را می‌بست:**
   - در حالت حرفه‌ای که کاربر همزمان پوزیشن‌های **DEX (`dex_trades`)**، **کپی‌ترید (`copy_positions_v2`)** و **Perp DEX (`perp_dex_orders`)** باز دارد، زدن «توقف و بستن همه‌چیز» یا **Kill Switch** فقط `trades` را می‌بست و پوزیشن‌های باز DEX / Copy / Perp DEX همچنان قفل و فعال می‌ماندند، ضمن اینکه عملیات زیر `runWithUserExecutionLock` سریال‌سازی نشده بود و ریسک تداخل با `LIVE_TICKS_CACHE` داشت.

3. **دقت ویرایش TP/SL و ابطال کش زنده در `PATCH /api/trading/positions/:id/tpsl`:**
   - در فرم ویرایش `SL/TP1/TP2/TP3` کارت پوزیشن‌های حالت حرفه‌ای، ذخیره مقادیر تهی `tp2`/`tp3` به‌درستی مدیریت نمی‌شد و بک‌اند `PATCH /positions/:id/tpsl` اعتبارسنجی عددی دقیق (`SL` در سمت صحیح نسبت به جهت `LONG/SHORT`، ترتیب منطقی `TP1 -> TP2 -> TP3`) و ابطال فوری `invalidateLiveTicksCache` را انجام نمی‌داد.

4. **کمبود همگام‌سازی زنده حسابداری ۵ موتوره، نمایشگر `Trust Wallet` حرفه‌ای و هشدار `MY_AI`:**
   - کارت کیف‌پول حرفه‌ای (`.ios-wallet-card`) و جدول تراز ۵ موتوره باید لحظه‌به‌لحظه با `portfolioBreakdown` و `/api/trading/live-ticks` همگام باشد و هنگام تغییر `executionMode` (انتقال سریع بین شبیه‌ساز دمو و Trust Wallet واقعی در حالت حرفه‌ای)، پورتال و دراور Trust Wallet بدون خطا باز شوند.
   - اعشار قیمت‌ها در کارت پوزیشن‌های حالت حرفه‌ای برای توکن‌های خرد/میم‌کوین باید از `priceDecimalsFor(price)` استفاده می‌کرد.
   - زنگوله اعلان‌ها (`Layout.tsx`) باید با دریافت نوتیفیکیشن/پاپ‌آپ جدید به‌صورت زنده از طریق `loadNotifications()` به‌روزرسانی و علامت خوانده‌شدن (`POST /api/trading/notifications/read`) را ثبت می‌کرد و با بستن کشو `backdrop` مسدود نمی‌ماند.
   - باگ CSS موبایل (`390×844`) در تست بصری واقعی: گریدهای `Hero` حالت حرفه‌ای و نوار سوییچ دمو/تراست‌ولت با `inline-flex` بدون `flex-wrap` و نبود `grid-cols-1` / `min-w-0` باعث بریدگی افقی کارت‌ها و متن هدر در موبایل می‌شدند.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۲

1. **یکپارچه‌سازی `bot/stop` و `bot/kill-switch` زیر قفل کاربر (`apps/worker/src/routes/trading.ts`):**
   - هر دو اندپوینت زیر `runWithUserExecutionLock(userId)` قرار گرفتند تا در صورت `closePositions = true` (یا `kill-switch`), تمام پوزیشن‌های باز در **۴ موتور** (`trades`، `dex_trades`، `copy_positions_v2` با فیلتر دمو/واقعی، و `perp_dex_orders`) با گارد اتمیک بسته و مارجین + PnL دمو به `paper_balance` برگردانده شوند، گزارش تجمیعی `closedDexPositions` / `closedCopyPositions` / `closedPerpPositions` برگردد، و `invalidateLiveTicksCache(userId)` بلافاصله فراخوانی شود.

2. **اصلاح اسکن فوری AI (`POST /api/trading/ai-scan-now`) و دقت ویرایش `PATCH /positions/:id/tpsl` (`apps/worker/src/routes/trading.ts`, `apps/web/src/pages/OverviewPage.tsx`):**
   - رعایت کامل `MANUAL_CONFIRM` در اسکن فوری AI و ثبت سیگنال‌ها با وضعیت `PENDING_CONFIRM` به‌همراه نمایش کارت صف تایید در حالت حرفه‌ای و بازگرداندن شمارنده‌های شفاف (`queuedPendingConfirmCount`, `openedCount`).
   - سخت‌سازی اعتبارسنجی `PATCH /api/trading/positions/:id/tpsl`، پشتیبانی از حذف امن `tp2`/`tp3` (`null`) و ابطال فوری `LIVE_TICKS_CACHE`.
   - اتصال فرم «تنظیمات پیشرفته مدیریت سرمایه و اهرم»، presetهای بودجه `$500` تا `FULL_BALANCE`، گارد `onReqRiskRef`، و نمایشگر `priceDecimalsFor` در کارت پوزیشن‌های Pro.

3. **همگام‌سازی اعلان‌ها، پاپ‌آپ‌ها، سوییچ `Trust Wallet` حرفه‌ای و رفع کامل بریدگی موبایل (`apps/web/src/{App,components/Layout,components/QuickWidgetsBar,pages/OverviewPage}.tsx`, `apps/worker/src/routes/trustwallet.ts`):**
   - رفع کامل بریدگی `Hero` حالت حرفه‌ای در موبایل `390×844` با افزودن `grid-cols-1`، `min-w-0`، `grid-cols-2 sm:grid-cols-4` برای آمار Hero و کارت‌های ۵ موتوره، رپ‌شدن سوییچ `Paper / Trust Wallet` در `.ios-wallet-card` و کنترل پدینگ/overflow.
   - تکمیل تعامل `QuickWidgetsBar` (سوییچ سریع حالت، رادار، Kill Switch)، Ack پاپ‌آپ‌ها (`POST /api/trading/popups/:id/ack`)، رفرش زنده زنگوله (`loadNotifications` + `POST /api/trading/notifications/read`)، و بازشدن دراور/مودال Trust Wallet حرفه‌ای.

---

### ۳. تاییدیه تست‌های بخش ۲ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web) + Production Build (`apps/web`):** `0` خطا و بیلد موفق `1760` ماژول در `7.86s` پس از آخرین تغییر.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (۲۹ فایل تست شامل فایل جدید `section2-promode-actions-and-popups.test.ts`):** `153/153` پاس (`multi-engine stop/kill`, `strict TP/SL patch validation`, `ai-scan-now MANUAL_CONFIRM queueing`).
- **Playwright Live E2E (`/tmp/pw/verify-section2.mjs` روی Chromium واقعی `1440×900` و `390×844`):**
  - تست کامل ۱۱ مرحله‌ای (`Signup -> Pro Hero 4 Stats -> MY_AI & STRATEGY Engines + Un-trained Warning -> $500 Budget & FULL_BALANCE & Market Scope -> Start Auto-Trading -> Instant AI Scan -> 4 Multi-Mode Open Positions -> PATCH /positions/:id/tpsl -> Stop & Close All -> QuickWidgetsBar & Kill Switch -> Popup Ack & Bell Read -> Trust Wallet Drawer -> Mobile 390×844`).
  - نتیجه نهایی پس از اصلاح موبایل: `overflowPx: 0`، `clippedCount: 0`، `consoleErrorsCount: 0`، `pageErrorsCount: 0`، `api5xxCount: 0` (همراه با بازبینی بصری اسکرین‌شات‌های دسکتاپ و موبایل `/tmp/pw/sec2-mobile-pro.png`).

---

## گزارش ممیزی بخش ۳: ترمینال معاملاتی (`TerminalPage`) و بازارها (`MarketsPage`)

### ۱. یافته‌های جرم‌شناسی دیتابیس و کد (Root Causes تاییدشده)

1. **ناهمخوانی ستون `pending_orders.price` با `po.limit_price` و نمایش `@ $undefined`:**
   - جدول `pending_orders` (`migrations/0002_strategy_flow.sql`) قیمت سفارش لیمیت را در ستون `price` ذخیره می‌کرد، در حالی که `GET /api/trading/dashboard`، `types.ts`، `TerminalPage.tsx` و `OverviewPage.tsx` همگی `po.limit_price` را می‌خواندند و علاوه بر `@ $undefined`، فیلتر `AND mode = ?` نیز در کوئری `/dashboard` غایب بود.
   - ستون‌های `market_type`، `margin_pct` و `margin_mode` روی `pending_orders` وجود نداشتند و هنگام پرشدن لیمیت در `executor.ts` از رده خارج می‌شدند.

2. **ریزش `LIMIT -> MARKET`، پرشدن جعلی با قیمت `0` و کف غلط مارجین `0.5%`:**
   - در `executor.ts` بررسی `livePx > 0` پیش از شرط `livePx <= target` برای سفارش‌های `LONG` وجود نداشت (در قطعی موقت تیکر `0`، سفارش لیمیت به‌اشتباه در جا پر می‌شد!) و `marginPctOverride` به جای `0.1%` روی `0.5%` قفل شده بود.
   - همچنین در `exchanges/paper.ts` و `exchanges/markets.ts` مقادیر ثابت `FALLBACK_PRICES` و `FALLBACK_MARKETS` بدون enrich زنده در `MARKET_CACHE` کش می‌شدند و در قطعی بالادستی قیمت تخیلی (`$72,000` / `$63,000`) برمی‌گرداندند.

3. **باگ‌های واقعی کاربری در `TerminalPage.tsx` (به‌ویژه در `LIMIT` و بستن پله‌ای و حالت ساده):**
   - دکمه‌های «خودکار»، «اصلاح فوری» (`slConflict`) و `switchTicketTpSlMode('PCT')` هنگام سفارش `LIMIT` به‌جای `refEntry` (قیمت ورود لیمیت)، همچنان نسبت به `lastPx` (قیمت لحظه‌ای بازار) محاسبه می‌کردند!
   - هنگام تغییر از `LIMIT` به `MARKET`، سطوح `SL/TP` قدیمی لنگرشده روی قیمت لیمیت پاک/بازمحاسبه نمی‌شدند و ثبت سفارش مارکت با خطای `400 Bad Request` رد می‌شد.
   - نمایشگر فشار دفتر سفارش‌ها (Order Book Imbalance Bar) مقدار علامت‌دار `imbalancePct` (`-100..+100`) بک‌اند را مستقیم به عنوان سهم `0..100%` نمایش می‌داد و در بازبینی بصری اسکرین‌شات موبایل مقادیر غلط **`-7% / 107%`** نشان داد!
   - حالت ساده ترمینال فاقد کارت معاملات باز و پورتال `Edit TP/SL` بود، قابلیت بستن پله‌ای (`۲۵٪ / ۵۰٪`) در ترمینال و بک‌اند (`POST /api/trading/positions/:id/partial-close`) وجود نداشت، و مودال `ConfirmTradeSheet` همیشه عنوان `FUTURES` نشان می‌داد حتی برای `SPOT`.

4. **دقت اعشار میم‌کوین‌ها، جستجوی فارسی و مبدل تومانی در چارت و `MarketsPage`:**
   - نمودارهای `CandlestickChart.tsx` و `TvSuperChart.tsx` و جدول `MarketsPage.tsx` برای ارزهای زیر `$1` مثل `PEPE` دقت ۲ رقمی محور قیمت داشتند؛ همچنین جستجوی فارسی نام ارزها (مثل «پپه» -> `PEPE`) و کارت مبدل لحظه‌ای تومان/تتر/رمزارز (`tomanConverterCard`) روی `MarketsPage` کامل نشده بود.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۳

1. **مهاجرت D1 و سخت‌سازی اندپوینت‌های لیمیت، بستن پله‌ای و اسپات (`migrations/0058_v1196_pending_orders_market_and_margin.sql`, `apps/worker/src/routes/trading.ts`, `apps/worker/src/engine/executor.ts`):**
   - افزودن ستون‌های `market_type`، `margin_pct` و `margin_mode` به `pending_orders` و اعمال روی D1 محلی.
   - اصلاح کوئری `/api/trading/dashboard` با `price AS limit_price` + فیلتر `AND mode = ?` و هم‌ترازی `PendingOrderRow` در `apps/web/src/lib/types.ts`.
   - پیاده‌سازی اندپوینت اتمیک `POST /api/trading/positions/:id/partial-close` (`1%..99%` با `runWithUserExecutionLock`، ثبت دقیق دفترکل `wallet_ledger` و ابطال کش زنده) و گارد `SPOT SHORT`.
   - سخت‌سازی `POST /api/trading/orders/manual`، `DELETE /api/trading/pending/:id` و منطق پرشدن `pending_orders` در `executor.ts` (`livePx > 0`، کف `0.1%` مارجین، حفظ `market_type`/`margin_pct`، و لاگ `'CANCELLED'`).
   - حذف بازگشت داده جعلی `FALLBACK_PRICES` از `exchanges/paper.ts` و تگ کردن `priceSource: 'FALLBACK'` در `exchanges/markets.ts` بدون کش‌شدن در قطعی بالادستی.

2. **تکمیل کامل `TerminalPage.tsx` (Pro + Simple) و کامپوننت‌های چارت/سفارش (`CandlestickChart.tsx`, `TvSuperChart.tsx`, `ConfirmTradeSheet.tsx`):**
   - پشتیبانی کامل `priceDecimalsFor` روی محور Y و تولتیپ `CandlestickChart` و `TvSuperChart` (تضمین نمایش دقیق تا ۱۰ رقم اعشار برای `PEPE` و `SHIB`) و عرض بهینه `w-9 sm:w-10` در موبایل.
   - اصلاح محاسبه `SL/TP` نسبت به `refEntry` در سفارش‌های `LIMIT` (دکمه‌های «خودکار»، «اصلاح فوری» و `switchTicketTpSlMode`) + بازنشانی هوشمند `SL/TP` هنگام سوییچ `LIMIT -> MARKET`.
   - اصلاح فرمول سهم خریدار/فروشنده نوار عمق دفتر سفارش‌ها به `(100 + rawImb) / 2` (`0%..100%` دقیق در دسکتاپ و موبایل، بدون `-7% / 107%`).
   - افزودن کارت معاملات باز و پورتال `Edit TP/SL` به حالت ساده ترمینال، دکمه‌های بستن پله‌ای `۲۵٪ / ۵۰٪` در هر دو حالت ساده و حرفه‌ای، پاس‌دادن `marketType` واقعی به `ConfirmTradeSheet` (`SPOT` در مقابل `FUTURES`)، گارد `min-w-0`، و رفع بسته قدیمی `effectiveSide`/`setAlertTarget`.

3. **تکمیل `MarketsPage.tsx` (مبدل لحظه‌ای تومانی، جستجوی فارسی و دقت اعشار):**
   - پیاده‌سازی کامل `tomanConverterCard` (تبدیل آنی دوطرفه `USDT <-> تومان <-> رمزارز` با نرخ زنده تتر ایران و انتقال تک‌کلیکی به ترمینال).
   - استفاده از `priceDecimalsFor` در `fmtPx` برای حفظ اعشار میم‌کوین‌ها (نمایش واقعی `$0.0000035400` برای `PEPEUSDT`) و جستجوی دوزبانه با `coinDisplayName(m.base, true)`.

---

### ۳. تاییدیه تست‌های بخش ۳ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web) + Production Build (`apps/web`):** `0` خطا و بیلد موفق `1760` ماژول در `8.87s` پس از آخرین تغییر.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (`30` فایل تست شامل `section3-terminal-markets.test.ts`):** `156/156` پاس در اجرای کامل بک‌اند؛ بازتایید `3/3` روی `section3-terminal-markets.test.ts` (`LIMIT` validation/fill with `livePx=0` guard/cancel، `partial-close` 50% + باقی‌مانده با `wallet_ledger`، گارد `SPOT SHORT`، `PEPEUSDT`، و `usdt-irt-rate`) پس از هم‌ترازی نوع تست با `strict` TypeScript.
- **Playwright Live E2E (`/tmp/pw/verify-section3.mjs` روی Chromium واقعی `1440×900` و `390×844`):**
  - تایید کامل در دسکتاپ و موبایل: مبدل تومانی (`200 USD <-> 58.8M IRT <-> BTC` و `50M IRT -> $170.07`)، جستجوی فارسی «پپه» (`PEPEUSDT $0.0000035400`)، نمودار `TvSuperChart`، پنل تایید `SPOT`، ثبت و لغو سفارش `LIMIT`، معامله `MARKET` + ویرایش `TP/SL` + بستن پله‌ای `۵۰٪` + بستن کامل، ساخت و حذف هشدار قیمت، خرید و بستن پله‌ای `۵۰٪` در حالت ساده ترمینال، و بررسی نوار فشار دفتر سفارش (`51% / 49%`).
  - نتیجه نهایی موبایل `390×844` در هر ۳ نما (`Terminal Simple`, `Terminal Pro`, `Markets Pro`): `overflowPx: 0`، `clippedCount: 0`، `consoleErrorsCount: 0`، `pageErrorsCount: 0`، `api5xxCount: 0` (همراه با بازبینی بصری هر ۶ اسکرین‌شات دسکتاپ و موبایل).

---

## گزارش ممیزی بخش ۴: هوش مصنوعی (`AiChatPage`/`FloatingAiChat`)، هوش من (`MyAiPage`/`InlineMyAiHub`) و بکتست (`RadarLabPage`/`StrategyIdePanel`)

### ۱. یافته‌های ممیزی کد و تست زنده (Root Causes تاییدشده)

1. **نقص پارسر آموزش فارسی، قطبیت اشتباه `RSI_ABOVE`/`RSI_BELOW` و فعال‌سازی `My AI` آموزش‌ندیده (`apps/worker/src/routes/my-ai.ts`, `packages/core/src/custom-strategy-engine.ts`):**
   - تابع `extractRulesFromConversation` اعداد فارسی/عربی (`۰-۹`, `٠-٩`)، ممیز فارسی (`٫`)، نام رمزارزهای فارسی/لاتین (`بیت کوین`/`سولانا`/`پپه`) و عبارت‌هایی مثل `اشباع فروش 30` را به‌درستی استخراج نمی‌کرد؛ همچنین فیلدهای `emaFast`/`emaSlow` و `symbols` با جفت‌های `USDT` یکسان‌سازی نمی‌شدند و در `adapter.getKlines` اگر نمادی بدون پسوند `USDT` بود (به‌علت strip-only بودن `normalizeCanonicalSymbol`) خطای نبود کندل رخ می‌داد.
   - `compileTrainedRulesToVisualDef` در `my-ai.ts` و `evaluateCustomStrategy` در `custom-strategy-engine.ts` برای شاخه فروش/اشباع خرید `RSI` با اپراتور معکوس (`RSI_BELOW` در جای `RSI_ABOVE`) خطر ایجاد سیگنال معکوس داشتند.
   - اندپوینت `POST /api/my-ai/activate` روی `My AI` آموزش‌ندیده (بدون `training_notes` و `last_trained_at`) اجازه فعال‌سازی و استارت ربات می‌داد و پرچم `isTrained` در پاسخ `/api/my-ai` صراحت نداشت تا در `MyAiPage` و `InlineMyAiHub` قابل کنترل باشد.

2. **اجرای مستقیم ستاپ‌های AI بدون تایید، کمبود مدل‌های انتخابی/BYOAI و گارد تصویر چارت (`apps/web/src/components/FloatingAiChat.tsx`, `apps/web/src/pages/AiChatPage.tsx`, `apps/worker/src/routes/chart-ai.ts`):**
   - کارت `SetupActionCard` در چت AI به جای عبور از `ConfirmTradeSheet` (تایید ورود، مارجین، اهرم، `SL` و `TP1–TP3`) و انتقال تمیز به `TerminalPage` با `TerminalTradeOverlay` (پاکسازی با «بستن overlay»)، امکان لغزش اجرا داشت و در موبایل `390×844` دکمه سبز `CTA` در کارت ستاپ رپ و کشیده می‌شد.
   - صفحه `AiChatPage.tsx` (تب مدل‌ها و BYOAI) و `POST /api/trading/ai-agent/run` در `trading.ts` به‌طور کامل با `checkPreTradeOnboardingGate` و `MANUAL_CONFIRM` (صف تایید در اسکن فوری AI) همگام نبودند و گاردهای ورودی `chart-ai.ts` (پشتیبانی `USDT`، سقف ۱۲۰۰ کاراکتر پرامپت، و خطای `422` در صورت `< 20` کندل) تکمیل نشده بودند.

3. **شکاف گارد بکتست ۹۰۰ کندل، دقت اعشار میم‌کوین‌ها و نمودار `StrategyIdePanel` (`apps/web/src/pages/RadarLabPage.tsx`, `apps/web/src/components/StrategyIdePanel.tsx`):**
   - بکتست در `RadarLabPage.tsx` برای جفت‌های با کندل کمتر از `40` یا توکن‌های با قیمت کوچک فاقد گارد شفاف خطای کافی و `priceDecimalsFor` در نمایش قیمت‌های `entry`/`SL`/`TP` بود.
   - `AreaChart` در `StrategyIdePanel.tsx` رفرنس پایه نامتوازن و ریسپانسیو گرید ناقص در عرض موبایل داشت.

4. **تست رگرسیون legacy پس از سخت‌سازی گارد آموزش‌ندیده (`apps/worker/src/__tests__/telegram-bot.test.ts:1882`):**
   - تست قدیمی `enforces strict single-engine mutual exclusion and 15m/30m radar & news cadence` بدون آموزش قبلی `My AI` مستقیماً `/api/my-ai/activate` را صدا می‌زد و پس از فعال‌شدن گارد واقعی `400 MY_AI_UNTRAINED` رد می‌شد.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۴

1. **سخت‌سازی بک‌اند هوش من، چت/ویژن چارت و گیت امنیتی عامل هوشمند (`apps/worker/src/routes/{my-ai,chart-ai,trading}.ts`, `packages/core/src/custom-strategy-engine.ts`):**
   - نرمال‌سازی کامل اعداد فارسی/عربی (`normalizeDigitsToEn`) و تشخیص نام فارسی کوین‌ها، افزودن `ensureUsdtSymbol` در `my-ai.ts` و `chart-ai.ts`، اصلاح قطبیت `RSI_ABOVE` / `RSI_BELOW` در `compileTrainedRulesToVisualDef` و `evaluateCustomStrategy`، افزودن فیلد `isTrained` به `/api/my-ai`، اعمال گارد `400 MY_AI_UNTRAINED` در `POST /api/my-ai/activate`، و انتخاب نماد تست در `/api/my-ai/backtest`.
   - اعمال سقف `1200` کاراکتر و خطای `422` برای کندل زیر `20` در `POST /api/chart-ai/analyze`، و اجبار `checkPreTradeOnboardingGate` + پشتیبانی `MANUAL_CONFIRM` در `/api/trading/ai-agent/run`.

2. **اجرای امن ستاپ‌های AI، فشرده‌سازی تصویر چارت و کنترل مدل‌ها (`apps/web/src/{App,pages/AiChatPage,pages/TerminalPage}.tsx`, `apps/web/src/components/FloatingAiChat.tsx`, `apps/web/src/lib/types.ts`):**
   - اتصال کارت ستاپ `SetupActionCard` در `DedicatedAiChatSurface`/`FloatingAiChat` به `ConfirmTradeSheet` برای تایید نهایی کاربر و ارسال `TerminalTradeOverlay` به ترمینال (نمایش خطوط ورود/SL/TP روی چارت و بنر با قابلیت حذف آنی).
   - اصلاح واکنش‌پذیری موبایل کارت ستاپ (`w-full sm:w-auto` + `whitespace-nowrap`)، افزودن `compressChartImageFile` پیش از آپلود تصویر چارت، و هم‌ترازی کنترل `ai-scan-now` (حالت پیش‌نمایش امن بدون اجرای ناخواسته)، انتخاب مدل Chat/Vision و CRUD مدل شخصی `BYOAI` (همراه با گارد SSRF سرور) در `AiChatPage.tsx`.

3. **بازطراحی تعاملی `MyAiPage`، `InlineMyAiHub`، بکتست ۹۰۰ کندل و IDE (`apps/web/src/{pages/MyAiPage,pages/RadarLabPage,components/InlineMyAiHub,components/StrategyIdePanel}.tsx`):**
   - افزودن وضعیت صریح آموزش‌دیده/آموزش‌ندیده (`isTrained`)، مسدودسازی کلید فعال‌سازی پیش از اولین قانون آموزشی با راهنمای آنی، کنترل توقف (`pause`) و انتخابگر `testSymbol` در `MyAiPage` و `InlineMyAiHub` همراه با توست هم‌زمان V11 Multi-Engine.
   - گارد `< 40` کندل و فرمت اعشاری `priceDecimalsFor` در بکتست ۹۰۰ کندل (`RadarLabPage.tsx`) و اصلاح `AreaChart` baseline + گرید موبایل در `StrategyIdePanel.tsx`.

---

### ۳. تاییدیه تست‌های بخش ۴ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web) + Production Build (`apps/web`):** `0` خطا در هر سه ورک‌اسپیس و بیلد موفق `1760` ماژول در `8.59s` پس از آخرین تغییر.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (`31` فایل تست شامل `section4-ai-myai-backtest.test.ts` و `telegram-bot.test.ts` اصلاح‌شده با پیش‌نیاز آموزش My AI):** `160/160` پاس (`31/31` فایل) — پوشش کامل گارد آموزش‌ندیده `MY_AI`, استخراج قوانین فارسی، بکتست `My AI` و `Pine Script`, کنترل BYOAI + گارد SSRF، نرمال‌سازی `Chart AI`, گیت `/ai-agent/run` و پیش‌نمایش امن `ai-scan-now`.
- **Playwright Live E2E (`/tmp/pw/verify-section4.mjs` روی Chromium واقعی `1440×900` و `390×844`):**
  - تایید کامل در ۶ گام دسکتاپ و موبایل: چت هوشمند و مدیریت مدل‌ها/BYOAI در `AiChatPage`، بررسی کارت ستاپ و `ConfirmTradeSheet` + `TerminalTradeOverlay` روی ترمینال، مسدودیت My AI آموزش‌ندیده -> آموزش فارسی -> فعال‌سازی و بکتست در `MyAiPage`، اجرای بکتست ۹۰۰ کندل (`بک‌تست ۹۰۰ کندل` -> `اجرای بک‌تست` -> `بازده خالص`) و `Pine / Python IDE` در تب `رادار و استراتژی شخصی`.
  - نتیجه نهایی دسکتاپ و موبایل `390×844`: `overflowPx: 0`، `clippedCount: 0`، `consoleErrorsCount: 0`، `pageErrorsCount: 0`، `api5xxCount: 0` (همراه با بازبینی بصری هر ۷ اسکرین‌شات `/tmp/pw/sec4-*.png`) و عدم وجود هیچ ربات فعال باقی‌مانده در `bot_configs` (`RUNNING bots: []`).

---

## گزارش ممیزی بخش ۵: دنیای دکس (`DexTrustPage`)، رادار/اسنایپر (`CopyConnectPage`/`SniperWorkbench`)، فیوچرز کیف‌پول (`PerpDexPanel`) و Trust Wallet

### ۱. یافته‌های ممیزی کد (Root Causes تاییدشده)

1. **بستن غیراتمیک و ناهماهنگی کارمزد/PnL در `Perp DEX` (`apps/worker/src/dex/perp-dex.ts`, `apps/worker/src/routes/dex.ts`):**
   - تابع `reconcilePerpDexOrders` در `perp-dex.ts` هنگام برخورد `TP/SL` به‌صورت غیراتمیک عمل می‌کرد، ریسک Race Condition داشت و فیلدهای `exit_price`، `pnl_usd`، `closed_at` و ثبت کارمزد سرور (`PERP_LIVE` via `recordProfitShareServerFee`) را به‌صورت یکپارچه پر نمی‌کرد.
   - اندپوینت `POST /api/dex/perp-orders/:id/close` بدون قفل کاربر (`runWithUserExecutionLock`) اجرا می‌شد، هنگام نبود قیمت بازار از `res.markPrice` استفاده نمی‌کرد و ثبت `PERP_LIVE` fee را یکسان انجام نمی‌داد؛ همچنین `/direct-buy` و `/perp-order` کش زنده `/live-ticks` را باطل نمی‌کردند و در `POST /direct-buy` شاخه LIVE مقدار `peak_price_usd` ذخیره نمی‌شد.

2. **شکاف ایزوله‌سازی دمو/واقعی، گیت‌های امنیتی و گارد `PENDING_SIGN` در `Trust Wallet` (`apps/worker/src/routes/trustwallet.ts`):**
   - `GET /api/trustwallet/dex-trades` معیار همسان `isPaperDexTradeRow` را با سرویس حسابداری واحد (`portfolio-accounting.ts`) به‌کار نمی‌برد.
   - `POST /api/trustwallet/dex-trades` در حالت `PAPER` کسر اتمیک `paper_balance`، بازگشت سرمایه در خطا و ثبت `wallet_ledger` را کامل نداشت و در حالت `LIVE` گیت‌های آنبوردینگ، احراز واقعی (`LIVE_VERIFICATION_REQUIRED`)، سقف بدهی `402` و ثبت `peak_price_usd` یکپارچه نبود.
   - `POST /api/trustwallet/dex-trades/:id/confirm` برای وضعیت‌های غیر `PENDING_SIGN` پاسخ صریح `409` نمی‌داد و `POST /api/trustwallet/dex-trades/:id/close` زیر `runWithUserExecutionLock` قفل نشده بود.

3. **دورزدن سقف پوزیشن و نبود `peak_price_usd` و گیت‌ها در اسنایپر (`apps/worker/src/engine/listing-sniper.ts`, `apps/worker/src/routes/trading.ts`):**
   - اسپم سفارش‌های `PENDING_SIGN` در شمارش `sniper_max_open_positions` محاسبه نمی‌شد (فقط `OPEN` شمرده می‌شد)، مقدار `peak_price_usd` در ۳ مسیر ثبت `dex_trades` اسنایپر خالی می‌ماند و `LIVE_VERIFICATION_REQUIRED` (`403`) / `FEE_SETTLEMENT_REQUIRED` (`402`) در `/sniper/scan-now` و `/sniper/buy-candidate` صراحتاً به کلاینت منتقل نمی‌شدند و کش زنده باطل نمی‌شد.

4. **ناهماهنگی UI دمو/واقعی و مسیریابی مودال‌های احراز/ریسک در فرانت‌اند (`apps/web/src/`):**
   - `DexScreenerRadarPanel.tsx` در حالت `PAPER` دکمه سوآپ را با عنوان و رفتار DApp واقعی نمایش می‌داد و خطاهای `403`/`402` را به مودال‌های ریسک و تایید حساب هدایت نمی‌کرد.
   - `CopyConnectPage.tsx` پراپ `user`/`tradingMode` و هندلر آنبوردینگ را به `DexScreenerRadarPanel` و `SniperWorkbench` نمی‌داد و رویداد `dollarino:require-risk-terms` به‌صورت سراسری در `App.tsx` مدیریت نمی‌شد.
   - `DexPortfolioPanel.tsx` همگام‌سازی آرایه خالی `[]`، وضعیت `CANCELLED` و منطق `isPaperDexTradeRow` را ناقص داشت؛ `DexTrustPage.tsx` پورتفوی کیف‌پول را پس از ذخیره/اتصال/قطع آدرس رفرش نمی‌کرد؛ `PerpDexPanel.tsx` قیمت خروج، `pnl_usd` و سطوح `tp_price`/`sl_price` را در لیست سفارش‌ها نشان نمی‌داد و `TrustWalletConnectInline.tsx` کد `warningCode === 'LIVE_VERIFICATION_REQUIRED'` را به رویداد `dollarino:open-live-verify` وصل نکرده بود.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۵

1. **سخت‌سازی اتمیک `Perp DEX` و خرید مستقیم دکس (`apps/worker/src/dex/perp-dex.ts`, `apps/worker/src/routes/dex.ts`):**
   - افزودن `recordProfitShareServerFee` و تبدیل `reconcilePerpDexOrders` به عملیات قفل‌شده و اتمیک با ثبت کامل `exit_price`، `pnl_usd`، `closed_at`، `note` و کارمزد `PERP_LIVE` (تطبیق کامل `import` `runWithUserExecutionLock` از `../services/paper-wallet.js`).
   - اتمیک‌سازی `POST /api/dex/perp-orders/:id/close` زیر `runWithUserExecutionLock` با Fallback روی `res.markPrice` و ثبت کارمزد `PERP_LIVE`؛ ثبت `peak_price_usd = entryPx` در شاخه LIVE `/direct-buy` و ابطال `LIVE_TICKS_CACHE` در `/direct-buy` و `/perp-order`.

2. **حسابداری اتمیک دمو و گاردهای LIVE در Trust Wallet (`apps/worker/src/routes/trustwallet.ts`):**
   - هم‌ترازی `GET /api/trustwallet/dex-trades` با `isPaperDexTradeRow`.
   - تکمیل `POST /api/trustwallet/dex-trades` با کسر/بازگشت اتمیک `paper_balance` + ثبت `wallet_ledger` در حالت دمو، و اجرای گیت‌های آنبوردینگ/تایید واقعی/کارمزد `402` + ثبت `peak_price_usd` در حالت `LIVE`.
   - افزودن گارد `409` روی `POST /api/trustwallet/dex-trades/:id/confirm` برای وضعیت‌های غیر `PENDING_SIGN` و اجرای `POST /api/trustwallet/dex-trades/:id/close` زیر `runWithUserExecutionLock`.

3. **سقف اسنایپر، Trailing `peak_price_usd` و گیت‌های `403`/`402` (`apps/worker/src/engine/listing-sniper.ts`, `apps/worker/src/routes/trading.ts`):**
   - احتساب هر دو وضعیت `OPEN` و `PENDING_SIGN` در سقف `sniper_max_open_positions` و ثبت `peak_price_usd` در هر سه مسیر خرید اسنایپر.
   - بازگرداندن صریح `403 LIVE_VERIFICATION_REQUIRED` و `402 FEE_SETTLEMENT_REQUIRED` در `/sniper/scan-now` و `/sniper/buy-candidate` و ابطال `LIVE_TICKS_CACHE`.

4. **یکپارچه‌سازی فرانت‌اند بخش ۵ (`apps/web/src/App.tsx`, `CopyConnectPage.tsx`, `DexScreenerRadarPanel.tsx`, `SniperWorkbench.tsx`, `DexPortfolioPanel.tsx`, `DexTrustPage.tsx`, `PerpDexPanel.tsx`, `TrustWalletConnectInline.tsx`):**
   - نمایش «سوآپ دمو (کیف‌پول)» / «Demo Swap» بدون ریدایرکت خارجی DApp در حالت `PAPER` روی `DexScreenerRadarPanel` همراه با هندلینگ `403`/`402` و مسیریابی سراسری `dollarino:require-risk-terms` در `App.tsx`.
   - اتصال `SniperWorkbench` و `TrustWalletConnectInline` به رویدادهای `LIVE_VERIFICATION_REQUIRED` (`dollarino:open-live-verify`)، همگام‌سازی کامل `DexPortfolioPanel` (از جمله `[]`، `CANCELLED` و فیلتر `isPaperDexTradeRow`)، رفرش خودکار پورتفوی Trust Wallet در `DexTrustPage.tsx` پس از ذخیره/اتصال/قطع آدرس، و نمایش `exit_price`، `pnl_usd` و `tp_price`/`sl_price` در `PerpDexPanel.tsx`.

---

### ۳. تاییدیه تست‌های بخش ۵ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web) + Production Build (`apps/web`):** `0` خطا و بیلد موفق `1760` ماژول در `9.12s`.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (`32` فایل تست شامل فایل جدید `section5-dex-sniper-trust.test.ts` و هر ۸ سوئیت مرتبط با DEX/Sniper/Perp/Trust Wallet):** `163/163` پاس (`32/32` فایل) — پوشش کامل `reconcilePerpDexOrders` اتمیک + کارمزد `PERP_LIVE`، ایزوله‌سازی دمو/واقعی و گارد `409` `/confirm`، سقف `PENDING_SIGN` و `peak_price_usd` در اسنایپر، و گیت‌های `403`/`402`.
- **Playwright Live E2E (`/tmp/pw/verify-section5.mjs` روی Chromium واقعی `1440×900` و `390×844`):**
  - تایید کامل در ۷ گام دسکتاپ و موبایل: ذخیره آدرس چندزنجیره‌ای Trust Wallet و دریافت پورتفوی واقعی آن‌چین (`$135,085.46`) در `DexTrustPage`، اجرای «سوآپ دمو (کیف‌پول)» بدون بازشدن پنجره خارجی + «خرید مستقیم در سایت» + مودال «تحلیل هوشمند AI» روی رادار `DexScreener` (`$10,000 -> $9,925` لحظه‌ای)، `SniperWorkbench` (فیلتر ۵ دقیقه + اسکن زنده)، ثبت و بستن سفارش `LONG BTC` در `PerpDexPanel`، مشاهده نشانگر «دمو (شبیه‌ساز)» و بستن معامله در `DexPortfolioPanel` (`آزاد: $9,950 · درگیر: $50 · کل: $10,000`)، و بررسی تمام نماهای موبایل `390×844`.
  - نتیجه نهایی دسکتاپ و موبایل `390×844`: `overflowPx: 0`، `clippedCount: 0`، `consoleErrorsCount: 0`، `pageErrorsCount: 0`، `api5xxCount: 0` (همراه با بازبینی بصری ۸ اسکرین‌شات `/tmp/pw/sec5-*.png`) و عدم وجود هیچ ربات فعال باقی‌مانده در `bot_configs` (`RUNNING bots: []`).

---

## گزارش ممیزی بخش ۶: کپی‌ترید هوشمند (`CopyConnectPage`, `OverviewPage` & `SmartCopyProHub` / `SmartCopyV2`)

### ۱. یافته‌های ممیزی کد و تست مرورگر (Root Causes تاییدشده)

1. **نقص حسابداری پله‌ای (`CLOSE_50`)، قفل غیربازورود `runWithUserExecutionLock` و همپوشانی مارجین قانون (`apps/worker/src/dex/smart-copy.ts`, `routes/copy-trade.ts`, `routes/trading.ts`):**
   - `POST /api/copy-trade/positions-v2/:id/action` برای `CLOSE_50` زیر قفل کاربر (`runWithUserExecutionLock`) قفل نبود و ریسک تداخل با `CLOSE` همزمان یا ریست دمو داشت؛ همچنین `partialCloseCopyPositionV2` برای آزادسازی کسری مارجین (`used_margin_usd`) و بازگرداندن دقیق `margin_usd` در `wallet/reset` و `kill-switch` همگام‌سازی نشده بود.
   - `closeCopyPositionV2` در `smart-copy.ts` نباید خود `runWithUserExecutionLock` را بگیرد زیرا توسط `trading.ts` (`bot/stop`, `kill-switch`, `close-batch`) از داخل قفل فراخوانی می‌شد (Deadlock غیربازورود).
   - `reconcileCopyPositionsV2` به‌جای `LEFT JOIN copy_follow_rules` از `INNER JOIN` استفاده می‌کرد که باعث توقف رصد TP/SL بعد از حذف قانون تریدر می‌شد؛ پارس تاریخ UTC روی `created_at` بدون نرمال‌سازی منطقه زمانی (`parseUtcMs`) بود و مقدار `break_even_pct = 0` یا `trailing_activate_pct = 0` باعث تریگر کاذب Break-Even/Trailing Stop می‌شد.

2. **گیت‌های ناقص `enforceLiveVerificationOrFail`، `409` و آدرس ۴۰۴ کارت سود کپی‌ترید (`apps/worker/src/dex/smart-copy.ts`, `routes/copy-trade.ts`, `telegram/handler.ts`):**
   - در `executeSmartCopySignalForRule` از پراپرتی نادرست روی `enforceLiveVerificationOrFail` به‌جای `liveVer.errorFa` استفاده می‌شد؛ گیت‌های پیش‌شرط آنبوردینگ در `/copy-now` و `/test-signal` کامل نبودند و وضعیت غیرمجاز در `/positions-v2/:id/action` گارد صریح `409` نمی‌داد.
   - **باگ ۴۰۴ کشف‌شده در تست زنده مرورگر (Playwright):** اندپوینت `POST /api/copy-trade/positions-v2/:id/profit-card` آدرس اشتباه `/api/public/cards/${cardId}/image` (که همیشه `404` می‌داد) را برمی‌گرداند به جای روت واقعی `/api/public/card-image/${cardId}` در `index.ts`؛ علاوه بر این، فیلدهای `trade_source = 'COPY'`، `entry_price`، `exit_price`، `chain_id` و `token_address` را در `verified_profit_cards` ثبت نمی‌کرد و برای ردیف‌های `PAPER` برچسب `PAPER` را دقیق تشخیص نمی‌داد (`isPaperCopyPositionRow`).
   - در `telegram/handler.ts` کال‌بک `cpos_act:` زیر `runWithUserExecutionLock` قفل نبود و از نام ستون نادرست یا قیمت غیرزنده در خروج استفاده می‌کرد.

3. **شکاف هم‌ترازی UI حالت دمو، لیست مارجین تریدرها و باگ رفرش (`apps/web/src/`):**
   - در `SmartCopyProHub.tsx` هنگام بازکردن مودال قانون برای کاربر در حالت `PAPER` (`tradingMode === 'PAPER'`)، فرم جدید به اشتباه روی `'TRUST_ONE_CLICK'` پیش‌فرض می‌شد و بج کارت تریدر فعال عبارت `'Trust 1-Click'` یا `'Auto Vault 24/7'` نشان می‌داد به جای `'دمو شبیه‌ساز'`!
   - `CopyConnectPage.tsx` بنر تایید معامله معلق (`pendingConfirmations` -> `confirm-publish`)، همگام‌سازی `riskForm`، نمایش مقدار `$25` در `ProDropdown` مارجین تریدر (`min_allocation_usd = 25` که خالی دیده می‌شد!) و رفرش پنل پس از اکشن‌ها (`onRefreshDashboard`) را ناقص داشت؛ همچنین `CopyPositionV2Item['status']` در `types.ts` مقدار `'CANCELLED'` نداشت و ورودی قرارداد توکن در موبایل تمام‌عرض نبود.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۶

1. **موتور اتمیک کپی هوشمند و رصدگر (`apps/worker/src/dex/smart-copy.ts`, `apps/worker/src/engine/copy-mirror.ts`, `apps/worker/src/telegram/handler.ts`):**
   - پیاده‌سازی و صادرات `partialCloseCopyPositionV2`، قفل‌زنی بیرونی در route/cron/handler و بدون-قفل ماندن `closeCopyPositionV2` (پیشگیری از Deadlock در `bot/stop` و `kill-switch`)، رفع `liveVer.errorFa` در گیت LIVE، و پارس دقیق تاریخ `parseUtcMs`.
   - تغییر `reconcileCopyPositionsV2` به `LEFT JOIN`، گارد `> 0` برای `break_even_pct` و `trailing_activate_pct` و قفل به ازای هر پوزیشن؛ هماهنگ‌سازی `copy-mirror.ts` و `telegram/handler.ts` (`cpos_act:` با قفل کاربر، `margin_usd` و قیمت لحظه‌ای فروش).

2. **سخت‌سازی مسیرهای کپی‌ترید، گاردهای `409` و رفع ۴۰۴ تصویر کارت سود (`apps/worker/src/routes/{copy-trade,trading}.ts`):**
   - اعمال گیت‌های آنبوردینگ روی `copy-now` و `test-signal`، افزودن گارد صریح `409` روی اکشن‌های غیرمجاز `positions-v2/:id/action`، قفل یکنواخت `CLOSE_50`/`CLOSE` با `invalidateLiveTicksCache`، شمارش دقیق `res.triggered > 0` در `poll-now` و بازمحاسبه `used_margin_usd` قوانین در `wallet/reset` و `kill-switch`.
   - اصلاح قطعی `POST /api/copy-trade/positions-v2/:id/profit-card`: استفاده از `isPaperCopyPositionRow` برای تشخیص حالت `PAPER`/`LIVE`، ذخیره متادیتای کامل (`trade_source = 'COPY'`, `entry_price`, `exit_price`, `chain_id`, `token_address`, `baseSymbol`) و اصلاح `imageUrl` به مسیر واقعی `/api/public/card-image/${cardId}` (`200 OK`).

3. **اصلاحات کامل فرانت‌اند بخش ۶ (`apps/web/src/{pages/CopyConnectPage,pages/OverviewPage,components/SmartCopyProHub,lib/types}.tsx`):**
   - انتقال `tradingMode` به `SmartCopyProHub`، پیش‌فرض‌گذاری هوشمند `'PAPER_SIMULATOR'` برای قوانین جدید در حالت `PAPER` و نمایش صریح بج `'دمو شبیه‌ساز'`، اتصال `onRefreshDashboard` و توست خطای `try/catch` به تمام اکشن‌های `test-signal` / `actPosition` / `poll-now` / `vault` / حذف قانون، افزودن `'CANCELLED'` به `types.ts` و رفع عرض ورودی توکن در موبایل.
   - هم‌ترازی تاگل فالو در `OverviewPage.tsx` (حالت ساده)، تکمیل `pendingConfirmations` + `confirm-publish` + همگام‌سازی `riskForm` + نمایش پویای گزینه‌های مارجین (از جمله `$25`) در `ProDropdown` روی `CopyConnectPage.tsx`.

---

### ۳. تاییدیه تست‌های بخش ۶ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web) + Production Build (`apps/web`):** `0` خطا و بیلد موفق `1760` ماژول در `8.36s` پس از آخرین تغییر.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (`33` فایل تست شامل فایل جدید `section6-copy-smart-vault.test.ts` و سوئیت‌های `smart-copy-v2`, `v1191-overhaul`, `telegram-bot`):** `166/166` پاس (`33/33` فایل) — پوشش کامل `CLOSE_50` + `CLOSE` همزمان، ثبات `used_margin_usd` چندپوزیشنی، تولید و دریافت HTTP `200` تصویر کارت سود دمو (`image/png`), `wallet/reset`, گارد `409` `CONFIRM`/`DISMISS`, گیت `LIVE`, گارد `break_even_pct = 0` + `LEFT JOIN` در `reconcileCopyPositionsV2` و `pendingConfirmations`/`confirm-publish`.
- **Playwright Live E2E (`/tmp/pw/verify-section6.mjs` روی Chromium واقعی `1440×900` و `390×844`):**
  - تایید کامل در ۵ گام دسکتاپ و موبایل: تاگل فالو/آنفالو `OverviewPage` حالت ساده با سینک D1، تایید بنر معامله در انتظار `confirm-publish` در `CopyConnectPage` بدون `404`, ذخیره قانون تاپ-۱۰ در `SmartCopyProHub` با بج `'دمو شبیه‌ساز'`، بکتست ۷ روزه، اجرای سیگنال زنده `SOL` (`$10,000 -> $9,975`), بستن `۵۰٪ سیو سود` + `بستن ۱۰۰٪`، صدور و نمایش واقعی PNG کارت سود (`DLR-...` بدون `404`), ذخیره تنظیمات خزانه و سپر ریسک، و پیمایش کامل موبایل `390×844`.
  - نتیجه نهایی دسکتاپ و موبایل `390×844`: `overflowPx: 0`، `clippedCount: 0`، `consoleErrorsCount: 0`، `pageErrorsCount: 0`، `api5xxCount: 0`، `api404Count: 0` (همراه با بازبینی بصری اسکرین‌شات‌های `/tmp/pw/sec6-*.png`) و دیتابیس تمیز Miniflare D1 (`RUNNING bots: []`، `Leftover sec6 users: 0`).

---

## گزارش ممیزی بخش ۷: پورتفولیو، تاریخچه، گزارش‌ها، کارمزد ۳٪ سرور و استودیو کارت سود (`PortfolioPage`, `WeeklyCardPage`, `VerifyCardPage`)

### ۱. یافته‌های ممیزی کد و تست مرورگر (Root Causes تاییدشده)

1. **نشت معاملات دمو به کارت سود واقعی (`LIVE`) و جاماندن `perp_dex_orders` (`apps/worker/src/services/profit-cards.ts`):**
   - تابع `listUnifiedClosedTrades` در `profit-cards.ts` به‌جای استفاده از توابع استاندارد `isPaperDexTradeRow` و `isPaperCopyPositionRow`، شرط ناقصی روی `dex_trades` و `copy_positions_v2` داشت که در برخی حالات معاملات دمو می‌توانستند در تب `LIVE` ظاهر شوند.
   - سفارش‌های بسته‌شده `perp_dex_orders` (`status = 'CLOSED'`) در `listUnifiedClosedTrades` برای فیلترهای `PERP` و `ALL` جمع‌آوری نمی‌شدند و کاربران Perp DEX امکان صدور کارت سود برای معاملات بسته‌شده خود را نداشتند.

2. **شمرده‌شدن ردیف‌های لغو/ناموفق در گزارش جامع، ناهماهنگی آستانه برد/باخت، کارمزد غیرصفر در دمو و تزریق فرمول در CSV (`apps/worker/src/services/trade-reports.ts`):**
   - `buildComprehensiveTradeReport` ردیف‌های `CANCELLED` و `FAILED` در `dex_trades` و `copy_positions_v2` را در شمارش `openTradesCount` فیلتر نمی‌کرد؛ همچنین `summary` برخلاف `byEngine` و `portfolio-accounting.ts` آستانه `net > 0` / `net < 0` را یکسان اعمال نمی‌کرد و در `mode === 'PAPER'` فیلد `serverFeeAccruedOrPaidUsd` را صراحتاً `0` برنمی‌گرداند.
   - تابع `tradeReportToCsv` سلول‌های متنی شروع‌شده با کاراکترهای خطرناک اکسل (`=`, `+`, `-`, `@`, `\t`, `\r`) را خنثی نمی‌کرد (CSV Formula Injection).

3. **جمع مضاعف `pnl_usd` در سود باز کپی‌ترید، نمودار و آمار داشبورد فقط-CEX، و باگ پارس تاریخ ISO (`apps/worker/src/routes/trading.ts`):**
   - در `buildLivePositionsSnapshot` (خط `~491`)، `smartCopyPositions.unrealized_pnl_usd` برای پوزیشن‌های نیمه‌باز (`CLOSE_50`) علاوه بر سود/زیان باز باقیمانده، مقدار `cp.pnl_usd` (سود از قبل تسویه‌شده!) را هم جمع می‌زد.
   - `charts.equityCurve`، `hourlyPnl`، `dailyPnl`، `weeklyResults`، `profitFactor`، `last24hPnl` و `last7dPnl` در `/api/trading/dashboard` فقط جدول CEX `trades` را می‌خواندند و با `portfolioBreakdown` ۵موتوره (`futures`, `spot`, `dex`, `sniper`, `copy`) همگام نبودند؛ علاوه بر این، append شدن `'Z'` روی رشته‌های ISO که از قبل `'Z'` داشتند (`...ZZ`) باعث `NaN` در `Date.parse` می‌شد.

4. **تاریخچه ناقص ۵موتوره، نماد علمی `.toPrecision(4)`، انتخابگر کهنه کارت سود و سرریز موبایل صفحه استعلام (`apps/web/src/pages/{PortfolioPage,WeeklyCardPage,VerifyCardPage}.tsx`, `apps/web/src/lib/types.ts`):**
   - تب `تاریخچه` (`closed`) و محاسبات `coachStats` در `PortfolioPage.tsx` فقط `data.closedTrades` (CEX) را می‌خواندند و معاملات بسته‌شده DEX، Sniper، Smart Copy و Perp DEX را نشان نمی‌دادند؛ قیمت‌های کلان مثل `$65,000` با `.toPrecision(4)` به‌صورت `$6.500e+4` چاپ می‌شدند و وضعیت ۳٪ کارمزد سرور (`serverFeeSummary` با ۳ معامله سودده رایگان اولیه) در تب گزارش‌ها نمایش داده نمی‌شد.
   - در `WeeklyCardPage.tsx` با تغییر از `PAPER` به `LIVE` (با ۰ معامله واجد شرایط)، `selectedTradeId` قبلی پاک نمی‌شد.
   - در `VerifyCardPage.tsx` هنگام ابطال کارت (`valid === false` با بدنه `card` موجود)، متن `json.error` ذخیره نمی‌شد؛ همچنین در بررسی بصری اسکرین‌شات موبایل `390×844`، نام کاربری طولانی در سلول `grid-cols-2` بدون `min-w-0` و `truncate` روی ستون مجاور سرریز می‌شد.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۷

1. **جداسازی دقیق دمو/واقعی و پوشش ۵موتوره در کارت‌های سود و گزارش‌ها (`apps/worker/src/services/{profit-cards,trade-reports}.ts`):**
   - اتصال `profit-cards.ts` به `isPaperDexTradeRow` / `isPaperCopyPositionRow` و افزودن `perp_dex_orders` بسته‌شده به `listUnifiedClosedTrades` تحت `tradeSource: 'PERP'`.
   - حذف کامل ردیف‌های `CANCELLED` و `FAILED` از گزارش جامع و `openTradesCount` در `trade-reports.ts`، هم‌ترازی آستانه برد/باخت `summary` با `byEngine` (`net > 0` / `net < 0`)، صفرسازی قطعی کارمزد سرور در `mode === 'PAPER'` و ایمن‌سازی `tradeReportToCsv` در برابر Formula Injection با پیشوند `'` روی سلول‌های متنی خطرناک (بدون تغییر در اعداد).

2. **همگام‌سازی کامل نمودارها، پرافیت‌فکتور و حسابداری ۵موتوره در `/dashboard` (`apps/worker/src/routes/trading.ts`):**
   - اصلاح `smartCopyPositions.unrealized_pnl_usd` برای تفکیک سود باز باقیمانده از `cp.pnl_usd` تسویه‌شده.
   - ادغام `dexTrades`، `smartCopyPositions` و `perpOrders` بسته‌شده در `closedAsc` جهت محاسبه دقیق `equityCurve`، `hourlyPnl`، `dailyPnl`، `weeklyResults`، `profitFactor`، `last24hPnl` و `last7dPnl` across all 5 engines با پارسگر امن ISO/SQLite `parseClosedTsSec`.

3. **تاریخچه ۵موتوره، فرمت دقیق قیمت، شفافیت ۳٪ کارمزد و رفع نقص‌های UI موبایل (`apps/web/src/pages/{PortfolioPage,WeeklyCardPage,VerifyCardPage}.tsx`, `apps/web/src/lib/types.ts`):**
   - افزودن `exit_price`، `pnl_usd` و `closed_at` به `PerpDexOrderRow` در `types.ts`؛ ایجاد `unifiedClosedHistory` across all 5 engines در `PortfolioPage.tsx` (به‌روزرسانی تب `تاریخچه` و `coachStats`)، جایگزینی `.toPrecision(4)` با `fmtAssetPx` مبتنی بر `priceDecimalsFor`، افزودن بنر شفافیت کارمزد ۳٪ سرور در تب `گزارش مالی & CSV` و `flex-wrap max-w-full` برای سوییچ هدر.
   - پاکسازی آنی `selectedTradeId` هنگام خالی‌بودن لیست معاملات واجد شرایط در `WeeklyCardPage.tsx`.
   - ثبت `json.error` در کارت‌های باطل/نامعتبر و افزودن `min-w-0` + `truncate` در تمام سلول‌های `grid-cols-2` صفحه `VerifyCardPage.tsx` (رفع قطعی همپوشانی متن در `390×844`).

---

### ۳. تاییدیه تست‌های بخش ۷ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web) + Production Build (`apps/web`):** `0` خطا و بیلد موفق `1760` ماژول در `8.62s` پس از آخرین تغییر.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (`34` فایل تست شامل فایل جدید `section7-portfolio-cards-reports.test.ts`):** `169/169` پاس (`34/34` فایل) — پوشش کامل حسابداری ۵موتوره `/dashboard` + عدم جمع مضاعف `pnl_usd` در `smartCopy` نیمه‌باز، حذف `CANCELLED`/`FAILED` و خنثی‌سازی CSV Formula Injection، ایزوله‌سازی `PAPER` از کارت‌های `LIVE` + پشتیبانی `perp_dex_orders` + `/api/public/verify-card` (تایید، دستکاری و ابطال) + `/api/public/card-image`, و چرخه کارمزد ۳٪ (معافیت دمو و ۳ معامله اول سودده واقعی، ثبت دقیق ۳٪ روی معامله چهارم).
- **Playwright Live E2E (`/tmp/pw/verify-section7.mjs` روی Chromium واقعی `1440×900` و `390×844`):**
  - تایید کامل در ۵ گام دسکتاپ و موبایل: `PortfolioPage` (تب معاملات باز بدون `e+`، تب یکپارچه `تاریخچه (5)` شامل `BTCUSDT`, `ETHUSDT`, `SOLX/SOLANA`, `WIF/SOLANA`, `SOL-PERP`، `coachStats` با نرخ برد `80%`، تب `گزارش مالی & CSV` با باکس `3% Fee` و دانلود واقعی `text/csv`)، `WeeklyCardPage` (تست پاک‌شدن `selectedTradeId` در سوییچ `PAPER -> LIVE -> PAPER`، صدور کارت تک‌معامله `SOL-PERP` و رندر `200 image/png` در مسیرهای خصوصی و عمومی)، و `VerifyCardPage` (تایید عادی + پیام ابطال پس از `revoked=1` + نمای موبایل بدون سرریز).
  - نتیجه نهایی دسکتاپ و موبایل `390×844`: `overflowPx: 0`، `clippedCount: 0`، `consoleErrorsCount: 0`، `pageErrorsCount: 0`، `api5xxCount: 0`، `api404Count: 0` (همراه با بازبینی بصری هر ۷ اسکرین‌شات `/tmp/pw/sec7-*.png` و اصلاح سرریز موبایل `VerifyCardPage` با بازبینی مجدد) و دیتابیس تمیز Miniflare D1 (`remaining_sec7_users: 0`).

---

## گزارش ممیزی بخش ۸: خدمات، کیف‌پول/کارمزد ۳٪، خزانه، کد هدیه، آموزش (`Services`, `Pricing`, `FAQ`, `Auth`) و احراز هویت

### ۱. یافته‌های ممیزی کد و تست مرورگر (Root Causes تاییدشده)

1. **آسیب‌پذیری‌های کد هدیه `WALLET`، همگام‌سازی دفترکل خزانه و Race Condition تایید دوگانه (`apps/worker/src/routes/subscriptions.ts`, `services/{treasury,server-fee}.ts`, `routes/admin.ts`, `telegram/handler.ts`):**
   - مسیرهای وب و تلگرام برای کدهای هدیه نوع `WALLET` (`credit_usdt`) یا از این نوع پشتیبانی کامل نداشتند یا با الگوی غیراتمیک `uses_count` و ریسک افزایش اشتباه `wallet_balance_usdt` بدون تسویه بدهی معوق روبه‌رو بودند.
   - `applyConfirmedTreasuryCredit` در `treasury.ts` فاقد ادعای اتمیک (`WHERE status IN ('PENDING','PENDING_REVIEW')`) بود (ریسک اعتبار دوگانه در درخواست همزمان `409`), در واریزی‌های کارمزد/تضمین ناخواسته `wallet_balance_usdt` را بالا می‌برد (`alsoCreditWalletBalance`), و در `POST /api/subscriptions/server-fees/prepay` مقدار `receiver_address` ذخیره نمی‌شد تا با `treasury_deposits` و فاکتورهای بانکی همخوان شود.
   - در `POST /api/subscriptions/admin/server-fees/:userId/action` وضعیت‌های `treasury_deposits` همگام نمی‌شد و هنگام قفل‌کردن حساب (`LOCK_USER`) با وجود پوزیشن باز واقعی در `trades`، `copy_positions_v2` یا `perp_dex_orders` وضعیت ربات به اشتباه متوقف می‌شد؛ همچنین در کرون بررسی آن‌چین (`reconcilePendingFeeAndTreasuryTransactions` در `admin.ts`)، تراکنش برگشت‌خورده/ناموفق `FAILED` وضعیت ردیف کارمزد `PENDING_VERIFY` را به `ACCRUED` برنمی‌گرداند و بدهی کاربر ناپدید می‌شد!
   - در `server-fee.ts` شرط آزادسازی پاداش ریفرال جدول `perp_dex_orders` را بر اساس حالت واقعی (`PAPER_SIMULATOR` در مقابل `LIVE`) فیلتر نمی‌کرد و کاربر دمو می‌توانست معیار ترید واقعی ریفرال را دور بزند.

2. **شکاف‌های امنیتی و منطقی احراز هویت و حذف حساب (`apps/worker/src/auth.ts`):**
   - ثبت‌نام با ایمیل (`POST /register`) فیلد `has_custom_password = 1` را ثبت نمی‌کرد و فرم تغییر رمز در `ServicesPage`/`AccountView` از کاربر دارای رمز فعلی می‌گذشت؛ محدودیت فرمت/طول نام کاربری (`2..40` کاراکتر) و یکتایی `PATCH /profile` (خطای `409`) کامل نبود.
   - در `POST /upgrade-demo` بررسی ایمیل‌های موقت/جعلی (`disposable`/`pseudo`)، یکتایی نام کاربری، ریست `email_verified = 0` و ابطال کش کاربر (`invalidateAuthUserCache`) ناقص بود.
   - در `DELETE /account` گارد رمز عبور برای اکانت‌های ایمیلی و پاکسازی کامل ۱۱ جدول فرزند (`copy_positions_v2`, `copy_follow_rules`, `user_copy_vaults`, `perp_dex_orders`, `perp_dex_connections`, `tradingview_free_alerts`, `account_notes`, `user_popup_acks`, `server_fee_ledger`, `treasury_deposits`, `mobile_push_devices`) جا افتاده بود.

3. **ناهمخوانی‌های فرانت‌اند در `TreasuryBankingHub`, `SubscriptionPage`, `ServicesPage`, `AuthPage`, `CompleteProfileGate` و `FaqPage`:**
   - در `TreasuryBankingHub.tsx` فیلتر چیپ‌های تاریخچه تراکنش (`سوابق خزانه`) فاقد مچینگ `TREASURY_DEPOSIT` / `DEPOSIT` روی فاکتورها بود؛ در `SubscriptionPage.tsx` پس از اعمال کد هدیه داشبورد و مانده اعتبار دلاری رفرش نمی‌شد و در RTL بازه عددی `$50–$10M` در `SubscriptionPage` و `FaqPage` به‌صورت `$10M–$50` معکوس دیده شد (کشف‌شده در بازبینی بصری اسکرین‌شات‌های موبایل و دسکتاپ).
   - `CompleteProfileGate.tsx` هنگام بررسی یکتایی نام کاربری پارامتر `&exclude=${encodeURIComponent(user.id)}` را نمی‌فرستاد؛ `AuthPage.tsx` پیام `loginNotice` پس از بازیابی رمز را نشان نمی‌داد؛ `ServicesPage.tsx` منطق `hasExistingPwd`، نشانگر `isIdentityVerified`، ریست `SPOT -> LONG_ONLY`، و توست بازخورد ذخیره را ناقص داشت و `FaqPage.tsx` عدد موتورها را به‌جای `5 ENGINES` (+ `Listing & Meme Sniper`) قدیمی نشان می‌داد.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۸

1. **یکپارچه‌سازی اتمیک خزانه، کد هدیه `WALLET`، کرون تراکنش‌های معوق و ریفرال (`apps/worker/src/services/{treasury,server-fee}.ts`, `routes/{subscriptions,admin}.ts`, `telegram/handler.ts`):**
   - سخت‌سازی `applyConfirmedTreasuryCredit` با ادعای اتمیک `WHERE status IN ('PENDING','PENDING_REVIEW')`، کنترل `alsoCreditWalletBalance: dep.category === 'DEPOSIT'`، همگام‌سازی دفترکل `server_fee_ledger`، و بازگردانی دقیق وضعیت `ACCRUED` هنگام `FAILED` آن‌چین در `reconcilePendingFeeAndTreasuryTransactions`.
   - پشتیبانی کامل از کد هدیه نوع `WALLET` (`credit_usdt`) در وب (`/redeem-gift` و `/admin/gift-codes`) و ربات تلگرام (`AWAIT_GIFT_CODE`) با کسر اتمیک ظرفیت `uses_count` و تسویه بدهی پیش از افزایش `fee_prepaid_credit_usd` بدون تورم مصنوعی `wallet_balance_usdt`؛ ثبت `receiver_address` در `/server-fees/prepay` و حفاظت پوزیشن‌های باز در `/admin/server-fees/:userId/action` با `stopLiveBotIfNoOpenPositions`.
   - فیلتر صریح سفارش‌های زنده در `perp_dex_orders` برای آزادسازی پاداش ریفرال در `server-fee.ts`.

2. **سخت‌سازی کامل چرخه احراز هویت و پاکسازی جامع حساب (`apps/worker/src/auth.ts`):**
   - ثبت `has_custom_password = 1` و بررسی نام کاربری `2..40` در `POST /register`؛ کنترل یکتایی `409` و گارد رمز فعلی برای `auth_provider === 'email'` در `PATCH /profile`؛ مسدودسازی ایمیل‌های موقت/جعلی + ریست `email_verified = 0` + `invalidateAuthUserCache` در `POST /upgrade-demo`؛ گارد رمز عبور و حذف آبشاری تمیز در ۱۱ جدول فرزند اضافه در `DELETE /account`.

3. **اصلاحات کامل رابط کاربری بخش ۸ و رفع باگ Bidi در متن فارسی (`apps/web/src/{components/TreasuryBankingHub,components/CompleteProfileGate,pages/SubscriptionPage,pages/AuthPage,pages/ServicesPage,pages/FaqPage}.tsx`):**
   - پشتیبانی `TREASURY_DEPOSIT`/`DEPOSIT` در فیلترهای `TreasuryBankingHub`؛ رفرش موجودی اعتبار کارمزد پس از ثبت کد هدیه در `SubscriptionPage`؛ ارسال `exclude` نام کاربری در `CompleteProfileGate`؛ نمایش بنر `loginNotice` پس از ریست رمز در `AuthPage`؛ اصلاح `hasExistingPwd`، بج `نیازمند تایید هویت`/`تاییدشده`، ریست `SPOT -> LONG_ONLY` و توست ذخیره در `ServicesPage`؛ به‌روزرسانی `FaqPage` به `5` موتور + `Listing & Meme Sniper`؛ و اصلاح Bidi با `<bdi dir="ltr">$50</bdi> تا <bdi dir="ltr">$10M</bdi>` (و `\u2066$50\u2069 تا \u2066$10M\u2069`) در `SubscriptionPage` و `FaqPage`.

---

### ۳. تاییدیه تست‌های بخش ۸ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web) + Production Build (`apps/web`):** `0` خطا در هر سه ورک‌اسپیس و بیلد موفق `1760` ماژول در `8.13s` پس از آخرین تغییر.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (`35` فایل تست شامل فایل جدید `section8-services-pricing-auth.test.ts` و تمام سوئیت‌های `v10`, `v11`, `v1195`, `security-referral`, `security-hardening-audit`):** `172/172` پاس (`35/35` فایل) — پوشش کامل کد هدیه `WALLET` (وب و تلگرام)، همگام‌سازی و گارد تکرار `409` خزانه، مسدودسازی `PAPER_SIMULATOR` در ریفرال، حفظ بدهی `ACCRUED` پس از `FAILED` آن‌چین در کرون، محافظت `stopLiveBotIfNoOpenPositions` و چرخه `register` / `profile` / `upgrade-demo` / `DELETE /account`.
- **Playwright Live E2E (`/tmp/pw/verify-section8.mjs` روی Chromium واقعی `1440×900` و `390×844`):**
  - تایید کامل در ۶ گام دسکتاپ و موبایل: `AuthPage` (ثبت‌نام ایمیل با `has_custom_password = 1`، نمایش لینک فراموشی رمز)، `ServicesPage` و `AccountView` (نشانگر `نیازمند تایید هویت`، فیلد `رمز عبور فعلی`، گارد `SPOT` و تولید QR تایید دواملی 2FA)، `SubscriptionPage` (اعمال کد هدیه `+$15.00` اعتبار کارمزد ۳٪، فیلتر `سوابق خزانه` با ردیف `$25.00 USDT` و بازشدن مودال رسمی فاکتور `DLR-...`), صفحه `FAQ`، پیمایش موبایل `390×844`، و حذف حساب واقعی از UI `AccountView` با رمز عبور و حذف تمیز از D1.
  - نتیجه نهایی دسکتاپ و موبایل `390×844`: `overflowPx: 0`، `clippedCount: 0`، `consoleErrorsCount: 0`، `pageErrorsCount: 0`، `api5xxCount: 0`، `api404Count: 0` (همراه با بازبینی بصری تمام اسکرین‌شات‌های `/tmp/pw/sec8-*.png` پیش و پس از اصلاح `$50 تا $10M`) و دیتابیس تمیز Miniflare D1 (`users: 0`, `gift_codes: 0`, `treasury_deposits: 0`).

---

## گزارش ممیزی بخش ۹: ربات تلگرام (`telegram/*`) و پنل مدیریت (`AdminPage` و `AdminSecuritySetupGate`)

### ۱. یافته‌های ممیزی کد و تست زنده (Root Causes تاییدشده)

1. **شکاف‌های RBAC، همزمانی، و گاردهای امنیتی در `telegram/admin-menu.ts` و `telegram/handler.ts`:**
   - **RBAC دانه درشت در `admin-menu.ts`:** برخی اکشن‌های مدیریتی تلگرام مجوز دانه درشت (`hasPerm`) را چک نمی‌کردند و امکان `self-block` توسط ادمین وجود داشت؛ همچنین `tx_approve` بدون ادعای اتمیک خطر تایید چندباره (`double-spend`) داشت، ابطال کش کاربر (`invalidateAuthUserCache`) و کران‌های امن SQL در برخی مسیرها غایب بود، و خروجی CSV در معرض Formula Injection قرار داشت.
   - **دسترسی بین‌کاربری، Race Condition و گیت‌های ربات در `handler.ts`:** در برخی کال‌بک‌ها (`sig_confirm:` / `ct_*` / `cpos_act:`) مالکیت ردیف برای کاربر بررسی نمی‌شد، پرداخت کیف‌پول و کسر موجودی دمو بدون ادعای اتمیک و `runWithUserExecutionLock` انجام می‌شد، کد هدیه در تلگرام مستعد رقابت همزمانی (`gift-code race`) بود، و شروع ربات LIVE (`tg_myai_activate`, `tg_wiz_go:auto`, `tg_dex_buy:` در حالت `LIVE`) گیت‌های آنبوردینگ و احراز واقعی (`enforceLiveVerificationOrFail`) را کامل اعمال نمی‌کرد (ضمن حفظ مسیر دمو `PAPER` برای کاربران تاییدقوانین‌شده همراه با افزودن `risk_terms_accepted_at` به `ProvisionedUserRow`).
   - **حملات لینک کد ادغام و پاکسازی ریست حساب (`auth.ts`):** `POST /api/auth/telegram/merge-code` در انتقال حساب بین نقش‌های غیرمتناظر یا تعارض اکانت‌ها کنترل کافی نداشت و `resetPrivilegedUserAccountToFreshState` تمام جداول مرتبط را پاکسازی نمی‌کرد.

2. **گسست‌های امنیتی، همزمانی و قراردادی در مسیرهای مدیریتی (`routes/admin.ts`, `routes/subscriptions.ts`, `routes/webhooks.ts`):**
   - **فقدان گیت مالک (`isSystemOwner`) روی موتورهای AI و APIهای آن‌چین:** در `routes/admin.ts` علاوه بر endpoints زیرساخت/خزانه/DB، مسیرهای `POST/PATCH/DELETE /ai-engines*`, `POST /ai-engines/discover-models` و `POST/DELETE /onchain-apis*` بدون `await isSystemOwner(...)` در دسترس ادمین‌های سطح‌پایین بودند (و `discover-models` می‌توانست کلید رمزگشایی‌شده اسلات را به `baseUrl` غیرمنطبق ارسال کند). همچنین در ابتدا چند گارد `isSystemOwner` بدون `await` فراخوانی شده بودند که چون تابع `async` است همیشه `Promise` truthy برمی‌گرداند — توسط تست بخش ۹ کشف و اصلاح شد.
   - **عدم اعتبارسنجی بنرها، حذف کاربر و بازیابی/پاکسازی DB:** مسیر `POST /banners` آدرس‌های `javascript:`/`data:` و `placement` نامعتبر را رد نمی‌کرد؛ `DELETE /users/:id` پاکسازی کامل جداول فرزند و `invalidateAuthUserCache` را انجام نمی‌داد؛ `POST /database/restore` و `POST /database/wipe` نیاز به کنترل‌های تکمیلی یکپارچگی و ابطال کش داشتند؛ `POST /users/:id/{fee-credit,reset-fee-debt}` و `POST /copy-traders/:tid/trades` (`askConfirm`/`mirrorNow`) اعتبارسنجی و نگاشت camelCase ناقص داشتند.
   - **همزمانی تایید سفارش و کارمزد و باگ کش کرون (`subscriptions.ts`, `webhooks.ts`):** مسیرهای `/admin/orders/:id/review` و `/admin/server-fees/:userId/action` بدون ادعای اتمیک `PENDING_REVIEW` و قفل اجرا بودند. همچنین افزودن `invalidateSettingsCache(env.DB)` در `syncTelegramBotAutoOnVersion` (`webhooks.ts`) باعث پاک‌شدن کش تنظیمات در شروع کرون و افزایش `rowsRead` به `563` (> ۳۵۰) شد که با `setCachedSystemSetting` به‌صورت دقیق رفع شد.
   - **قرارداد `/overview`:** فیلدهای `stats.serverFees` در کنار `stats.serverFeeAccruedUsd` هم‌تراز شدند.

3. **هندلینگ خطای ۳۸ درخواست بدون `try/catch` در `AdminPage.tsx`:**
   - ۳۸ فراخوانی `apiFetch` در `AdminPage.tsx` (بخش‌های `ai-engines`, `treasury/deposits`, `settings`, `server-fees`, `referrals/withdrawals`, `popups`, اکشن‌های `users`, `site-traders`, `copy-traders`, `support`, `telegram/bot-token`, `broadcast`) بدون `try/catch` بودند و در خطای شبکه یا `403` به `Unhandled Rejection` تبدیل می‌شدند؛ همچنین `siteTraderAutoCfg.enabled` در خطا برنمی‌گشت و `POST /copy-traders/:tid/trades` از فیلدهای snake_case به جای `askConfirm`/`mirrorNow` استفاده می‌کرد.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۹

1. **سخت‌سازی هسته تلگرام و احراز هویت (`telegram/admin-menu.ts`, `telegram/handler.ts`, `auth.ts`):**
   - پیاده‌سازی گاردهای granular `hasPerm`، مسدودسازی `self-block`، ادعای اتمیک `tx_approve`، خنثی‌سازی CSV Formula Injection، و `invalidateAuthUserCache` در `admin-menu.ts`.
   - کنترل مالکیت بین‌کاربری، قفل‌های `runWithUserExecutionLock` و ادعای اتمیک در پرداخت کیف‌پول/کد هدیه/ثبت TXID/سفارش‌های تلگرام، افزودن `risk_terms_accepted_at` به `ProvisionedUserRow` و گاردهای آنبوردینگ/احراز LIVE در `tg_myai_activate`, `tg_wiz_go:auto` و `tg_dex_buy:` (`handler.ts`).
   - سخت‌سازی `POST /api/auth/telegram/merge-code` (تعارض/نقش) و پاکسازی کامل در `resetPrivilegedUserAccountToFreshState` (`auth.ts`).

2. **سخت‌سازی مسیرهای ادمین، اشتراک و کرون وب‌هوک (`routes/admin.ts`, `routes/subscriptions.ts`, `routes/webhooks.ts`):**
   - اعمال `await isSystemOwner(...)` روی تمام مسیرهای مالک از جمله `ai-engines*`، `ai-engines/discover-models` (همراه با گارد انطباق `origin` با `base_url` ذخیره‌شده)، و `onchain-apis*`؛ اعتبارسنجی XSS/SSRF روی `POST /banners`؛ افزودن قرارداد کامل `stats.serverFees` در `/overview`؛ پاکسازی جامع `DELETE /users/:id` و سخت‌سازی `database/{restore,wipe}`, `fee-credit`, `reset-fee-debt` و `askConfirm`/`mirrorNow` در `admin.ts`.
   - اتمیک‌سازی و قفل‌گذاری `/admin/orders/:id/review` و `/admin/server-fees/:userId/action` به‌همراه ابطال کش‌ها در `subscriptions.ts`.
   - جایگزینی `invalidateSettingsCache` با `setCachedSystemSetting` برای `bot_username` و `tg_bot_synced_version` در `syncTelegramBotAutoOnVersion` (`webhooks.ts`) جهت حفظ بهینه‌سازی D1 Rows Read در کرون ۵ دقیقه‌ای (`< 350`).

3. **پوشش کامل خطا و قرارداد API در پنل ادمین (`apps/web/src/pages/AdminPage.tsx`):**
   - بسته‌شدن هر ۳۸ مسیر `apiFetch` بدون محافظ در `try/catch` با پیام واضح `setMsg(...)`، بازگرداندن وضعیت `siteTraderAutoCfg.enabled` در خطا، و هم‌ترازی با `askConfirm`/`mirrorNow`.

---

### ۳. تاییدیه تست‌های بخش ۹ (۱۰۰٪ پاس)
- **Typecheck (Core + Worker + Web) + Version Guard + Production Build (`apps/web`):** `0` خطا و بیلد موفق `1760` ماژول روی نسخه `11.7.2` در `8.85s` پس از آخرین تغییر.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (`36` فایل تست شامل فایل جدید `section9-telegram-admin.test.ts`، `v116-overhaul.test.ts`، `d1-read-optimization.test.ts`، `telegram-bot.test.ts`، `arena-ai-upgrade.test.ts`، `v1191-overhaul.test.ts` و `v115-upgrade.test.ts`):** `175/175` پاس (`36/36` فایل) — پوشش کامل `hasPerm` و `self-block` و CSV injection در `admin-menu`، جلوگیری از تصاحب بین‌کاربری/double-spend/gift-code race و گیت‌های LIVE در `handler`، جداسازی دقیق `403` مالک در `infra/treasury/DB/ai-engines/onchain-apis`، گارد `400` XSS بنر، قرارداد `stats.serverFees`, همزمانی سفارش و کارمزد، پاکسازی `delete/restore/wipe`، مصرف `< 350` ردیف D1 در کرون، و `PAPER direct-buy`.
- **Playwright Live E2E (`/tmp/pw/verify-section9.mjs` روی Chromium واقعی `1440×900` و `390×844` علیه `wrangler dev`):**
  - تایید کامل در دسکتاپ و موبایل: گیت امنیتی `AdminSecuritySetupGate` (رندر QR کد 2FA با `overflow=0px` و `0` خطا)، ورود به `AdminPage` (`?tab=admin`) و مشاهده آمار زنده `کارمزد ۳٪ سود` (`$12.50`)، پیمایش تمامی ۹ زیربخش (`overview`, `site_controls`, `banners`, `founder`, `users`, `payments`, `ops`, `dex_logs`, `database`) و نمای یکپارچه `Expand All` با `overflow <= 4px` و `0` خطای کنسول/صفحه/`5xx`، و نمایش تمیز پیام خطای فارسی `403` برای ادمین سطح‌پایین هنگام کلیک دکمه مالک بدون کرش UI.
  - پاکسازی کامل ردیف‌های آزمایشی D1 محلی (`remaining sec9 users/ledger/bot_configs: 0`).

---

## گزارش ممیزی بخش ۱۰: اپ اندروید، اکستنشن/ریلی، ریسپانسیو، امنیت و آمادگی نهایی تولید (`Production`)

### ۱. یافته‌های ممیزی کد و بررسی سطوح تولید (Root Causes تاییدشده)

1. **Fallbackهای کلید رمزنگاری خطرناک در محیط تولید (`apps/worker/src/crypto.ts`, `index.ts`, `routes/{trading,copy-trade}.ts`, `services/{public-proof,account-verification}.ts`, `telegram/handler.ts`):**
   - توابع `signJwt` / `verifyJwt`، `getAesKey` (`encryptVaultJson` / `decryptVaultJson`)، امضای HMAC کارت‌های سود و `hashOtpCode` در نبود متغیرهای محیطی `SESSION_JWT_SECRET` یا `MASTER_ENCRYPTION_KEY` به‌صورت خاموش روی رشته‌های عمومی پیش‌فرض کد (`dollarino-dev-jwt-secret-change-in-production`، `dollarino-dev-local-master-key-change-me-32b`، `dollarino-card-hmac-secret`، `dollarino-otp-salt`) می‌افتادند (خطر جعل توکن یا رمزگشایی در صورت نقص تنظیم Cloudflare Secrets).
   - پاسخ‌های خصوصی Worker API (نظیر `/api/auth/*`، `/api/admin/*`، `/api/trading/*`، `/api/mobile/*` و درخواست‌های دارای `Authorization` / `X-Dollarino-Token`) هدر صریح `Cache-Control: no-store` را به‌طور پیش‌فرض ست نمی‌کردند.

2. **ناهمخوانی بسته وب اپ اندروید و گاردهای URI در کانتینر بومی (`apps/android/`):**
   - پوشه دارایی‌های آفلاین اندروید (`apps/android/app/src/main/assets/public/`) مربوط به بیلد قدیمی پیش از اصلاحات بخش‌های ۱ تا ۹ بود (`syncedAt: 2026-11-27`).
   - متد `SecureSessionStore.isSafeApiBase` در جاوا تنها با `startsWith("https://")` چک می‌کرد و URI دارای `userInfo` یا خط سفید یا HTTP محلی (`10.0.2.2`/`127.0.0.1`/`localhost`) در بیلد Release را محدود نمی‌کرد؛ همچنین `NotificationChannels.showAlert` پیش از قرار دادن `deepLink` روی `Intent` اعتبارسنجی scheme (`dollarino://`) انجام نمی‌داد و `apps/android/README.md` به فایل ورک‌فلو ناموجود `.github/workflows/android-apk.yml` ارجاع می‌داد.

3. **سخت‌سازی ورودی URL در اکستنشن مرورگر و سرور Toobit Relay (`apps/extension/`, `apps/relay/`):**
   - در `apps/extension/app.js` و `sidepanel.js` اعتبارسنجی `apiBase` و `openExternalUrl` به پارس سخت‌گیرانه `URL` با منع `userinfo` و محدودسازی پروتکل‌ها (`https:` / `http://localhost` و لیست مجاز اکسترنال در برابر `javascript:`/`data:`) نیاز داشت؛ همچنین فایل‌های ZIP اکستنشن در `apps/web/public/downloads/` باید پس از اصلاح بازسازی می‌شدند.
   - در `apps/relay/{lib/forward.mjs,server.mjs,api/relay.mjs}` مقایسه `x-relay-secret` به‌جای `crypto.timingSafeEqual` به‌صورت غیرثابت‌زمان (`!==`) انجام می‌شد و مسیرهای شامل `..` / `%2e%2e` / `\` پیش از ارسال مسدود نمی‌شدند.

4. **ناهمخوانی اسکریپت‌های همگام‌سازی نسخه، کش فایل‌های استاتیک و اسکریپت استقرار (`scripts/`, `apps/web/public/_headers`):**
   - `scripts/sync-version.mjs` و `scripts/version-guard.mjs` فایل‌های `apps/extension/manifests/manifest.{edge,firefox}.json` و `apps/android/app/build.gradle.kts` (`DOLLARINO_VERSION` و `DOLLARINO_VERSION_CODE`) را پوشش نمی‌دادند و `scripts/deploy-production.sh` هنوز عنوان کهنه `V10.1` و بازه مهاجرت قدیمی `(0001..0033)` داشت.
   - در `apps/web/public/_headers` قانون کش بلندمدت `immutable` برای فایل‌های هش‌شده `/assets/*` و کش کوتاه `/manifest.webmanifest` تعریف نشده بود.

---

### ۲. فهرست اصلاحات پیاده‌سازی‌شده و تاییدشده در بخش ۱۰

1. **رمزنگاری Fail-Closed و هدرهای حریم خصوصی در Worker (`apps/worker/src/`):**
   - حذف تمام رشته‌های Fallback از `crypto.ts` (`getAesKey`, `signJwt`, `verifyJwt`) و افزودن `resolveCardHmacSecret` با حداقل طول `16` کاراکتر؛ جایگزینی تمام امضاهای کارت سود در `index.ts`، `routes/{trading,copy-trade}.ts`، `services/public-proof.ts` و `telegram/handler.ts` با `resolveCardHmacSecret` و سخت‌سازی `hashOtpCode` در `services/account-verification.ts`.
   - افزودن `Cache-Control: no-store` خودکار برای تمامی اندپوینت‌های خصوصی و درخواست‌های توکن‌دار در `index.ts` (ضمن حفظ هدرهای امنیتی `X-Content-Type-Options: nosniff`، `Referrer-Policy` و `Permissions-Policy`).

2. **به‌روزرسانی و سخت‌سازی اپ اندروید، اکستنشن، ریلی و اسکریپت‌های نسخه/استقرار:**
   - سخت‌سازی `SecureSessionStore.isSafeApiBase` با `android.net.Uri` (منع `userInfo`، فضاهای خالی/کنترلی و محدودسازی HTTP لوکال صرفاً به `BuildConfig.DEBUG`) و اعتبارسنجی scheme `dollarino` در `NotificationChannels.showAlert` به‌همراه اصلاح `apps/android/README.md` و بازتولید کامل بسته آفلاین اندروید (`npm run build:android` -> `81` فایل روی `11.7.2` در `apps/android/app/src/main/assets/public/`).
   - سخت‌سازی `isSafeApiUrl`، `isSafeExternalUrl` و `buildSimpleUrl` در `apps/extension/{app,sidepanel}.js` و بازسازی تمامی فایل‌های فشرده اکستنشن Chrome، Edge و Firefox (`node scripts/build-extensions.mjs`) در `apps/web/public/downloads/` و `/home/user/exports/`.
   - افزودن `verifyRelaySecret` (`crypto.timingSafeEqual`) و فیلتر ضد Path Traversal (`..` / `%2e%2e` / `\`) در `apps/relay/{lib/forward.mjs,server.mjs,api/relay.mjs}`.
   - گسترش `scripts/{sync-version.mjs,version-guard.mjs}` روی مانیفست‌های Edge/Firefox و Gradle اندروید، به‌روزرسانی `scripts/deploy-production.sh` (نسخه `11.7.2`، چک گارد نسخه، بیلد اکستنشن/اندروید و `0001..0058`) و افزودن کش `/assets/*` و `/manifest.webmanifest` در `apps/web/public/_headers` بدون ایجاد اختلال در iframe تلگرام و Sidepanel.

---

### ۳. تاییدیه تست‌های بخش ۱۰ و ممیزی نهایی کل سیستم (۱۰۰٪ پاس)
- **Typecheck + Version Guard + Production Build (`apps/web`, `packages/core`, `apps/android` assets, Extension ZIPs):** `0` خطا؛ تایید تمامی `9` سطح در `node scripts/version-guard.mjs` روی `11.7.2`.
- **Core Unit Tests:** `17/17` پاس (`core.test.ts`).
- **Worker Full Suite (`37` فایل تست شامل فایل جدید `section10-security-and-surfaces.test.ts`):** `179/179` پاس (`37/37` فایل) — پوشش کامل fail-closed بودن JWT/AES/OTP/Card HMAC، هدرهای `nosniff`/`no-store`، مقاومت Toobit Relay در برابر path traversal و `timingSafeEqual`، و همگام‌سازی بسته‌های Android & Chrome/Edge/Firefox.
- **Playwright Live Responsive, Overflow & Network Audit (`/tmp/pw/verify-section10.mjs` علیه `wrangler dev` در `1440×900` دسکتاپ و `390×844` موبایل + بررسی پاپ‌آپ و سایدپنل اکستنشن):**
  - تمامی **۳۸** نمای وب‌اپ (`Landing`, `Auth Login/Register`, `Verify Card`, حالت ساده و حرفه‌ای `Overview`, و تک‌تک تب‌های `aichat`, `myai`, `terminal`, `markets`, `dex`, `radar`, `copy`, `portfolio`, `services`, `card`, `pricing`, `faq`, `admin` در هر دو سایز `1440×900` و `390×844`) به‌علاوه `apps/extension/popup.html` (`420×600`) و `sidepanel.html` (`360×780`) با **`overflow=0px`**، **`0` خطای کنسول و `pageerror`**، **`0` پاسخ `5xx`**، **`0` خطای `404` دارایی** و **`0` تصویر شکسته** پاس شدند.
  - پاکسازی کامل رکوردهای آزمایشی از D1 محلی تایید شد (`leftover_sec10: 0`).


