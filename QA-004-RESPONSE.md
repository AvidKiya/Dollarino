# گزارش رسمی پاسخ و تکمیل موارد باقی‌مانده QA-004 (`V11.7.2` — `[DEV-006]`)

این گزارش در پاسخ مستقیم به سند **`Dollarino-QA-004-Remaining-Fixes.md`** تهیه شده است و تمامی یافته‌های بازِ باقی‌مانده از QA-004 (**`D19`**, **`D16`**, **`D13`**, **`D14`**, **`D12`**) و الزام پذیرش محیط اجرای بومی (**بخش ۷**) را با ساختار دقیق درخواستی بخش ۸ همان سند، همراه با شواهد قابل بازبینی، لاگ‌ها و `SHA256` بسته‌های نهایی مستند می‌کند.

> **توضیح درباره SHA256 و سند پاسخ:** بسته‌های نهایی ZIP پس از اعمال آخرین تغییر سورس (`Layout.tsx` و `index.css`) و ثبت `[DEV-006]` در `DEV-WORKLOG.md` و `RELEASE-MANIFEST-QA004.json` ساخته شدند و `SHA256` واقعی آن‌ها اندازه‌گیری شد. فایل حاضر (`QA-004-RESPONSE.md`) بلافاصله پس از قفل‌شدن `SHA256` بسته‌ها تولید و هم‌تراز با بسته‌ها در پوشه `03 — Docs, QA & DEV-WORKLOG` گوگل درایو تحویل شده است تا هیچ self-hash contradiction در `Dollarino-V11.7.2-QA004-Complete-Final.zip` ایجاد نشود.
> **مجوز عملیاتی:** تمامی بازتولیدها و آزمون‌های مالی در محیط محلی ایزوله، با حساب ساختگی و فقط در حالت **`PAPER`** انجام شده‌اند. هیچ معامله، کیف‌پول یا پرداخت واقعی استفاده نشده است.

---

## ۱. جدول جمع‌بندی وضعیت موارد QA-004

| شناسه | اولویت | وضعیت نهایی | خلاصه نتیجه |
|---|---|---|---|
| **D19** | P2 | **رفع‌شده** | قفل ۱۶فیلدی setup شامل `TP2`/`TP3`/`mode`/`marginUsd`/`feeRate`/`slippage`/`setupTimestamp`، چک سرور `marginUsdMismatch` و `feesMismatch`، تطابق async پیش‌نمایش با `reviewId`، قفل دکمه `Confirm` هنگام `loadingPreview`/`previewError`، رضایت صریح `staleConsentAccepted` و حفظ هر ۳ گارد `409`؛ تاییدشده در `qa004-d19-lock.test.ts`، `qa004-d16-d19-react.test.tsx` و live Wrangler 4 PAPER smoke. |
| **D16** | P2 | **رفع‌شده** | بازیابی اتمیک `activePaneId` + نماد + تایم‌فریم اصلی در `App.tsx`/`TerminalPage.tsx`، افزودن `pendingInternalSyncRef` برای رفع تداخل mount/hydration در `MultiChartGrid.tsx`، و `sanitizeSymbol` سخت‌گیرانه (`/^[A-Z0-9]{3,24}$/`)؛ تاییدشده با ۴ تست RTL در `jsdom` و تست واقعی **`page.reload()`** در Chromium 159 روی Wrangler 4 محلی. |
| **D13** | P2 | **رفع‌شده** | استانداردسازی محیط اجرا و CI روی **Node `>=22.12.0`** (`.nvmrc`=`22`، `engines` و `.github/workflows/{deploy,android-apk}.yml`)، ارتقای `wrangler@^4.169.1` و زنجیره `miniflare@5.20261127.1-beta` / `undici@7.30.2` / `ws@8.21.0` / `sharp@0.35.5` / `esbuild@0.28.2`؛ هر دو خروجی **`npm audit --omit=dev`** و **`npm audit`** کامل روی `package-lock.json` برابر با **`found 0 vulnerabilities`** شد. |
| **D14** | P3 | **رفع جزئی / آماده تحویل به مسئول مخزن** | `version-guard.mjs` `14/14` روی `11.7.2` پاس شد، نصب تکرارپذیر از `package-lock.json` انجام و مانیفست شفاف تفکیک تغییرات سورس از خروجی‌های بسته‌بندی (`RELEASE-MANIFEST-QA004.json`) به همراه بسته‌های با `SHA256` جدید در Drive آماده شد. به‌علت نبود `.git` و دسترسی push گیت‌هاب در محیط sandbox، صرفاً «synced» ادعا نمی‌شود و commit/tag نهایی (`v11.7.2-qa004`) به مسئول مجاز مخزن تحویل گردیده است. |
| **D12** | P2 | **تکمیل شواهد ریسپانسیو + رفع ۲ نقص واقعی** | ماتریس **۳۵ ردیف** در ۵ viewport (`360x800`، `390x844`، `844x390` landscape، `390x460` soft-kb، `1440x900`) روی تمام صفحات، فرم ورود، منوی کشویی و `ConfirmTradeSheet` با `Chromium 159` اجرا و بازبینی بصری شد (`overflowPx=0`, `pageErrors=0`, `consoleErrors=0` در ۳۵/۳۵). ۲ نقص واقعی مشاهده‌شده (پوشانده‌شدن ابزار چارت توسط `.liquid-shell` در ارتفاع `<=500px` و بیرون‌زدگی `Wallet`/موجودی در هدر `640–1023px`) اصلاح و مجدداً با عکس تایید شدند. محدودیت نبود سخت‌افزار فیزیکی iOS/Android صریح ثبت شده است. |
| **بخش ۷** | الزامی | **تاییدشده** | اجرای کامل **`npm ci`**، **`npm run typecheck`**، **`npm run build`**، **`47/47` فایل و `234/234` تست (`npm test` با `EXIT_CODE=0`)** روی Node `v22.23.5` و Miniflare `5.20261127.1-beta` بدون fallback ابزار قدیمی، اجرای `59/59` D1 migration روی `wrangler@4.169.1`، اجرای `wrangler dev --local`، و ۱۰/۱۰ گام HTTP Smoke + Playwright `D16` reload & `D12` 35-matrix. |

---

## ۲. گزارش تفصیلی موارد پنج‌گانه (طبق قالب بخش ۸)

### ۲.۱ `D19` — قفل ناقص setup رادار و تطابق review با اجرا
- **وضعیت:** **رفع‌شده**
- **علت و فایل‌های تغییرکرده:**
  - *علت در سمت سرور:* `computeLockedSetupHash` در `apps/worker/src/routes/trading.ts` فقط ۸ فیلد را پوشش می‌داد و `TP2`، `TP3`، `mode`، `marginUsd`، `feeRate`، `slippage`، و عدم هم‌خوانی `marginUsd`/`fees` پس از تغییر تنظیمات کاربر را در نظر نمی‌گرفت؛ همچنین برخی کوئری‌های `bot_configs` ستون‌های کامل را برنمی‌گرداندند و `rowToBotConfig` در `apps/worker/src/engine/executor.ts` برای مقادیر تهی fallback `Number.isFinite` نداشت.
  - *علت در سمت کلاینت:* `RadarLabPage.tsx` پاسخ async پیش‌نمایش را فقط بر پایه `symbol` به state می‌نشاند و در `ConfirmTradeSheet.tsx` دکمه تایید هنگام `loadingPreview` یا خطای preview کامل قفل نمی‌شد.
  - **فایل‌های تغییرکرده:**
    - `apps/worker/src/routes/trading.ts` — ارتقای `computeLockedSetupHash` به پوشش کامل **۱۶ فیلد قراردادی** (`symbol`, `direction`, `timeframe`, `price`, `stopLoss`, `tp1`, `tp2`, `tp3`, `leverage`, `mode`, `marginUsd`, `entryFeePct`, `exitFeePct`, `serviceFeePct`, `slippagePct`, `setupTimestamp`)، افزودن چک‌های `marginUsdMismatch` و `feesMismatch` در `POST /api/trading/signals/execute` (رد با `409 SETUP_CHANGED_CONFIRM_REQUIRED`)، خروجی `previewVersion` و `feeBreakdown` دقیق در `POST /api/trading/orders/preview`، و تکمیل `SELECT *` برای `bot_configs`.
    - `apps/worker/src/engine/executor.ts` — افزودن fallbackهای ایمن `Number.isFinite` در `rowToBotConfig`.
    - `apps/web/src/pages/RadarLabPage.tsx` — اختصاص `reviewId` منحصربه‌فرد به هر درخواست بازبینی و نادیده‌گرفتن پاسخ دیررس پیش‌نمایش در صورت تغییر setup/symbol/reviewId، همراه با قرارداد صریح `staleConsentAccepted`.
    - `apps/web/src/components/ConfirmTradeSheet.tsx` — غیرفعال‌کردن قطعی دکمه `Confirm` هنگام `loadingPreview` یا خطای بارگذاری پیش‌نمایش، نمایش دقیق سن سیگنال و نیاز به رضایت برای سیگنال‌های قدیمی معتبر.
- **commit دقیق:** محیط فعلی بدون `.git` و push مستقیم است؛ تغییرات روی بسته تحویلی `Dollarino-V11.7.2-QA004-Complete-Final.zip` (`SHA256: d98ad0d8cb7f710cd7c4004baa8044f5d137e960b9496e33312fad2254fc0db9`) ثبت و در `RELEASE-MANIFEST-QA004.json` جهت commit به مسئول مخزن لیست شده‌اند.
- **regressionهای اضافه‌شده و نتیجه اجرای آن‌ها:**
  - سرور (`apps/worker/src/__tests__/qa004-d19-lock.test.ts` — **۳/۳ پاس** در Miniflare 5): (۱) رد تغییر هر یک از `TP2`، `TP3`، `marginUsd` یا تغییر تنظیمات حساب میان preview و execute با `409 SETUP_CHANGED_CONFIRM_REQUIRED`؛ (۲) رد `allowStale=true` بدون `staleConsentAccepted=true` با `409 STALE_SIGNAL_REVALIDATION_REQUIRED` و رد SL نقض‌شده حتی با رضایت `staleConsentAccepted=true` با `409 STALE_SIGNAL_INVALIDATED`؛ (۳) اجرای معتبر `PAPER` و ثبت رکورد `trades` با همان پارامترهای قفل‌شده.
  - کلاینت (`apps/web/src/__tests__/qa004-d16-d19-react.test.tsx` — بخش D19 **پاس** در `jsdom` + `@testing-library/react`): رد پاسخ دیررس preview متعلق به `reviewId` قدیمی و قفل‌بودن دکمه تایید تا دریافت preview جدید و هنگام خطای preview.
  - اجرای زنده روی `wrangler dev --local` (`4.169.1`): دست‌کاری `tp2` -> **`409 SETUP_CHANGED_CONFIRM_REQUIRED`**، `allowStale` بدون رضایت -> **`409 STALE_SIGNAL_REVALIDATION_REQUIRED`**، اجرای معتبر PAPER -> **`200`** و بستن معامله با `serviceFee: 0` -> **`200`**.
- **محدودیت یا ریسک باقی‌مانده:** تست‌های مالی فقط در محیط ایزوله و حالت `PAPER` اجرا شده‌اند؛ استقرار و تایید روی سرور تولیدی Cloudflare پس از انتشار توسط مسئول مخزن لازم است.

---

### ۲.۲ `D16` — بازیابی ناقص کاشی فعال پس از reload
- **وضعیت:** **رفع‌شده**
- **علت و فایل‌های تغییرکرده:**
  - *علت:* در reload کامل، `activePaneId` از `localStorage` بازیابی می‌شد اما مقدار اولیه `primarySymbol` و `timeframe` در والد (`App.tsx` / `TerminalPage.tsx`) پیش‌فرض روی `BTCUSDT` / `15m` باقی می‌ماند یا effect همگام‌سازی داخل `MultiChartGrid.tsx` باعث می‌شد کاشی فعال هنگام mount با state والد mismatch شود و بدون انتخاب رها گردد.
  - **فایل‌های تغییرکرده:**
    - `apps/web/src/lib/multichart-state.ts` — سخت‌گیرانه‌کردن `sanitizeSymbol` (`/^[A-Z0-9]{3,24}$/`) و تضمین بازیابی امن و اتمیک آرایه کاشی‌ها + `activePaneId` حتی برای `localStorage` خراب یا نسخه قدیمی.
    - `apps/web/src/components/tv/MultiChartGrid.tsx` — افزودن `pendingInternalSyncRef` برای هماهنگی چرخه کلیک/انتخاب کاشی با propهای والد و پیشگیری از بازنویسی ناخواسته state پس از mount یا تغییر چیدمان.
    - `apps/web/src/pages/TerminalPage.tsx` و `apps/web/src/App.tsx` — بازیابی اتمیک `terminalSymbol`، `timeframe` و `activePaneId` هنگام مقداردهی اولیه برنامه.
- **commit دقیق:** تحویل‌شده در بسته `Dollarino-V11.7.2-QA004-Complete-Final.zip` و فهرست `RELEASE-MANIFEST-QA004.json` (به‌علت فقدان `.git` در محیط sandbox).
- **regressionهای اضافه‌شده و نتیجه اجرای آن‌ها:**
  - React RTL (`apps/web/src/__tests__/qa004-d16-d19-react.test.tsx` — بخش D16 **پاس**): mount واقعی کامپوننت روی `2×2`، انتخاب `p2` (`ETHUSDT` `1h`)، تغییر `2×1`/`2×2`، پاکسازی/بازیابی از storage خراب، و اطمینان از اینکه تغییر کاشی دوم تایم‌فریم کاشی ۱ (`15m`) را دستکاری نمی‌کند و پس از remount کاشی فعال، هدر و تیکت هم‌خوان می‌مانند.
  - مرورگر واقعی Playwright (`Chromium 159.0.8154.6` روی `wrangler dev --local` در `1440x900`): کلیک `2×2`، انتخاب کاشی `p2` (`ETHUSDT`, `1h`)، اجرای **`page.reload({ waitUntil: 'networkidle' })`** کامل، و تایید خودکار و بصری در تصویر `v11.7.2-qa004_d16-reload-1440x900_terminal-2x2.png`: دقیقاً **۱ کاشی فعال (`p2`: `ETHUSDT`, `1h`)**، هدر **`1h` / `ETHUSDT`**، فرم سفارش **`Trade ETHUSDT` / `1h`**، و حفظ **`BTCUSDT 15m`** در `p1` بدون خطا (`pageErrors: []`, `consoleErrors: []`).
- **محدودیت یا ریسک باقی‌مانده:** ندارد (با همپوشانی هم‌زمان unit، React RTL mount و Playwright full reload تایید شده است).

---

### ۲.۳ `D13` — هشدارهای باقی‌مانده وابستگی توسعه
- **وضعیت:** **رفع‌شده**
- **علت و فایل‌های تغییرکرده:**
  - *علت:* در QA-003، نسخه‌های قدیمی‌تر `wrangler@4.86.0` و زنجیره `miniflare`/`undici`/`ws`/`sharp`/`esbuild` به‌علت محدودیت Node 20 در محیط قبلی نگه‌داشته شده بودند که ۶ advisory (۵ high و ۱ low) ایجاد می‌کرد.
  - **فایل‌های تغییرکرده:**
    - `.nvmrc` (`22`)، `package.json` (`engines: { "node": ">=22.12.0", "npm": ">=10.0.0" }`)
    - `.github/workflows/deploy.yml` و `.github/workflows/android-apk.yml` (ارتقا به `node-version: '22'`)
    - `apps/worker/package.json` (ارتقای `wrangler@^4.169.1`)
    - `apps/web/package.json` (افزودن `jsdom` و `@testing-library/react` در `devDependencies` برای تست‌های React)
    - `package-lock.json` (lockfile بازسازی‌شده و تاییدشده با `npm ci` شامل پکیج‌های ارتقایافته: `wrangler@4.169.1`, `miniflare@5.20261127.1-beta`, `undici@7.30.2`, `ws@8.21.0`, `sharp@0.35.5`, `esbuild@0.28.2`, `vite@8.4.0`, `vitest@4.1.12`)
- **commit دقیق:** تحویل‌شده در بسته `Dollarino-V11.7.2-QA004-Complete-Final.zip` و `RELEASE-MANIFEST-QA004.json`.
- **regressionهای اضافه‌شده و نتیجه اجرای آن‌ها:**
  - پس از `npm ci --no-audit --no-fund` روی Node `v22.23.5` و npm `10.9.9`:
    - `npm audit --omit=dev`: **`found 0 vulnerabilities`**
    - `npm audit` (کامل شامل کل `devDependencies`): **`found 0 vulnerabilities`**
  - کل `npm run typecheck`, `npm run build`, `npm test` (`47/47`, `234/234`) و اجرای زنده `wrangler dev --local` (`4.169.1`) بدون خطا پاس شدند.
- **محدودیت یا ریسک باقی‌مانده:** محیط اجرای CI/توسعه حتماً باید از Node `>=22.12.0` (مشخص‌شده در `.nvmrc` و `engines`) استفاده کند.

---

### ۲.۴ `D14` — نبود تحویل یکسان و قابل ردیابی میان Drive و GitHub
- **وضعیت:** **رفع جزئی (آماده تحویل دقیق به مسئول مجاز مخزن؛ فاقد commit مستقیم گیت‌هاب در sandbox)**
- **علت و فایل‌های تغییرکرده:**
  - *علت:* فضای کاری sandbox فاقد پوشه `.git` است و کانکتور GitHub نیز در این محیط در دسترس نیست (`unsupported`)؛ لذا هر چند سورس با workflowهای کامیت `f611ecab` و ساختار Node 22 هم‌تراز شده و `version-guard` `14/14` روی `11.7.2` پاس است، ثبت commit و tag واقعی روی GitHub `main` نیازمند اقدام مسئول مجاز مخزن است.
  - **فایل‌های اضافه‌شده/تغییرکرده:**
    - `RELEASE-MANIFEST-QA004.json` — مانیفست کامل حاوی `releaseId: v11.7.2-qa004-20261129`، مرجع پایه (`f611ecab` و SHA256 بسته قبلی)، جداسازی صریح لیست **فایل‌های سورس تغییرکرده** از **خروجی‌های تولیدی بسته‌بندی** (`apps/web/dist/*`, `apps/android/app/src/main/assets/public/*`, `apps/web/public/downloads/dollarino-extension*.zip`) و checksum اکستنشن‌ها.
    - `DEV-WORKLOG.md` (`[DEV-006]`) و `QA-004-RESPONSE.md` — همگام‌سازی کامل مستندات و Drive.
- **commit دقیق:** هنوز commit جدیدی روی GitHub `main` (`f611ecab175bc380fd439cc7742a5aebc13e9b60`) push نشده است؛ بسته نهایی سورس و مانیفست برای commit با tag پیشنهادی **`v11.7.2-qa004`** تحویل مسئول مجاز مخزن می‌شود.
- **regressionهای اضافه‌شده و نتیجه اجرای آن‌ها:**
  - `node scripts/version-guard.mjs`: پاس (**۱۴/۱۴** چک روی `11.7.2`).
  - `/api/health` در اجرای زنده Wrangler `4.169.1`: بازگرداندن دقیق `version: "11.7.2"`.
  - بازبینی خودکار محتوای `dollarino-complete-project-v11.7.2.zip` (`515` فایل): فاقد `.dev.vars`, `node_modules`, `.wrangler`, و `dist`.
- **محدودیت یا ریسک باقی‌مانده:**
  1. مسئول مجاز مخزن باید محتوای `Dollarino-V11.7.2-QA004-Complete-Final.zip` را روی `main` commit و با `v11.7.2-qa004` tag کند (با تفکیک یا حفظ تصمیم repo در مورد `assets/public` و `downloads/*.zip` طبق `RELEASE-MANIFEST-QA004.json`).
  2. نسخه تولیدی Cloudflare Worker زنده باید از روی همین بسته مجدداً دیپلوی شود تا endpointهای live با این تحویل هم‌سان گردند.

---

### ۲.۵ `D12` — تکمیل شواهد ریسپانسیو و رفع نقص‌های مشاهده‌شده
- **وضعیت:** **تکمیل شواهد روی ۵ viewport (رفع ۲ نقص واقعی مشاهده‌شده؛ محدودیت نبود دستگاه فیزیکی iOS/Android ثبت شد)**
- **علت و فایل‌های تغییرکرده:**
  - *نقص‌های واقعی مشاهده‌شده در بازبینی بصری تصاویر تولیدی:*
    1. در نمای افقی موبایل (`844x390`) و حالت کیبورد نرم (`390x460`)، داک پایین `.liquid-shell` با ارتفاع ثابت `86px` روی کنترل‌های چارت (`1×1 / 2×1 / 2×2` / `Watchlist`) و دکمه‌های صفحه می‌افتاد.
    2. در بازه عرض `640px–1023px` (مشاهده‌شده در `844x390`)، نمایش هم‌زمان آواتار/ساعت + برچسب‌های متنی `Guide`، `Support`، تغییر زبان و `Start Bot` در یک ردیف هدر باعث سرریز و مخفی‌شدن دکمه‌های `$9,995`، `Start Bot` و **`Wallet` (`header-trust-wallet-btn`)** در سمت راست تصویر می‌شد. همچنین چند دکمه لمسی در هدر موبایل `h-7` (`28px`) و سوییچر `Simple/Pro` `23px` ارتفاع داشتند.
  - **فایل‌های تغییرکرده:**
    - `apps/web/src/index.css` — افزودن `@media (max-height: 500px)` برای پنهان‌سازی `.liquid-shell` در ارتفاع کم (با حفظ دسترسی کامل ناوبری از دکمه همبرگری Menu در هدر)، تنظیم `.app-main-pad` و کوچک‌تر کردن `.dz-orb`.
    - `apps/web/src/components/Layout.tsx` — محدودکردن آیتم‌های ثانویه هدر (آواتار/ساعت، متن `Guide`/`Support`، زبان، و `Start Bot`) به `lg:` (`>=1024px`) تا در تبلت و موبایل افقی (`844x390`) دکمه‌های اصلی + `$9,995` + **`Wallet`** کامل در هدر جا بگیرند؛ افزایش اندازه لمس دکمه‌های آیکون هدر موبایل به `h-8` (`32px`) و دکمه‌های سوییچر `Simple/Pro` به `min-h-[28px]`.
- **commit دقیق:** تحویل‌شده در بسته `Dollarino-V11.7.2-QA004-Complete-Final.zip` و مستند در `RELEASE-MANIFEST-QA004.json`.
- **نتایج ماتریس ۳۵گانه Playwright Chromium `159.0.8154.6` (پس از اصلاح و بازسازی بیلد):**
  - ۵ viewport تست‌شده: `360x800` (موبایل باریک)، `390x844` (موبایل استاندارد)، `844x390` (موبایل افقی)، `390x460` (کیبورد نرم)، `1440x900` (دسکتاپ).
  - وضعیت‌های بررسی‌شده: `landing`، `auth-form` (دریافت توکن/فرم ثبت‌نام)، `overview`، `menu-drawer-open` (باز و بسته‌شدن واقعی منوی کشویی)، `terminal`، `markets`، `radar`، `confirm-trade-sheet-open` (بازشدن و بررسی کامل شیت تایید معامله)، `copy`، `portfolio`، `services`.
  - **نتایج متریک در کل ۳۵ ردیف:**
    - `overflowPx = 0` در **۳۵/۳۵** ردیف.
    - `pageErrors = 0` و `consoleErrors = 0` در **۳۵/۳۵** ردیف.
    - `consoleWarnings`: فقط ۲ هشدار استاندارد `Telegram.WebApp` نسخه 6.0 در محیط مرورگر غیرازتلگرام (۰ خطا).
    - `clippedCount` (خارج از نوار متحرک `LiveTickerBar` و `.overflow-x-auto`): **۰** در تمام نمای landing، auth، overview، menu، terminal، radar، copy، portfolio، services، **به ویژه `844x390` و `390x460`** (موارد ۱ در `markets` و `confirm-sheet` فقط ویجت لبه‌چسب `Open Dollarino AI Assistant` است که طراحی عمدی `translate` docked دارد).
    - **بازبینی بصری مستقیم (با مشاهده ۳۶ تصویر PNG و مقایسه پیش/پس از اصلاح):** در تصاویر نهایی `844x390` (`mobile-landscape_terminal.png`, `mobile-landscape_overview.png`) و `390x460` (`mobile-softkb_terminal.png`, `mobile-softkb_overview.png`) تمام دکمه‌های هدر از جمله `$9,995` و `Wallet` کامل دیده می‌شوند و نوار پایین روی ابزار چارت نمی‌افتد؛ در `360x800` تمام فرم‌ها، منوی کشویی و `ConfirmTradeSheet` خوانا و قابل لمس‌اند و در `1440x900` ظاهر دسکتاپ بدون تغییر حفظ شده است.
  - بایگانی کامل ۳۶ اسکرین‌شات با برچسب `v11.7.2-qa004_<viewport>_<page>.png` و گزارش `qa004-live-report.json` در بسته شواهد `dollarino-qa004-evidence-v11.7.2.zip` قرار دارد.
- **محدودیت یا ریسک باقی‌مانده:** تست روی **دستگاه فیزیکی واقعی iOS (Safari / WebKit) و Android WebView** به دلیل نبود سخت‌افزار فیزیکی در این محیط اجرا نشده است و برای تایید نهایی WebKit/لمس واقعی دستگاه توصیه می‌شود.

---

## ۳. نتایج بخش ۷ — اجرای کامل با ابزار بومی بسته (Node 22 + Wrangler 4.169.1 / Miniflare 5)

تمام دستورات زیر بدون استفاده از ابزار قدیمی و بدون حذف/نادیده‌گرفتن تست، روی Node `v22.23.5` و پس از آخرین تغییر سورس اجرا شده‌اند:

- **نسخه‌های دقیق محیط اجرا:**
  - `node`: **`v22.23.5`** | `npm`: **`10.9.9`**
  - `wrangler`: **`4.169.1`** | `miniflare`: **`5.20261127.1-beta`**
  - `vite`: **`8.4.0`** | `vitest`: **`4.1.12`** | `esbuild`: **`0.28.2`** | `undici`: **`7.30.2`** | `ws`: **`8.21.0`** | `sharp`: **`0.35.5`**
  - مرورگر E2E: Playwright + Chromium **`159.0.8154.6`**

- **۱. نصب تکرارپذیر از lockfile و ممیزی امنیت:**
  - `npm ci --no-audit --no-fund` -> **`EXIT_CODE=0`** (`added 295 packages in 10s`)
  - `npm audit --omit=dev` -> **`found 0 vulnerabilities`**
  - `npm audit` -> **`found 0 vulnerabilities`**

- **۲. بررسی تایپ، نگهبان نسخه و بیلد:**
  - `npm run typecheck` (`core` + `worker` + `web`) -> **`EXIT_CODE=0`**
  - `npm run build` (`version-guard.mjs` **14/14** + `core` + `vite build` **1699** ماژول) -> **`EXIT_CODE=0`**
  - `npm run build:android` (`86` فایل وب همگام‌شده) و `node scripts/build-extensions.mjs` (۳ اکستنشن) -> **`EXIT_CODE=0`**

- **۳. اجرای کل مجموعه تست‌های بومی (`npm test`):**
  - دستور: `npm test` (ثبت در `section7-test-suite.log`) -> **`NPM_TEST_EXIT_CODE=0`**
  - نتیجه کل: **`47/47` فایل تست PASSED | `234/234` تست PASSED | `0 failed` | `0 skipped`**
    - `@dollarino/core`: **`1/1` فایل (`20/20` تست)** — `1.50s`
    - `@dollarino/web` (`jsdom` + `@testing-library/react`): **`2/2` فایل (`7/7` تست)** (`qa003-web-logic.test.ts` `3/3` + `qa004-d16-d19-react.test.tsx` `4/4`) — `2.43s`
    - `@dollarino/worker` (`miniflare@5.20261127.1-beta`): **`44/44` فایل (`207/207` تست)** (۴۳ سوئیت اصلی و مهاجرت‌شده + `qa004-d19-lock.test.ts` `3/3`) — `188.77s`

- **۴. D1 Migration و راه‌اندازی Worker بومی با Wrangler `4.169.1` (`--local`):**
  - `npx wrangler d1 migrations apply dollarino-db --local --persist-to /tmp/qa004-wrangler-state` -> اعمال همه **۵۹ migration** (`0001_init.sql` تا `0059_qa_fixes_security_and_integrity.sql`) با **`MIGRATIONS_EXIT=0`** (ثبت در `section7-d1-migrations.log`).
  - `npx wrangler dev --local --ip 0.0.0.0 --port 8787 --persist-to /tmp/qa004-wrangler-state` -> راه‌اندازی موفقWorker + D1 + Durable Object (`TradingBotCoordinator`) + Static Assets (`Ready on http://0.0.0.0:8787`).

- **۵. Smoke Test زنده مالی/امنیتی (`PAPER`) و Playwright E2E روی Wrangler `4.169.1`:**
  1. `GET /api/health` -> **`200`** (`version: "11.7.2"`)
  2. `GET /api/admin/overview` (بدون توکن) -> **`401`**؛ (با کاربر غیرادمین) -> **`403`**
  3. `POST /api/auth/register` -> **`201`** -> `POST /api/auth/complete-profile` -> **`200`** -> `POST /api/trading/accept-risk-terms` -> **`200`**
  4. `GET /api/trading/dashboard` -> **`200`**, `Cache-Control: no-store`, موجودی دمو `$10000.00`
  5. `POST /api/trading/orders/preview` -> **`200`** (`previewVersion: pv_...`, `marginUsd: 1000`)
  6. **D19 زنده (تغییر `tp2`):** `POST /api/trading/signals/execute` با `tp2` دست‌کاری‌شده -> **`409 SETUP_CHANGED_CONFIRM_REQUIRED`**
  7. **D19 زنده (`allowStale` بدون رضایت):** -> **`409 STALE_SIGNAL_REVALIDATION_REQUIRED`**
  8. **اجرای معتبر PAPER و بستن معامله + D22:** `execute` (`200`, `tradeId`) و `POST /api/trading/positions/:id/close` (`200`, `serviceFee: 0`, `totalExecutionFee: 4.9942`)
  9. **D16 مرورگر واقعی (`page.reload()`):** تغییر کاشی `p2` به `ETHUSDT` `1h` در حالت `2×2`، رفرش کامل صفحه، و تایید دقیقاً `1` کاشی فعال `p2` (`ETHUSDT 1h`)، هم‌خوانی هدر (`1h`) و تیکت (`Trade ETHUSDT` / `1h`) و ثبات `BTCUSDT 15m` در `p1`.

---

## ۴. بسته‌های نهایی تحویلی (`SHA256` و شناسه‌های Google Drive)

| نام فایل بسته / سند | مسیر پوشه در Drive (`1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`) | اندازه (Bytes) | `SHA256` | Drive File ID |
|---|---|---|---|---|
| **`Dollarino-V11.7.2-QA004-Complete-Final.zip`** | `01 — Source & Android Packages` | `10,831,225` | `d98ad0d8cb7f710cd7c4004baa8044f5d137e960b9496e33312fad2254fc0db9` | `1Bj9mnExGEbHEN7iNSiP7Es5j0TrE0Itj` |
| **`Dollarino-Android-App-Source-v11.7.2-QA004-Final.zip`** | `01 — Source & Android Packages` | `3,461,512` | `4ac92fcaff30c398e2046ea5cfcd4f3f02741e6bfa28db9371d8e30aa0b340c4` | `1QIGsMr7LvqfohLGHl0PzzqHSepNSW3Qv` |
| **`dollarino-extension-chrome-v11.7.2.zip`** | `02 — Browser Extensions` | `423,666` | `b6e1cf6f973778ba6a64dc62341894bc7141e45ac216a159fb5faacd909600c4` | `1ycO3Ox2BwRICx1-P9llFN_GzDCipcemP` |
| **`dollarino-extension-edge-v11.7.2.zip`** | `02 — Browser Extensions` | `423,675` | `e48b86f13ecfffcb3a00bb8cf320b45855341fbcf8073be9ee49012b645c91de` | `1kRNcmeFFN4PrilD3aGbB9w_l-5N7Dlh3` |
| **`dollarino-extension-firefox-v11.7.2.zip`** | `02 — Browser Extensions` | `423,743` | `3de1bf83902f4b97660f51828959449e404e0f69a73e4152a881afc1703ed3f5` | `1hrxtMe1NJNNgi3w51VW6MQ2v6dnz0Tn5` |
| **`dollarino-qa004-evidence-v11.7.2.zip`** | `03 — Docs, QA & DEV-WORKLOG` | `6,508,595` | `3b61ed99991deac3316d65d49066f4f7821d3e23b495eee3fa26457b9af6fcaa` | `1fAa_rddj2-yPZdez2etf4DqNg6I1zSK6` |
| **`DEV-WORKLOG.md`** (شامل `[DEV-006]`) | `03 — Docs, QA & DEV-WORKLOG` | — | آپدیت روی ID ثابت | `1FNqs4I4tV50H6U0LtdMRX46hb75N18KL` |

*(نسخه‌های پیش از QA-004 برای نگهداری تاریخچه در پوشه آرشیو `1X15dmiVIGrDFfBwgUCK2LxmnEjlRc2zg` با شناسه `1PcW9_22_nXAfeqB1-BLLTdywLt8IRBAe` و `1x1zXhq8NObBDdn70db_NvH6-v63RgOkb` نگهداری شده‌اند.)*
