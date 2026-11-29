# دفترچه رسمی گزارش کار توسعه دلارینو (`DEV-WORKLOG.md`)

> **نقش این سند در جریان کار ۳ تبه:**
> - **تب ۱ (مسئول تست پروژه / QA):** بررسی دقیق موارد نیازمند تست در هر تغییر، اجرای سناریوهای معرفی‌شده و تایید رفتار در وب، ربات، اندروید و اکستنشن.
> - **تب ۲ (مسئول آپدیت از گوگل درایو به گیت‌هاب و امنیت / Security & Release):** بررسی لیست دقیق فایل‌های تغییریافته، ریسک‌های امنیتی، Secretها و همگام‌سازی خروجی با ریپوی گیت‌هاب.
> - **تب ۳ (مسئول توسعه / Dev):** ثبت **اجباری و بلافاصله** هرگونه تغییر (حتی ویرایش یک فایل یا یک خط کد) در این فایل با ساختار یکسان زیر.

---

## اطلاعات ثابت همگام‌سازی و بیلد
- **مسیر ریشه پروژه در Workspace:** `/home/user/Dollarino`
- **نسخه هماهنگ فعلی (`version-guard.mjs`):** `11.7.2`
- **پوشه گوگل درایو مرجع:** [`Dollarino — Complete 10-Section Audited Production (V11.7.2)`](https://drive.google.com/drive/folders/1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6) (شناسه: `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6`)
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
