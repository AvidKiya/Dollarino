# گزارش رسمی پاسخ و تکمیل دور دوم تثبیت QA-005 (`V11.7.2` — `[DEV-007]`)

این سند تکمیل‌کننده‌ی رسمی گزارش `QA-004-RESPONSE.md` (`[DEV-006]`) برای پکیج **`V11.7.2` — `[DEV-007]`** است و سخت‌گیرانه‌ترین سطح قرارداد **`D19`** (۲۰فیلدی + `AbortController` + قفل رضایت per-review)، رفع کامل بریدگی و ناپایداری لمس/کلیک **`FloatingAiChat` Orb**، ممیزی جامع و ارتقای Touch Targetهای **`D12`** روی ۵ viewport (شامل شبیه‌سازی کیبورد نرم و نمای افقی)، اجرای مجدد و کامل **بخش ۷** روی **Node `v22.23.5` + Wrangler `4.169.1` + Miniflare `5.20261127.1-beta`**، و تحویل شفاف **`D14`** همراه `SHA256` بسته‌های نهایی را مستند می‌کند.

> **توضیح درباره SHA256 و سند پاسخ:** بسته‌های نهایی ZIP پس از اتمام تمام تغییرات کد (`trading.ts`, `ConfirmTradeSheet.tsx`, `RadarLabPage.tsx`, `TerminalPage.tsx`, `FloatingAiChat.tsx`, `index.css`, `Layout.tsx`, `ProDropdown.tsx`, `PromoBannerCarousel.tsx`, `TvSuperChart.tsx`, `OverviewPage.tsx`, `MarketsPage.tsx`, `PortfolioPage.tsx`)، بازسازی تمام بیلدها، اجرای کامل `npm test` (`236/236`) و E2E Playwright، و ثبت `[DEV-007]` در `DEV-WORKLOG.md` و `RELEASE-MANIFEST-QA005.json` بسته شدند و `SHA256` واقعی آن‌ها محاسبه گردید. فایل حاضر (`QA-005-RESPONSE.md`) بلافاصله پس از قفل‌شدن `SHA256` بسته‌ها تولید و هم‌تراز در Google Drive قرار گرفته است تا هیچ self-hash contradiction در `Dollarino-V11.7.2-QA005-Complete-Final.zip` ایجاد نشود.
> **مجوز عملیاتی:** تمامی آزمون‌های مالی و API صرفاً روی محیط محلی ایزوله (`wrangler dev --local`)، با حساب ساختگی و منحصراً در حالت **`PAPER`** اجرا شده‌اند (`ALLOW_LIVE_TRADING` واقعی یا سرمایه واقعی استفاده نشده است).

---

## ۱. جمع‌بندی وضعیت نهایی موارد (`DEV-007` — `V11.7.2`)

| شناسه | اولویت | وضعیت نهایی | خلاصه تغییرات و تاییدیه در `[DEV-007]` |
|---|---|---|---|
| **D19** | P2 | **رفع‌شده (سخت‌گیرانه‌تر در `[DEV-007]`)** | ارتقای `computeLockedSetupHash` به **۲۰ فیلد قراردادی** (افزودن صریح `entryFeeRatePct`, `exitFeeRatePct`, `serviceFeePct`, `maxSlippagePct`, `previewVersion`, `marketType`, `marginPct`)؛ صدور `previewVersion` یکتا متمایز از `scannerVersion`؛ رد صریح `feeRateMismatch`، `maxSlippagePct` دستکاری‌شده و `staleConsentReviewId` با **`409`**؛ افزودن **`AbortController`** + پاکسازی unmount + `activeReviewIdRef`/`previewSeqRef` در کلاینت؛ ۴/۴ چک زنده HTTP روی Wrangler 4 + ۴ تست Miniflare 5 (`qa004-d19-lock.test.ts`) + ۵ تست React RTL (`qa004-d16-d19-react.test.tsx`). |
| **D16** | P2 | **رفع‌شده (تایید مجدد در `[DEV-007]`)** | بازیابی اتمیک کاشی فعال (`activePaneId`) + نماد + تایم‌فریم در `2×2` پس از `page.reload()` در Chromium `159.0.8154.6` روی آخرین بیلد (`passed: true`, `canvasCountAfterReload: 28`, اسکرین‌شات `d16-4charts-reloaded-1440.png`). |
| **D13** | P2 | **رفع‌شده (تایید مجدد در `[DEV-007]`)** | پایداری کامل روی Node `v22.23.5` + `wrangler@4.169.1` + `miniflare@5.20261127.1-beta`؛ هر دو خروجی `npm audit --omit=dev` و `npm audit` کامل **`found 0 vulnerabilities`**. |
| **D14** | P3 | **آماده تحویل به مسئول مجاز مخزن (بدون push مستقیم)** | `version-guard.mjs` `14/14` روی `11.7.2`؛ همسان‌سازی کامل بسته سورس + `RELEASE-MANIFEST-QA005.json` + مانیفست چک‌لیست نگهداری، با تفکیک دقیق فایل‌های سورس از artifacts بسته‌بندی. به‌علت نبود `.git` و نبود کانکتور GitHub در sandbox، وضعیت صادقانه به‌صورت **آماده commit/tag (`v11.7.2-qa005`) و deploy توسط مسئول مجاز مخزن** گزارش می‌شود. |
| **D12** | P2 | **تکمیل و سخت‌گیرانه‌سازی (`30/30` پاس + ممیزی صادقانه باقیمانده)** | رفع کامل بریدگی AI Orb در حالت docked (`allOrbsFullyInside: true` در ۳۰/۳۰ سناریو؛ ابعاد لمسی `>=40×40px` حتی در `390×460` و `844×390`) و توقف انیمیشن `dzFloat` برای کلیک/لمس پایدار؛ ۳/۳ تست کلیک تعاملی روی اورب docked با بازشدن پنل و قرارگیری دکمه ارسال داخل viewport؛ ۵/۵ تست اسکرول و visibility دکمه‌های `44px` در `ConfirmTradeSheet` حتی در شبیه‌سازی کیبورد نرم (`390×460`) و نمای افقی (`844×390`)؛ ارتقای ناحیه لمس کنترل‌های زیر `28px` در ۹ فایل وب؛ ثبت شفاف محدودیت نبود دستگاه فیزیکی iOS/Android و فهرست کنترل‌های ثانویه باقی‌مانده زیر ۲۸px. |
| **بخش ۷** | الزامی | **تاییدشده پس از آخرین ویرایش سورس** | `npm ci` (`295` pkg) -> `npm run typecheck` (`0` err) -> `npm run build` (`1699` modules) -> `npm run build:android` (`86` assets) -> `build-extensions` -> **`npm test`: `47/47` فایل، `236/236` تست PASSED (`0 failed`, `0 skipped`, `EXIT_CODE=0`)** -> `59/59` D1 migrations روی `wrangler@4.169.1` -> live Wrangler 4 HTTP + Playwright E2E. |

---

## ۲. گزارش تفصیلی تغییرات و شواهد `[DEV-007]`

### ۲.۱ `D19` — قرارداد ۲۰فیلدی Preview / Review / Execute و حذف Raceهای Async
- **وضعیت:** **رفع‌شده و سخت‌گیرانه‌تر شده**
- **فایل‌های تغییرکرده در `[DEV-007]`:**
  1. `apps/worker/src/routes/trading.ts`:
     - افزودن ثابت‌ها/هلپرهای قراردادی کارمزد شبیه‌سازی‌شده (`0.05%` در هر سمت / `0.1%` رفت‌وبرگشت) و حداکثر اسلیپیج مجاز (`1.5%` پیش‌فرض).
     - ارتقای `computeLockedSetupHash` از ۱۶ به **۲۰ فیلد قراردادی**: شامل `entryFeeRatePct`, `exitFeeRatePct`, `serviceFeePct`, `maxSlippagePct`, `previewVersion`, `marketType`, `marginPct` علاوه بر `symbol`, `direction`, `timeframe`, `price`, `stopLoss`, `tp1`, `tp2`, `tp3`, `leverage`, `mode`, `marginUsd`, `setupTimestamp`.
     - صدور شناسه منحصربه‌فرد `previewVersion` (`pv_<timestamp>_<hex>`) مجزا از `scannerVersion` (`11.7.2`) در `POST /api/trading/orders/preview` و `GET /api/trading/scanner`، و بازگردانی صریح `entryFeeRatePct`، `exitFeeRatePct`، `serviceFeePct` و `maxSlippagePct`.
     - تقویت `POST /api/trading/signals/execute` با اعتبارسنجی صریح **`feeRateMismatch`**، تغییرات **`maxSlippagePct`**، و الزام تطابق **`staleConsentReviewId`** با `reviewId` همان پیش‌نمایش در حالت سیگنال قدیمی (رد با `409 SETUP_CHANGED_CONFIRM_REQUIRED` یا `409 STALE_SIGNAL_REVALIDATION_REQUIRED`).
     - پشتیبانی از `maxSlippagePct` در `ManualOrderRequestBody`.
  2. `apps/web/src/components/ConfirmTradeSheet.tsx`:
     - نمایش شفاف `Dollarino Service Fee` (`0% ($0)`), `Simulated Exchange Execution Fee (RT)` (`0.1%`), `Max Allowed Slippage` (`<= 1.5%`), و `Preview pv_...`.
     - قفل رضایت به سیگنال قدیمی به ازای همان `reviewId` (`staleConsentReviewId` و `consentMatchesReview`) تا تیک رضایت از یک review به review دیگر نشت نکند.
     - افزایش دسترسی لمسی و اسکرول‌پذیری (`overflow-y-auto`, `min-h-[36px]` و دکمه‌های اصلی `44px`).
  3. `apps/web/src/pages/RadarLabPage.tsx` و `apps/web/src/pages/TerminalPage.tsx`:
     - استفاده از **`AbortController`** برای لغو درخواست پیش‌نمایشِ منسوخ‌شده هنگام تغییر سریع تنظیمات یا بسته‌شدن شیت و پاک‌سازی در unmount؛
     - نگه‌داشتن ترتیب و هویت درخواست با `activeReviewIdRef` و `previewSeqRef`؛
     - ارسال کامل فیلدهای قرارداد (`previewVersion`, `feeRate`, `maxSlippagePct`, `staleConsentReviewId`) به سرور در لحظه اجرا.
- **تست‌های جدید و تاییدیه‌ی اجرای زنده:**
  - تست واحد سرور (`apps/worker/src/__tests__/qa004-d19-lock.test.ts`): ارتقا از ۳ به **۴ تست** در Miniflare `5.20261127.1-beta` — تایید رد `previewVersion` قدیمی، تغییر `feeRate`، و تغییر `maxSlippagePct` با کد `409`.
  - تست کلاینت React (`apps/web/src/__tests__/qa004-d16-d19-react.test.tsx`): ارتقا از ۴ به **۵ تست** در `jsdom` + `@testing-library/react` — تست کامل لغو `AbortController` در تغییر سریع setup در `RadarLabPage`، جداسازی رضایت per-review (`staleConsentReviewId`)، شکست و retry پیش‌نمایش و اجرای موفق.
  - آزمون زنده HTTP روی `wrangler dev --local` (`4.169.1`):
    1. `Distinct previewVersion vs fixed scannerVersion`: `pv1 = pv_1795982239426_1c5c6b`, `pv2 = pv_1795982239467_10663a`, `scannerVersion = "11.7.2"` (`PASSED`)
    2. `Reject stale previewVersion`: **`409 SETUP_CHANGED_CONFIRM_REQUIRED`** (`PASSED`)
    3. `Reject tampered feeRate`: **`409` (`feeRateMismatch: true`)** (`PASSED`)
    4. `Reject tampered maxSlippagePct`: **`409 SETUP_CHANGED_CONFIRM_REQUIRED`** (`PASSED`)
    5. چرخه کامل باز و بسته‌شدن معامله دستی `PAPER`: **`200`** (`trd_0af0cacc188baefd2137cc01`).

---

### ۲.۲ `D12` — رفع بریدگی Floating AI Orb، لمس‌پذیری، شبیه‌سازی کیبورد نرم و ممیزی ۳۰گانه Playwright
- **وضعیت:** **تکمیل‌شده همراه با ممیزی شفاف موارد ثانویه باقیمانده و محدودیت سخت‌افزاری**
- **مشکل واقعی کشف‌شده و اصلاح‌شده در `[DEV-007]`:**
  1. **کلیپ‌شدن و ناپایداری کلیک AI Orb در حالت docked (`FloatingAiChat.tsx` + `index.css`):**
     - اورب `Open Dollarino AI Assistant` پس از `1800ms` وارد حالت `.dz-orb.docked` می‌شد و به دلیل `--dock` منفی/بزرگ از لبه‌ی راست viewport بیرون می‌زد و به علت انیمیشن پیوسته‌ی `dzFloat` باعث ناپایداری مختصات هنگام کلیک اتوماتیک می‌شد. همچنین در ارتفاع `<= 500px` (`844×390` افقی و شبیه‌سازی کیبورد `390×460`) اندازه `38px * 0.9 = 34.2×34.2px` می‌شد.
     - **اصلاح:** کاهش `--dock` به `6px`/`5px`، توقف انیمیشن در حالت docked (`.dz-orb.docked .dz-wrap { animation-play-state: paused; transform: scale(0.92); }`)، ارتقای حداقل `--size` در `@media (max-height: 500px)` به `44px` (`44 × 0.92 = 40.48px` -> در عمل `40×40px` داخل صفحه!)، هماهنگ‌سازی `clampOrbY` و `currentOrbSize` در `FloatingAiChat.tsx`، افزودن `aria-label="Minimize to orb"`، و تنظیم ارتفاع امن پنجره چت AI در صفحات کوتاه.
  2. **ارتقای دکمه‌ها و لینک‌های زیر `28px`:**
     - `Layout.tsx` (فوتر کشو `TG: @avidkiya`, `IG/X: @avid_kiya`, `Support`, `Sign Out` و پیل موجودی هدر)، `ProDropdown.tsx` (`SlidingSwitch` با ناحیه لمس `min-h-[28px] min-w-[44px]`)، `PromoBannerCarousel.tsx` (دات‌های اسلایدر `min-w-[28px] min-h-[28px]`)، `OverviewPage.tsx` (دکمه‌های `Demo/Trust Live`, `Manual/24/7 Auto`, راهنمای موتور `h-7 w-7`, `Configure My AI`, `Browse Traders`, `Open Sniper Hub`, `Presets`, `Custom IDE`)، `MarketsPage.tsx` (ستاره‌های Watchlist از `16×16` به `min-w-[28px]/[30px] min-h-[28px]/[30px]`)، `PortfolioPage.tsx` (`Demo/Real`), `RadarLabPage.tsx` (`topMovers` با `min-h-[28px]`), `TerminalPage.tsx` (`Futures/Spot` و چیپ‌های `BTC..TON` با `min-h-[28px]`), `TvSuperChart.tsx` (دکمه‌های ابزار رسم `min-w-[30px] min-h-[30px]` و کلیدهای `1m..1w`, chevron, `Quant + AI`, `TradingView` با `min-h-[28px]`).

- **نتایج ماتریس ۳۰ ردیفی Playwright (`Chromium 159.0.8154.6` روی `wrangler dev --local`):**
  - ۵ پروفیل: `mobile-360-portrait` (`360×780`), `mobile-390-portrait` (`390×844`), `mobile-landscape` (`844×390`), `mobile-390-keyboard-sim` (`390×460`), `desktop-1440` (`1440×900`).
  - ۶ صفحه در هر پروفیل: `overview`, `markets`, `radar`, `terminal`, `portfolio`, `confirm-sheet`.
  - **`anyOverflow`: `0`** در ۳۰/۳۰ ردیف.
  - **`anyClipped`: `0`** در ۳۰/۳۰ ردیف (عناصر داخل کشوی بسته با `aria-hidden="true"` و نوار متحرک افقی `[data-testid="live-ticker-bar"]` جدا ردیابی شده‌اند).
  - **`allOrbsFullyInside`: `true`** در ۳۰/۳۰ ردیف (`isDocked: true`، `clippedRightPx: 0`، `clippedLeftPx: 0`).
  - **تست کلیک/تپ واقعی روی مرکز AI Orb در حالت docked (`3/3 PASSED`):**
    - `mobile-360-portrait` (`markets`): اندازه `40×40` در `(314, 621)` -> `touchscreen.tap` -> بازشدن کامل پنل (`orbClickedAndOpenedSheet: true`, `sendButtonInsideViewport: true`, `sendBox.bottom: 760 <= 780`).
    - `mobile-390-keyboard-sim` (`markets`, `390×460`): اندازه `40×40` در `(343, 301)` -> `touchscreen.tap` -> بازشدن کامل پنل (`orbClickedAndOpenedSheet: true`, `sendButtonInsideViewport: true`, `sendBox.bottom: 440 <= 460`, تصویر `d12-aichat-keyboard-sim-390x460.png`).
    - `desktop-1440` (`markets`): اندازه `53×53` در `(1380, 815)` -> `mouse.click` -> بازشدن کامل پنل (`orbClickedAndOpenedSheet: true`, `sendButtonInsideViewport: true`, `sendBox.bottom: 816 <= 900`).
  - **تست اسکرول و دسترسی مودال `ConfirmTradeSheet` (`5/5 PASSED`):**
    - `mobile-360-portrait` (`360×780`): ارتفاع دکمه‌های `Cancel` و `Confirm` = `44px`، هر دو `VisibleInViewport: true`.
    - `mobile-390-portrait` (`390×844`): هر دو `44px` و `VisibleInViewport: true`.
    - `mobile-landscape` (`844×390`): `scrollable: true`, `scrolledToBottomPx: 252`, هر دو دکمه `44px` و `VisibleInViewport: true`.
    - `mobile-390-keyboard-sim` (`390×460`): `scrollable: true`, `scrolledToBottomPx: 142`, هر دو دکمه `44px` و `VisibleInViewport: true`.
    - `desktop-1440` (`1440×900`): هر دو `44px` و `VisibleInViewport: true`.

- **ممیزی صادقانه کنترل‌های ثانویه زیر `28px` باقی‌مانده و محدودیت‌های شناخته‌شده:**
  - تمامی کنترل‌های بحرانی ناوبری، Watchlist، فوتر، مودال، سوییچ‌ها و AI Orb بالای `28px`–`44px` قرار گرفتند؛ موارد باقی‌مانده در `smallTouchTargetAudit` خروجی E2E فقط کنترل‌های ثانویه زیر هستند:
    - چیپ‌های اهرم سریع `2×` / `3×` / `5×` (`36×27px`), `10×` / `20×` / `50×` (`43×27px`) و `Set` (`37×25px`)؛
    - پیل حالت `One-Way` (`80×22px`) و لینک متنی `Full Portfolio →` (`83×16px`)؛
    - دکمه‌های `1×1` / `2×1` / `2×2` داخل هدر چارت (`28×20px` و `50×23px`) و ردیف بازه زمانی/مقیاس پایین ویجت چارت (`1D` تا `All` به اندازه `29–36×20px`, `%` `20×20px`, `log` `28×20px`, `A` `35×19px`).
  - **محدودیت شبیه‌سازی کیبورد نرم و سخت‌افزار:** تست `390×460` در Linux Headless Chromium با کوچک‌کردن ارتفاع viewport و فوکوس فیلد ورودی انجام شده است؛ رفتار بومی کیبورد نرم و WebKit/WebView در **دستگاه واقعی iOS و Android** در sandbox قابل اجرا نیست و همچنان نیازمند تایید روی دستگاه فیزیکی است.

---

## ۳. نتایج بخش ۷ — اجرای کامل روی محیط بومی پس از آخرین ویرایش سورس

- **محیط:** Node **`v22.23.5`** | npm **`10.9.9`** | Wrangler **`4.169.1`** | Miniflare **`5.20261127.1-beta`** | Chromium **`159.0.8154.6`**
- `npm ci --no-audit --no-fund`: `295` پکیج (`EXIT_CODE=0`)
- `npm audit --omit=dev` و `npm audit`: هر دو **`found 0 vulnerabilities`**
- `npm run typecheck` (`core` + `worker` + `web`): **`EXIT_CODE=0`**
- `npm run build` (`version-guard.mjs` `14/14` روی `11.7.2` + `core` + `vite build` `1699` ماژول): **`EXIT_CODE=0`**
- `npm run build:android` (`86` فایل sync‌شده) و `node scripts/build-extensions.mjs`: **`EXIT_CODE=0`**
- `npm test` (`section7-test-suite.log`): **`EXIT_CODE=0` — `47/47` فایل تست PASSED | `236/236` تست PASSED (`0 failed`, `0 skipped`)**
  - `@dollarino/core`: `1/1` فایل (`20/20` تست)
  - `@dollarino/web`: `2/2` فایل (`8/8` تست — شامل تست جدید `RadarLabPage` Abort/Review-Lock)
  - `@dollarino/worker`: `44/44` فایل (`208/208` تست — شامل تست جدید ۲۰فیلدی `D19` در `qa004-d19-lock.test.ts`)
- `npx wrangler d1 migrations apply dollarino-db --local`: **`59/59` اسکریپت با موفقیت اعمال شدند (`EXIT_CODE=0`)**

---

## ۴. بسته‌های نهایی تحویلی و `SHA256` واقعی (`[DEV-007]`)

| فایل بسته در Drive (پوشه `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`) | نام محلی در `/home/user/exports/` | حجم (B) | `SHA256` |
|---|---|---|---|
| **`Dollarino-V11.7.2-QA005-Complete-Final.zip`** | `dollarino-complete-project-v11.7.2.zip` (`517` فایل سورس؛ فاقد `.dev.vars`, `node_modules`, `dist`) | `10,852,830` | `1ccb59840c42064cce852bcc2defb9042a69dc2cc67d296747a46f44136d9d8f` |
| **`dollarino-android-studio-project-v11.7.2.zip`** | `dollarino-android-studio-project-v11.7.2.zip` (`127` فایل شامل `86` asset همگام‌شده) | `3,462,683` | `3af184068c4f1c3c37e92b01d3e57562a7b4c1a29ac53056765e847ad31aa78a` |
| **`dollarino-extension-chrome-v11.7.2.zip`** | `dollarino-extension-chrome-v11.7.2.zip` | `423,666` | `7ec6396bb6dce9efa0c840ae85f636dfffed786c6a184c59ce7d40c5133c4306` |
| **`dollarino-extension-edge-v11.7.2.zip`** | `dollarino-extension-edge-v11.7.2.zip` | `423,675` | `267a43bd1e01984002808107a8a469e4e026aa38d75ca91628fa5919bc51c83a` |
| **`dollarino-extension-firefox-v11.7.2.zip`** | `dollarino-extension-firefox-v11.7.2.zip` | `423,743` | `19f28f87d0b574690dfe276f64f571068bc2ffcf182b7275bae5c9523d80cc36` |
| **`dollarino-qa005-evidence-v11.7.2.zip`** | `dollarino-qa005-evidence-v11.7.2.zip` (`16` فایل: ۹ اسکرین‌شات PNG، گزارش JSON، اسکریپت E2E و لاگ‌های کامل بخش ۷ و audit) | `1,326,933` | `53c3c9fcc699695408323ab639a9dc3cb297a7365f8a72e8ee81c026403d1af8` |

---

## ۵. راهنمای تحویل و اقدام بعدی مسئول مخزن (`D14`)

چون محیط sandbox بدون `.git` است و کانکتور مستقیم GitHub در دسترس نیست:
1. فایل **`Dollarino-V11.7.2-QA005-Complete-Final.zip`** را در شاخه‌ی اصلی (`main`، مبنای فعلی `f611ecab175bc380fd439cc7742a5aebc13e9b60`) از حالت فشرده خارج و با لیست فایل‌های `RELEASE-MANIFEST-QA005.json` تطبیق دهید.
2. روی Node `>=22.12.0` دستورات زیر را اجرا کنید:
   ```bash
   npm ci
   node scripts/version-guard.mjs && npm run typecheck && npm run build && npm test
   ```
3. پس از تایید، تغییرها را روی `main` با برچسب **`v11.7.2-qa005`** کامیت و push کنید و Worker تولیدی Cloudflare را با `npx wrangler deploy` به‌روزرسانی نمایید.
