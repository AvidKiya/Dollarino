# گزارش پاسخ توسعه به ممیزی QA-001 و QA-002 (به‌روزرسانی نهایی `11.7.2`)

- **شناسه انتشار همگام‌سازی‌شده:** `11.7.2`
- **مبنای گزارش‌های مرجع:** `Dollarino-QA-Handoff.md` (`QA-001` — یافته‌های `D01`..`D14`), `Dollarino-QA-Handoff (2).md` (`QA-002 v1.3` — یافته‌های `D15`..`D21` + بازبینی edge-caseهای `D01`/`D02`/`D08`/`D14`) و `Dollarino-First-Time-User-Report.md` (`FTU-01`..`FTU-09`)
- **تاریخ تحویل اصلاحات نهایی:** `2026-11-19`
- **وضعیت کلی بیلد و تست خودکار پس از آخرین اصلاح:**
  - `node scripts/version-guard.mjs`: **۱۴/۱۴ پاس** (تمامی سطوح Worker، Web، PWA، Chrome/Edge/Firefox، Android و متون UI)
  - `npm run typecheck`: **۳/۳ پاس** (`@dollarino/core`، `@dollarino/worker`، `@dollarino/web`)
  - `npm run build` و `npm run build:android` و `node scripts/build-extensions.mjs`: **پاس کامل** (۱۷۶۰ ماژول وب، ۸۱ فایل asset اندروید، ۳ بسته اکستنشن `v11.7.2`)
  - `npm test`: **`20/20` پاس در `@dollarino/core`** و **`183/183` پاس در `@dollarino/worker` (`38/38` فایل تست)**
  - `npm audit --omit=dev`: **`found 0 vulnerabilities`**

---

## ۱. جدول وضعیت یافته‌های QA-001 و QA-002 v1.3 (`D01` – `D21`) + بهبودهای `FTU-01`–`FTU-09`

| شناسه | اولویت | شرح یافته | وضعیت فعلی | خلاصه اقدام فنی و شاهد تایید |
|---|---|---|---|---|
| **D01** | P0 | Seed پیش‌فرض مالک، تکیه‌بر JWT/Master برای بوت‌استرپ، و عدم الزام 2FA پس از ساخت مالک | **رفع شد** | مهاجرت `0059` تریگر قفل نقش مالک (`trg_users_role_lock` / `trg_users_single_owner`) در D1؛ حذف کامل پذیرش `SESSION_JWT_SECRET`/`MASTER_ENCRYPTION_KEY` از مسیرهای بوت‌استرپ (`ADMIN_BOOTSTRAP_SECRET` اختصاصی یا یک‌بارمصرف الزامی است)؛ الزام رمز ≥۱۰ کاراکتر؛ ست `must_change_credentials = 1` روی `/bootstrap-owner` تا تکمیل 2FA اجباری قبل از دسترسی به `/api/admin/*` (تست‌شده در `clean-admin-bootstrap.test.ts`، `v10-upgrade.test.ts` و `qa002-fixes-verification.test.ts`). |
| **D02** | P1 | پذیرش سفارش‌های نامعتبر MARKET/LIMIT (حجم خیلی کوچک، marginMode نامعتبر، نماد جعلی، tick/ترتیب TP) | **رفع شد** | تشدید `validateAndPrepareManualOrder` در `apps/worker/src/routes/trading.ts`: Regex نماد + تطبیق زنده با مارکت، کران `0.1..100` `marginPct`، پذیرش انحصاری `ISOLATED`/`CROSS`، بازه `0.1x..10x` قیمت بازار و دقت اعشار روی `LIMIT`، ترتیب اکید `TP1/TP2/TP3`، و عبور مسیر `LIMIT` از `evaluateRiskGates` (تست‌شده در `qa002-fixes-verification.test.ts`). |
| **D03** | P1 | اعتبارسنجی ضعیف نشست، ماندگاری توکن بعد از logout و تغییر رمز در `PATCH /profile` بدون رمز فعلی | **رفع شد** | پیاده‌سازی جدول `revoked_tokens` + `jti` در `crypto.ts`، ابطال فوری در `/api/auth/logout` و `/api/auth/logout-all`، بررسی `tok_ver` در `requireAuth`/`/session`/Maintenance Bypass، و الزام `currentPassword` در `PATCH /api/auth/profile` برای حساب‌های دارای رمز قبلی. |
| **D04** | P1 | ناهماهنگی حسابداری دمو بین `realized_pnl`، `fees_paid`، گردکردن ۴ رقم و dust بستن جزئی | **رفع شد** | اصلاح `paper-wallet.ts` به دقت `%.4f`، فرمول واحد PnL خالص پس از کارمزد در `trading.ts` و `executor.ts`، و بستن کامل dust باقی‌مانده با اپسیلون `1e-12`؛ تست کامل رفت‌وبرگشت در `qa002-fixes-verification.test.ts` (با ۰ اختلال تراز) پاس شد. |
| **D05** | P1 | تفاوت اهرم نمایش‌داده‌شده در تایید دستی و اهرم ذخیره‌شده (`5×` vs `10×`) | **رفع شد** | پشتیبانی از `manualConfirmed` در `packages/core/src/risk-engine.ts` و `executor.ts` + اصلاح `TerminalPage.tsx` بر پایه `maxSymbolLeverage` تا اهرم تاییدشده کاربر بدون کاهش اجباری حفظ شود (تست‌شده در `core.test.ts` و `qa002-fixes-verification.test.ts`). |
| **D06** | P2 | نمایش `undefined` برای شمار معاملات باز به‌خاطر اختلاف نام فیلد | **رفع شد** | استانداردسازی به `openPositionsCount` در کل قرارداد، افزودن گارد `Number.isFinite` در `OverviewPage.tsx`. |
| **D07** | P2 | وجود کاراکتر غیرمنتظره در برخی پاسخ‌های متنی API | **رفع شد** | حذف کاراکترها/باقی‌مانده‌های فرمت اشتباه در پاسخ‌ها و تست صحت خروجی JSON/متن در مسیرهای مرتبط. |
| **D08** | P2 | پذیرش اسکریپت‌های دارای شناسه‌های تعریف‌نشده در موتور Pine/Python | **رفع شد** | پیاده‌سازی ردیابی شناسه‌های تعریف‌نشده (`undefinedIdents`، لیست سفید `KNOWN_PINE_IDENTIFIERS`/`KNOWN_PINE_IDENT_PREFIXES` و پشتیبانی از آرگومان‌های محلی توابع سطح بالا در `lookupVar`) در `packages/core/src/custom-strategy-engine.ts`؛ اسکریپت‌های نامعتبر با خطای خط‌دار رد می‌شوند (تست رگرسیون در `core.test.ts` — `20/20`). |
| **D09** | P2 | باگ نمایش عدم توازن دفتر سفارش و سقف اهرم در پایانه | **رفع شد** | نرمال‌سازی عددی عدم توازن دفتر سفارش (`0..100`) و استفاده از `maxSymbolLeverage` + پیش‌نمایش `/api/trading/orders/preview` در `TerminalPage.tsx`. |
| **D10** | P2 | عدم شفافیت بین AI واقعی و Fallback داخلی بدون کلید | **رفع شد** | افزودن `provider: 'builtin'` در `packages/core/src/types.ts` و برچسب‌گذاری `isFallback: true` در `assistant.ts` / `providers.ts` و نمایش برچسب/هشدار روشن در `FloatingAiChat.tsx`. |
| **D11** | P2 | عدم هم‌راستایی Maintenance Bypass با وضعیت ابطال نشست | **رفع شد** | بررسی `revoked_tokens` و `tok_ver` در Middleware حالت Maintenance در `apps/worker/src/index.ts`. |
| **D12** | P2 | شکست/بریدگی چیدمان حرفه‌ای در عرض‌های کوچک (`400px` و `726px`) | **رفع شد** | بازطراحی هدر `SniperWorkbench.tsx` از `sm:flex-row` به `lg:flex-row` و بهبود wrap و گرید `OverviewPage.tsx` و `QuickWidgetsBar.tsx`. |
| **D13** | P2 | هشدارهای `npm audit` در زنجیره ابزار توسعه | **تایید شده** | `npm audit --omit=dev` برابر **`found 0 vulnerabilities`**؛ موارد dev-only در بسته پروداکشن وارد نمی‌شوند. |
| **D14** | P3 | هم‌راستایی نسخه `11.7.2` و مستندات کامل `README.md` + رمز ≥۱۰ کاراکتر مالک | **رفع شد** | `version-guard.mjs` (`14/14`) و به‌روزرسانی `README.md` برای جریان دقیق `ADMIN_BOOTSTRAP_SECRET` + رمز ≥۱۰ کاراکتر + 2FA اجباری. |
| **D15** | P1 | ناهنجاری OHLC کندل‌ها و نبود اعتبارسنجی تایم‌فریم/نماد در `/market/klines` و `/market/overview` | **رفع شد** | افزودن `sanitizeCandlesOHLC` روی خروجی همه آداپتورهای بازار (`markets.ts`, `paper.ts`, `trading.ts`) + پاسخ `400` برای تایم‌فریم/نماد نامعتبر و `404` برای نمادهای ناموجود (تست‌شده در `qa002-fixes-verification.test.ts`). |
| **D16** | P2 | تداخل انتخاب کاشی در `MultiChartGrid` (کلیک روی کاشی دوم کاشی اول را بازنویسی می‌کرد) | **رفع شد** | پیاده‌سازی `activePaneId` در `MultiChartGrid.tsx`؛ انتخاب یا تغییر نماد هر کاشی سایر کاشی‌ها را مستقل نگه می‌دارد. |
| **D17** | P2 | استخراج جهت «فقط لانگ» در عبارات چندکلمه‌ای فارسی/انگلیسی در `/api/my-ai/chat` | **رفع شد** | بازنویسی Regexهای جهت در `apps/worker/src/routes/my-ai.ts` (`فقط معاملات لانگ باز کن`, `شورت نگیر`) و تست در `qa002-fixes-verification.test.ts`. |
| **D18** | P2 | انتقال ناقص ستاپ AI از چت شناور به ترمینال (سطوح، اهرم، حالت ساده و بازشدن چارت) | **رفع شد** | انتقال کامل `leverage` و `autoOpenChart` در `FloatingAiChat.tsx` و جلوگیری از پاک شدن مقادیر `tradeOverlay` هنگام تغییر نماد در `TerminalPage.tsx` + فعال‌سازی حالت `PRICE`، نمایش بنر ستاپ و رسم سطوح در چارت ساده. |
| **D19** | P1 | اجرای بی‌خبر اسکنر با یک کلیک و نمایش جهت متفاوت از سیگنال استراتژی | **رفع شد** | افزودن `signalDirection`, `signalLeverage`, `signalConfidence`, `isStaleSetup` در `/scanner` و اتصال دکمه `Execute Setup` در `RadarLabPage.tsx` به پنجره تایید `ConfirmTradeSheet`. |
| **D20** | P1 | خطای `500` با ارسال بدنه JSON مثل `null`، آرایه یا اسکالر به endpointهای POST/PUT/PATCH | **رفع شد** | افزودن Middleware سراسری `/api/*` در `apps/worker/src/index.ts` برای رد بدنه‌های نامعتبر با `400 INVALID_JSON_BODY` (تست‌شده در `qa002-fixes-verification.test.ts`). |
| **D21** | P2 | رفتار یکسان دکمه‌های بازه زمانی در `TvSuperChart`، اسکرین‌شات بدون رسم‌ها و Fullscreen محدود به والد | **رفع شد** | سوئیچ هوشمند تایم‌فریم و زوم دقیق زمانی در `TvSuperChart.tsx`، ترکیب لایه SVG رسم‌ها روی PNG اسکرین‌شات، و استفاده از `createPortal(..., document.body)` در حالت Fullscreen. |
| **FTU-01..09** | UX | بهبودهای تجربه کاربر تازه‌کار فارسی | **رفع شد** | افزودن «شروع سریع دمو ($10K)» در `OnboardingAcademyModal`؛ کارت ۳۰ ثانیه‌ای + تنظیم خودکار ایمن در `OverviewPage`؛ ادغام غیرمخرب `risk_profile_json` در `PATCH /config` (`FTU-03`)؛ راهنمای زمینه‌محور بر اساس صفحه/موجودی در `assistant.ts` (`FTU-04`)؛ راهنمای اتصال دسکتاپ QR/آدرس عمومی در `TrustWalletConnectInline` (`FTU-05`)؛ پیشنهاد AI و توضیح شفاف کارمزد در ترمینال ساده (`FTU-07`)؛ بازه‌های زمانی واقعی و برچسب کارمزد در `PortfolioPage` (`FTU-08`)؛ اصلاح `820+` در `LandingPage` و `unicode-bidi: isolate` در `.font-num` (`FTU-09`). |

---

## ۲. راهنمای سریع راه‌اندازی و بازتست برای تیم QA

1. پیش از تست روی دیتابیس محلی یا استیجینگ، مهاجرت‌های تا **`0059_qa_fixes_security_and_integrity.sql`** را اعمال کنید (`npx wrangler d1 migrations apply dollarino-db --local`).
2. در `.dev.vars` (محلی) یا Secrets پروداکشن مقدار **`ADMIN_BOOTSTRAP_SECRET`** (حداقل ۱۶ کاراکتر) را قرار دهید، از طریق `POST /api/auth/bootstrap-owner` (با رمز ≥۱۰ کاراکتر) مالک را بسازید و بلافاصله `POST /api/auth/2fa/enable` را تکمیل کنید (جزئیات کامل در `README.md`).
3. برای اجرای کل تست‌های خودکار واحد و یکپارچه:
   ```bash
   node scripts/version-guard.mjs && npm run typecheck && npm run build && npm test
   ```
4. انتظار خروجی: `version-guard` (`14/14`), `typecheck` (۰ خطا), `core` (`20/20`), `worker` (`183/183` در ۳۸ فایل) و `npm audit --omit=dev` (`found 0 vulnerabilities`).
