# دفترچه رسمی گزارش کار توسعه دلارینو (`DEV-WORKLOG.md`)

> **نقش این سند در جریان کار ۳ تبه:**
> - **تب ۱ (مسئول تست پروژه / QA):** بررسی دقیق موارد نیازمند تست در هر تغییر، اجرای سناریوهای معرفی‌شده و تایید رفتار در وب، ربات، اندروید و اکستنشن.
> - **تب ۲ (مسئول آپدیت از گوگل درایو به گیت‌هاب و امنیت / Security & Release):** بررسی لیست دقیق فایل‌های تغییریافته، ریسک‌های امنیتی، Secretها و همگام‌سازی خروجی با ریپوی گیت‌هاب.
> - **تب ۳ (مسئول توسعه / Dev):** ثبت **اجباری و بلافاصله** هرگونه تغییر (حتی ویرایش یک فایل یا یک خط کد) در این فایل با ساختار یکسان زیر.

---

## اطلاعات ثابت همگام‌سازی و بیلد
- **مسیر ریشه پروژه در Workspace:** `/home/user/Dollarino`
- **نسخه هماهنگ فعلی (`version-guard.mjs`):** `11.7.2`
- **پوشه مادر کل گوگل درایو (`Dollarino & Drive — Organized Hub`):** `1elWJs6HOX614hfoYPDSiilkJg-KHFEte`
- **پوشه مشخص پروژه دلارینو (`01 — Dollarino Project`, دارای لینک عمومی):** [`01 — Dollarino Project (پروژه دلارینو)`](https://drive.google.com/drive/folders/1a3uNfjriYLCHgN4iXwuLgCk-5ALtxoPz) (`1a3uNfjriYLCHgN4iXwuLgCk-5ALtxoPz`)
- **پوشه ثابت آخرین نسخه فعال (همواره آپدیت روی همین پوشه و شناسه‌ها):** [`01 — Latest Version (همیشگی و در حال آپدیت - V11.7.2)`](https://drive.google.com/drive/folders/1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6) (`1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`)
  - `01 — Source & Android Packages` (`1jjNtxA5vT4-IWULhjKT84dM9FAAdia2f`): سورس کامل `1gGys_TOyvhmZ13dEK1lbY8nQiRe50WSv`، اندروید `1t_uRiXtyAc00KWLA2a-oGYBF4VAJxSlq`
  - `02 — Browser Extensions (Chrome, Edge, Firefox)` (`1fbhbgJ2eU-0ug7Y3cTYO0Nvx10HN2M1_`): Chrome `1_-tyj2UNAGD7sgN4XbPSmsBUxWUQ9JV0`، Edge `1J5AlQDAsirsi8NeBs26kXr1YDtkV0Y9D`، Firefox `18PPX5bp4WWX_WWOd-_R5z4m2qGqwDxIF`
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
