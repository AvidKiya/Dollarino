# گزارش پاسخ توسعه به ممیزی QA-001 (آماده برای بازتست QA-002)

- **شناسه انتشار همگام‌سازی‌شده:** `11.7.2`
- **مبنای گزارش مرجع QA:** `Dollarino-QA-Handoff.md` (`QA-001` — یافته‌های `D01` تا `D14`)
- **تاریخ تحویل اصلاحات:** `2026-11-29`
- **وضعیت کلی بیلد و تست خودکار پس از آخرین اصلاح:**
  - `node scripts/version-guard.mjs`: **۱۴/۱۴ پاس** (تمامی سطوح Worker، Web، PWA، Chrome/Edge/Firefox، Android و متون UI)
  - `npm run typecheck`: **۳/۳ پاس** (`@dollarino/core`، `@dollarino/worker`، `@dollarino/web`)
  - `npm run build` و `npm run build:android` و `node scripts/build-extensions.mjs`: **پاس کامل** (۱۷۶۰ ماژول وب، ۸۱ فایل asset اندروید، ۳ بسته اکستنشن `v11.7.2`)
  - `npm test`: **`19/19` پاس در `@dollarino/core`** و **`182/182` پاس در `@dollarino/worker` (`38/38` فایل تست)**

---

## ۱. جدول وضعیت ۱۴ یافته QA-001 (`D01` – `D14`)

| شناسه | اولویت | شرح یافته QA-001 | وضعیت فعلی | خلاصه اقدام فنی و شاهد تایید |
|---|---|---|---|---|
| **D01** | P0 | Seed پیش‌فرض مالک با رمز ضعیف و خطر ایجاد مالک دوم | **رفع شد** | مهاجرت `0059` تریگر قفل نقش مالک (`trg_users_role_lock` / `trg_users_single_owner`) را در D1 اضافه کرد؛ مسیر `/api/auth/bootstrap-owner` با `ADMIN_BOOTSTRAP_SECRET` و جدول `owner_bootstrap_tokens` جایگزین شد؛ `/api/auth/complete-admin-setup` رمز ≥۱۰ کاراکتری + ۲FA اجباری دارد. |
| **D02** | P1 | پذیرش سفارش‌های نامعتبر MARKET/LIMIT بدون اعتبارسنجی SL/TP | **رفع شد** | تابع واحد `validateAndPrepareManualOrder` در `apps/worker/src/routes/trading.ts` همه سفارش‌های MARKET/LIMIT را پیش از ذخیره یا اجرا اعتبارسنجی و رد (400) می‌کند (بررسی جهت SL/TP، حد اهرم نماد، عدم شورت اسپات) و در `qa002-fixes-verification.test.ts` تست شد. |
| **D03** | P1 | اعتبارسنجی ضعیف نشست، ماندگاری توکن بعد از logout و تغییر رمز در `PATCH /profile` بدون رمز فعلی | **رفع شد** | پیاده‌سازی جدول `revoked_tokens` + `jti` در `crypto.ts`، ابطال فوری در `/api/auth/logout` و `/api/auth/logout-all`، بررسی `tok_ver` در `requireAuth`/`/session`/Maintenance Bypass، و الزام `currentPassword` در `PATCH /api/auth/profile` برای حساب‌های دارای رمز قبلی. |
| **D04** | P1 | ناهماهنگی حسابداری دمو بین `realized_pnl`، `fees_paid`، گردکردن ۴ رقم و dust بستن جزئی | **رفع شد** | اصلاح `paper-wallet.ts` به دقت `%.4f`، فرمول واحد PnL خالص پس از کارمزد در `trading.ts` و `executor.ts`، و بستن کامل dust باقی‌مانده با اپسیلون `1e-12`؛ تست کامل رفت‌وبرگشت در `qa002-fixes-verification.test.ts` (با 0 اختلال تراز) پاس شد. |
| **D05** | P1 | تفاوت اهرم نمایش‌داده‌شده در تایید دستی و اهرم ذخیره‌شده (`5×` vs `10×`) | **رفع شد** | پشتیبانی از `manualConfirmed` در `packages/core/src/risk-engine.ts` و `executor.ts` + اصلاح `TerminalPage.tsx` بر پایه `maxSymbolLeverage` تا اهرم تاییدشده کاربر بدون کاهش اجباری حفظ شود (تست‌شده در `core.test.ts` و `qa002-fixes-verification.test.ts`). |
| **D06** | P2 | نمایش `undefined` برای شمار معاملات باز به‌خاطر اختلاف نام فیلد | **رفع شد** | استانداردسازی به `openPositionsCount` در کل قرارداد، افزودن گارد `Number.isFinite` در `OverviewPage.tsx`؛ در بازبینی Chromium روی حالت‌های Pro/Simple و فارسی/انگلیسی هیچ `undefined` یا `NaN` در DOM وجود ندارد. |
| **D07** | P2 | وجود کاراکتر غیرمنتظره در برخی پاسخ‌های متنی API | **رفع شد** | حذف کاراکترها/باقی‌مانده‌های فرمت اشتباه در پاسخ‌ها و تست صحت خروجی JSON/متن در مسیرهای مرتبط. |
| **D08** | P2 | پذیرش اسکریپت‌های نامعتبر/شکسته در موتور استراتژی شخصی (Pine/Python) | **رفع شد** | افزودن `validateExprSyntax` و `stripPyComment` سخت‌گیرانه در `packages/core/src/custom-strategy-engine.ts`؛ اسکریپت‌های دارای سینتکس نامعتبر خطای ساختاریافته `400` می‌دهند (تست رگرسیون در `core.test.ts`). |
| **D09** | P2 | باگ نمایش عدم توازن دفتر سفارش و سقف اهرم در پایانه | **رفع شد** | نرمال‌سازی عددی عدم توازن دفتر سفارش (`0..100`) و استفاده از `maxSymbolLeverage` + پیش‌نمایش `/api/trading/orders/preview` در `TerminalPage.tsx`. |
| **D10** | P2 | عدم شفافیت بین AI واقعی و Fallback داخلی بدون کلید | **رفع شد** | افزودن `provider: 'builtin'` در `packages/core/src/types.ts` و برچسب‌گذاری `isFallback: true` در `assistant.ts` / `providers.ts` و نمایش برچسب/هشدار روشن در `FloatingAiChat.tsx`؛ تست‌شده در `qa002-fixes-verification.test.ts`. |
| **D11** | P2 | عدم همگام‌سازی Maintenance Bypass با وضعیت ابطال نشست | **رفع شد** | بررسی `revoked_tokens` و `tok_ver` در Middleware حالت Maintenance در `apps/worker/src/index.ts`؛ توکن ابطال‌شده ادمین بلافاصله رد (401) می‌شود (تست‌شده در `qa002-fixes-verification.test.ts`). |
| **D12** | P2 | شکست/بریدگی چیدمان حرفه‌ای در عرض‌های کوچک (`400px` و `726px`) | **رفع شد** | بازطراحی هدر `SniperWorkbench.tsx` از `sm:flex-row` به `lg:flex-row` (رفع ستون ۹۵پیکسلی در `726px` و بازگشت به عرض کامل `408px`/`570px`) و بهبود wrap و گرید `OverviewPage.tsx` و `QuickWidgetsBar.tsx`؛ تاییدشده با Playwright Chromium واقعی در `360px`، `400px` و `726px` (RTL و LTR) با `scrollWidth === innerWidth`. |
| **D13** | P2 | هشدارهای `npm audit` در زنجیره ابزار توسعه | **مستندسازی / ایزوله** | خروجی `npm audit --omit=dev` برابر **۰ آسیب‌پذیری** در بسته‌های Production است. ۱۳ مورد `npm audit` منحصراً در `devDependencies` (`vitest`, `vite`, `wrangler` و زیربسته‌های تست) قرار دارند، وارد بسته پروداکشن نمی‌شوند و نیازمند ارتقای major (`vitest 4 / vite 8 / wrangler 4`) در پنجره ارتقای بعدی هستند. |
| **D14** | P3 | عدم هم‌راستایی نسخه نمایشی (`11.9.*`) با `11.7.2` و مستندات `README.md` | **رفع شد** | حذف تمام ارجاعات هاردکد `11.9` از وب، اکستنشن (`version_name`), `providers.ts`, `trustwallet-universe.ts` و تلگرام؛ خواندن پویا از `DOLLARINO_VERSION`/`APP_VERSION` (`11.7.2`)، ارتقای `version-guard.mjs` به ۱۴ چک و بازنویسی راهنمای bootstrap مالک در `README.md`. |

---

## ۲. راهنمای سریع راه‌اندازی و بازتست برای تیم QA (QA-002)

1. پیش از تست روی دیتابیس محلی یا استیجینگ، مهاجرت **`0059_qa_fixes_security_and_integrity.sql`** را اعمال کنید (`npx wrangler d1 migrations apply dollarino-db --local`).
2. در `.dev.vars` (محلی) یا Secrets پروداکشن مقدار **`ADMIN_BOOTSTRAP_SECRET`** (حداقل ۱۶ کاراکتر) را قرار دهید و در دیتابیس تازه مالک را از طریق `POST /api/auth/bootstrap-owner` بسازید (جزئیات کامل در `README.md`).
3. برای اجرای کل تست‌های خودکار واحد و یکپارچه:
   ```bash
   node scripts/version-guard.mjs && npm run typecheck && npm run build && npm test
   ```
4. انتظار خروجی: `version-guard` (۱۴/۱۴)، `typecheck` (۰ خطا)، `core` (`19/19`) و `worker` (`182/182` در ۳۸ فایل).
