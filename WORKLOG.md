# گزارش کار — نقش: اپدیت از گوگل درایو → گیت‌هاب + امنیت پروژه

> **این فایل ثابت است.** هر بار حتی یک فایل تغییر کند، یک ردیف جدید در بخش «لاگ تغییرات»
> اضافه می‌شود. قدیمی‌ترین ردیف بالاست، جدیدترین پایین. ردیف‌های قبلی هرگز حذف یا بازنویسی
> نمی‌شوند تا سابقهٔ کامل قابل حسابرسی بماند.

| | |
|---|---|
| **نقش این تب** | اپدیت از گوگل درایو به گیت‌هاب + امنیت پروژه |
| **تب‌های دیگر (هم‌کاران)** | ۱) مسئول تست پروژه · ۲) مسئول توسعه |
| **شاخهٔ کاری** | `arena/dbcebfb2-dollarino` (بر پایهٔ `799a727`) |
| **آخرین وضعیت `main`** | `e860ae4` — Merge PR #19 · QA010-R5 (11.7.6) روی شاخه |
| **تاریخ ایجاد این فایل** | 2026-11-28 (UTC) |

---

## ۱) دامنهٔ مسئولیت این نقش

- دریافت بستهٔ نسخهٔ جدید از **Google Drive** و آوردن آن به مخزن (بدون گم‌شدن اصلاحات مخزن).
- **امنیت:** نبود Secret/Token در کد و لاگ، بررسی وابستگی‌ها، سخت‌سازی هدرها و دسترسی‌ها.
- همگام نگه‌داشتن مهاجرت‌های D1، متغیرهای `wrangler.toml` و سطوح نسخه.
- بازبینی PRها از منظر امنیت و «آیا چیزی از مخزن عقب‌تر رفته؟».
- **خارج از دامنه:** نوشتن تست جدید (تب تست) · توسعهٔ فیچر (تب توسعه).

## ۲) قواعد کاری این نقش (تعهد ثابت)

1. **هیچ مرج یا دیپلوی مخرب بدون اجازهٔ صریح کاربر.** (به‌جز وقتی کاربر بگوید «مرج کن».)
2. **هیچ تست/assert حذف یا skip نمی‌شود** و هیچ خطایی پنهان نمی‌شود.
3. **هیچ Secret در کد، فایل، کامیت یا گزارش نوشته نمی‌شود.**
4. بستهٔ درایو **قبل از اعمال** با مخزن diff می‌شود؛ فایل‌های CI/امنیتی تازه‌ترِ مخزن حفظ می‌شوند.
5. پس از هر تغییر: `typecheck` → `test` → `build` + `version-guard` → `wrangler --dry-run` → مهاجرت محلی.
6. هر تغییر، حتی یک فایل، **بدون استثنا** در بخش ۵ ثبت می‌شود.

---

## ۳) وضعیت فعلی (خلاصهٔ یک‌نگاه)

| مورد | وضعیت |
|---|---|
| CI روی `main` | ✅ هر دو ورک‌فلو سبز |
| مهاجرت‌های D1 | ⏳ ۶۳/۶۳ تا `0063` **محلی** — پروداکشن روی `0059` تا مرج PR #20 |
| تست‌ها | ✅ 30/30 core · 16/16 web · 472/472 worker = **۵۱۸ تست** (۵۹ فایل) |
| Typecheck | ✅ ۰ خطا |
| گارد نسخه | ✅ `11.7.6` |
| زنجیرهٔ ابزار | ✅ Node 22.12+ · wrangler 4.169.1 · vitest 4.1.12 · vite 8.4.0 · miniflare 5 |
| آسیب‌پذیری Production | ✅ `npm audit --omit=dev` → **۰** |
| آسیب‌پذیری devDependencies | ✅ **۰ مورد** — `ws` به `8.23.1` وصله شد (GHSA-37g9-w4hg-h9qr) |
| APK اندروید | ✅ ساخته می‌شود (unsigned release) |
| Secret لو‌رفته در کد | ✅ هیچ‌کدام |
| توکن `cfut_…` که در چت گذاشته شد | ⚠️ **هنوز باطل نشده — اقدام کاربر لازم است** |
| `ADMIN_BOOTSTRAP_SECRET` (جدید در `0059`) | ⚠️ **باید در Secrets ست شود (≥۱۶ کاراکتر)** وگرنه bootstrap مالک کار نمی‌کند |

---

## ۴) کارهای باز (Backlog این نقش)

- [ ] **بازبینی امنیتی بستهٔ `0055`–`0058`**: بررسی `0057` (OTP/تایید زنده) و `0056` (audit log) از نظر نشت داده و نرخ‌محدودیت.
- [ ] **بازبینی هدرهای امنیتی** `apps/web/public/_headers` (CSP، HSTS، `X-Frame-Options`) بعد از تغییرات بسته.
- [ ] **`npm audit`** و بررسی وابستگی‌های تازه (`miniflare`، `vitest`) برای CVE.
- [ ] **ارتقای اکشن‌های منسوخ** (`checkout@v4`→v5، `setup-node@v4`→v5، `upload-artifact@v4`→v5، `setup-java@v4`→v5) در یک PR جدا.
- [ ] **بازبینی `wrangler.toml`** برای متغیرهای حساس (`ALLOW_LIVE_TRADING="true"`) و تفکیک محیط.
- [ ] تأیید باطل‌شدن توکن `cfut_…` توسط کاربر.

---

## ۵) لاگ تغییرات (قدیمی → جدید)

### 2026-11-26 — اصلاح CI ویتست (PR #15)
- **مسئله:** `--maxWorkers=2` بدون `--minWorkers` ⇒ `minThreads = availableParallelism()-1` روی رانر ۴-هسته‌ای بزرگ‌تر از ۲ می‌شد و `RangeError: options.minThreads and options.maxThreads must not conflict`.
- **رفع:** `vitest.config.base.mts` (هر دو کران: `minWorkers 1`, `maxWorkers 2`)، کانفیگ‌های per-workspace، حذف فلگ‌ها از CLI.
- **فایل‌ها:** `vitest.config.base.mts`، `packages/core/vitest.config.mts`، `apps/worker/vitest.config.mts`، `apps/worker/package.json`، `scripts/run-tests.mjs`.
- **وضعیت:** ✅ مرج شد (`dd25b22`).
- **امنیت:** بدون تغییر سطح دسترسی؛ فقط مرزهای اجرای تست.

### 2026-11-26 — خوانا کردن خطاهای CI (افزودنی)
- **مسئله:** لاگ Job از URL امضاشدهٔ Azure سرو می‌شود و در بعضی محیط‌ها `EOF` می‌دهد ⇒ علت شکست دیده نمی‌شد. annotationها فقط فریم‌های `at org.gradle…` را نشان می‌دادند.
- **رفع:** `summarize_failure()` در `scripts/cf-step.sh` (استخراج `FAILURE`/`What went wrong`/`error:`/`Caused by`/`Could not` و حذف فریم‌های stack).
- **فایل‌ها:** `scripts/cf-step.sh`، `.github/workflows/android-apk.yml`.
- **وضعیت:** ✅ مرج شد.
- **امنیت:** لاگ‌ها فیلتر می‌شوند، ولی هیچ Secret چاپ نمی‌شود؛ خروجی فقط خطوط خطا است.

### 2026-11-27 — رفع شکست بیلد APK اندروید (PR #16)
- **مسئله (۵ لایه، پشت سر هم):**
  1. `android-actions/setup-android@v3` دوباره `commandlinetools` را دانلود می‌کرد → حذف شد.
  2. `error: no suitable constructor found for AssetsPathHandler(Context,String)` — چنین سازنده‌ای وجود ندارد.
  3. `error: cannot inherit from final AssetsPathHandler` — کلاس `final` است.
  4. `R8: Missing class com.google.errorprone.annotations.* / javax.annotation.*` — Tink به annotationهای compile-only ارجاع می‌دهد.
  5. `R8: Missing class com.google.api.client.*` → `org.joda.time.Instant` — همه از یک ریشه: `tink.util.KeysDownloader`.
- **رفع:** `PublicAssetsPathHandler implements WebViewAssetLoader.PathHandler` (سرو `assets/public/**`، MIME صریح، `null` در نبود فایل برای fallback SPA) + `-dontwarn` و حذف `KeysDownloader` از گراف R8 (مسیر اختیاری remote-keyset که اپ استفاده نمی‌کند؛ کلیدها در Android Keystore).
- **فایل‌ها:** `DollarinoWebViewClient.java`، `proguard-rules.pro`، `.github/workflows/android-apk.yml` (`pull_request` trigger + مراحل تشخیص Gradle).
- **وضعیت:** ✅ مرج شد (`b509c6b`) — APK سبز و آپلود می‌شود.
- **امنیت:** حذف فقط مسیر **استفاده‌نشدهٔ** دانلود remote-keyset؛ مسیر امن Keystore دست‌نخورده. هیچ کلید امضا در مخزن نیست.

### 2026-11-28 — همگام‌سازی بستهٔ جدید گوگل درایو (PR #17)
- **منبع:** `Dollarino-V11.7.2-Complete-Audited.zip` (ساخته‌شده ۲۰۲۶-۱۱-۲۸ ۲۳:۱۱ UTC، ۶۵۳ فایل، ۱۵.۴ MB) از پوشهٔ «Dollarino — Complete 10-Section Audited Production (V11.7.2)».
- **تصمیم:** diff کامل قبل از اعمال؛ بسته **جدیدتر** بود (۵۸ مهاجرت در برابر ۵۴، `auth.ts` ۲۸۲۴→۳۳۶۹ خط، `routes/trading.ts` ۴۸۷۱→۶۰۲۸ خط).
- **فایل‌های درایو که اعمال شد:** ۶۵۳ فایل — مهاجرت‌های `0055`–`0058`، سرویس‌های `account-verification`/`paper-wallet`/`trade-reports`، `LiveVerificationModal`، ۱۲ سوئیت تست جدید (۱۳۴→۱۷۹ تست)، مجموعهٔ تصاویر webp.
- **فایل‌های مخزن که عمداً حفظ شد** (در بسته عقب‌تر/شکسته بودند): `.github/workflows/deploy.yml`، `.github/workflows/android-apk.yml`، `scripts/cf-step.sh`، `scripts/run-tests.mjs`، `vitest.config.base.mts`، کانفیگ‌های vitest، `apps/worker/package.json`، `DollarinoWebViewClient.java`، `proguard-rules.pro`، `wrangler.toml`.
- **باگ واقعی پیدا و رفع شد:** بسته stub شبکه را از `pine-v6-supercharts.test.ts` حذف کرده بود ⇒ دو تست به Binance/Bybit واقعی وصل می‌شدند (`expected 0 to be greater than 30`). نسخهٔ stubدار با همان assertionها برگردانده شد.
- **بررسی تصاویر:** ۲۵ ارجاع کد به `images/*` چک شد ⇒ صفر فایل مفقود.
- **تغییرات جانبی:** `version-guard`/`sync-version` حالا Edge + Firefox + Android را هم پوشش می‌دهند (۷ سطح)؛ `deploy-production.sh` گارد نسخه + بیلد افزونه/اندروید + مهاجرت تا `0058`؛ `google_drive/` به `.gitignore` اضافه شد.
- **بررسی‌های لوکال:** typecheck ۰ خطا · 17/17 core + 179/179 worker · build + version-guard `11.7.2` · `wrangler --dry-run` · D1 58/58.
- **CI:** `46201437503` (APK) ✅ · `46201437508` (verify) ✅.
- **وضعیت:** ✅ مرج شد (`799a727`) و دیپلوی پروداکشن کامل موفق (`46201854850`): مهاجرت `0055`–`0058` + Worker + Pages + smoke test.
- **امنیت:** هیچ Secret در بسته یا گزارش نبود؛ `wrangler.toml` از مخزن حفظ شد تا متغیرهای پروداکشن جابه‌جا نشوند.

### 2026-11-29 — ایجاد همین فایل گزارش ثابت
- **درخواست:** «یه فایل ثابت داشته باشی گزارش کاراتو توش هربار که حتی یه فایل رو تغییر میدی گزارش کارتو بنویسی مرتب».
- **فایل‌ها:** `WORKLOG.md` (جدید).
- **وضعیت:** ✅ روی شاخهٔ `arena/dbcebfb2-dollarino`.
- **امنیت:** فقط گزارش؛ بدون هیچ Secret یا دادهٔ کاربر.

### 2026-11-29 — همگام‌سازی بستهٔ QA-002 (رفع ۱۴ یافتهٔ امنیتی) + گزارش `npm audit`
- **منبع:** `Dollarino-V11.7.2-Complete-Audited-QA002.zip` (ساخته‌شده ۲۰۲۶-۱۱-۲۹ ۰۱:۰۸ UTC، ۱۰.۷ MB) + `QA-002-RESPONSE.md` و `DEV-WORKLOG.md` از همان پوشه.
- **محتوا:** رفع ۱۴ یافتهٔ ممیزی QA-001 (`D01`–`D14`) و مهاجرت تازهٔ **`0059_qa_fixes_security_and_integrity.sql`**.
- **فایل‌های درایو که اعمال شد:** کل snapshot (۶۵۱ فایل) به‌جز موارد زیر.
- **باگ واقعی در بسته پیدا و رفع شد (تکرار مشکل قبلی):** بسته دوباره stub شبکه را از `pine-v6-supercharts.test.ts` حذف کرده بود ⇒ دو تست به Binance/Bybit واقعی وصل می‌شدند. نسخهٔ stubدار (assertionهای دست‌نخورده) بازگردانده شد و `splitSqlStatements` به helper مشترک جدید بسته (`__tests__/helpers/split-sql.ts`) منتقل شد.
- **فایل‌های مخزن که بازگردانده شدند** (بسته نسخهٔ قدیمی/شکسته دارد): `.github/workflows/deploy.yml`، `.github/workflows/android-apk.yml`، `scripts/cf-step.sh`، `scripts/run-tests.mjs`، `vitest.config.base.mts`، `apps/worker/vitest.config.mts`، `packages/core/vitest.config.mts`، `apps/worker/package.json`، `wrangler.toml`، `proguard-rules.pro`، `DollarinoWebViewClient.java`، `apps/android/README.md`.
  - **حادثهٔ ثبت‌شده:** در جریان این کار `deploy.yml` لحظه‌ای با نسخهٔ بسته overwrite شد؛ بلافاصله با `git checkout` بازگردانده شد (بدون کامیت، بدون اثر).
  - **حادثهٔ ثبت‌شده:** پوشهٔ `/tmp/keep` بین نوبت‌ها پاک شد؛ فایل‌های حساس از `origin/main` بازیابی و با grep تأیید شدند (`cf-step`×۵، `summarize_failure`×۲، `minWorkers/minForks`×۳، `PublicAssetsPathHandler`×۳، `KeysDownloader`×۳، `OWNER_TELEGRAM_ID`×۱).
- **تست:** اجرای کامل اول یک شکست ناپایدار داد (`v11-upgrade.test.ts` → `expected 500 to be 200`). بررسی شد: تکی پاس، کل سوئیت ۳۸/۳۸ پاس، و `run-tests.mjs` دو بار متوالی ۱۸۲/۱۸۲ ⇒ ناپایداری زمان‌بندی، نه رگرسیون. هیچ تستی skip یا حذف نشد.
- **بررسی‌های لوکال:** typecheck ۰ خطا · 19/19 core + 182/182 worker · build + `version:check` **۱۴/۱۴** سطح `11.7.2` · `wrangler --dry-run` · D1 **۵۹/۵۹** تا `0059`.
- **گزارش امنیتی `npm audit`:**
  - `npm audit --omit=dev` → **`found 0 vulnerabilities`**.
  - `npm audit` (شامل dev) → **۱۳ مورد** (۲ critical، ۸ high، ۳ moderate): `vitest`/`@vitest/mocker`/`tinypool` (critical)، `vite`/`vite-node`/`esbuild`، `wrangler`→`miniflare`→`undici`/`ws`/`sharp`، `zod@3.22.3`.
  - **اثبات ایزوله بودن با lockfile:** `node_modules/zod dev=True`، `node_modules/sharp dev=True`؛ `vitest`/`wrangler`/`miniflare` هم در `devDependencies` تعریف شده‌اند ⇒ **وارد باندل Worker/Pages نمی‌شوند**.
  - **ریسک باقی‌مانده:** فقط زنجیرهٔ ابزار توسعه/CI. ارتقا نیازمند major است (`vitest 4`، `vite 8`، `wrangler 4`) و در پنجرهٔ جداگانه با اجرای کامل تست انجام می‌شود.
- **وضعیت:** ⏳ روی شاخهٔ `arena/dbcebfb2-dollarino` (PR #18).
- **امنیت:** این بسته خودش یک دور سخت‌سازی است (قفل نقش مالک با تریگر، `revoked_tokens`/`jti`، الزام رمز فعلی در تغییر رمز، ورودی معتبر سفارش، ایزوله‌سازی دمو/واقعی، `provider: 'builtin'` برای AI بدون کلید). **اقدام لازم پیش از دیپلوی: `ADMIN_BOOTSTRAP_SECRET` در Secrets.**

### 2026-11-29 — حسابرسی اشتراک‌گذاری عمومی گوگل درایو
- **درخواست:** لینک‌های دسترسی عمومی پروژه برای همکاران (تب QA و تب GitHub/Security) به اشتراک گذاشته شد.
- **دسترسی‌های تأییدشده با API:** `01 — Dollarino Project`، `01 — Latest Version` و `02 — Previous Versions Archive` همه `anyoneWithLink / reader` با `allowFileDiscovery = false` (فقط با لینک، ایندکس‌پذیر نیست — درست).
- **تأیید کنترل بحرانی:** پوشهٔ `TrustWalletBackup` **فقط `owner`** است ✅ (هیچ دسترسی عمومی ندارد).
- **یافتهٔ نیازمند اقدام — `KIYA Proxy`:** پوشهٔ `1FTz3mn26TTEHBcob4jJ9Cs0UVFXXJgMG` هنوز `anyoneWithLink / reader` است و **برای همهٔ دنیا** در دسترس. محتوایش اسکن شد: `wrangler.toml` (placeholder `YOUR_D1_DATABASE_ID_HERE`)، `worker-kiya-proxy.js` (۵۱۶KB) — **هیچ Secret هاردکدی پیدا نشد** (`cfut_`/`ghp_`/`sk-`/`AIza`/PRIVATE KEY/توکن تلگرام = صفر مورد؛ همه از `env.IOT_DB`/`env.RELAY_IP`)، تنها نشت اطلاعاتی: نام relay پیش‌فرض. **پیشنهاد: بستن دسترسی عمومی چون ارتباطی به دلارینو ندارد.**
- **حسابرسی محتوای عمومی (اسکن واقعی فایل‌ها):**
  - `Dollarino-V11.7.2-Complete-Audited-QA002.zip`: فایل حساس صفر؛ فقط `.dev.vars.example` و `.env.example` (هر دو placeholder خالی). دو match الگوی secret = **false positive** (توکن تستی جعلی `777888999:AA_SUPER_SECRET_DB_BOT_TOKEN_V105` و دادهٔ base64 فونت در `card-assets.ts`).
  - `Dollarino-Workspace-Project.zip` (بکاپ V11.5): `.dev.vars` واقعی / keystore / `.jks` / کلید خصوصی = **صفر**؛ توکن‌های `SESSION_JWT_SECRET`/`MASTER_ENCRYPTION_KEY` فقط داخل `__tests__` و جعلی.
  - `Workspace-Uploads.zip` (۶ تصویر، بررسی بصری): ۴ اسکرین‌شات از سشن Arena (شامل URL سشن `arena.ai/agent/01a11423-…`، نام `AvidKiya/Admin`، آمار تست) + ۲ تصویر گرافیکی بی‌خطر (rocket/vault). **بدون کلید یا توکن.**
- **⚠️ ریسک باقی‌مانده (مهم):** کد عمومی رمز پیش‌فرض مالک را مستند می‌کند (`admin` / `admin123` — در `AdminSecuritySetupGate.tsx`). مهاجرت `0059` فقط حساب seed **استفاده‌نشده** را حذف می‌کند (شرط: `username='admin'` **و** `must_change_credentials=1`). اگر مالک قدیمی هنوز رمز پیش‌فرض دارد و `must_change_credentials=0` است، حساب از پاکسازی جان سالم به‌در می‌برد.
  - **کاهش ریسک موجود:** ورود مستقیم توکن نمی‌دهد؛ `must_change_credentials=1` ⇒ `403 ADMIN_CREDENTIAL_CHANGE_REQUIRED` به‌جز مسیرهای setup. ولی این محافظ به پرچم DB وابسته است، نه به یک کنترل ساختاری.
  - **اقدام لازم:** از `AdminSecuritySetupGate` عبور کنید و ۲FA را فعال کنید؛ بعد از آن ورود بدون کد پویا ممکن نیست.
- **اعتبارسنجی:** ریپوی GitHub (`AvidKiya/Dollarino`) از قبل **public** است (`private=false`) ⇒ ریسک افشای کد، ریسکِ **قبلی** است و از این اشتراک‌گذاری درایو ناشی نمی‌شود.
- **وضعیت:** ✅ حسابرسی کامل — بدون تغییر فایل در مخزن.
- **امنیت:** اقدامات پیشنهادی: (۱) بستن `anyoneWithLink` روی `KIYA Proxy` و پوشهٔ `Dollarino Workspace Backup`/`Workspace Archive` اگر لازم نیست عمومی باشند؛ (۲) چرخش رمز مالک + ۲FA؛ (۳) باطل‌کردن توکن `cfut_…`.

### 2026-11-29 — همگام‌سازی بستهٔ QA-004 (Node 22 / wrangler 4 / vitest 4)
- **منبع:** `Dollarino-V11.7.2-QA004-Complete-Final.zip` (۲۰۲۶-۱۱-۲۹ ۱۷:۴۸ UTC، ۱۰.۸ MB) + `QA-004-RESPONSE.md` (۲۹ KB) + `RELEASE-MANIFEST-QA004.json`.
- **یافته‌های رفع‌شده در بسته:** `D19` (قفل ۱۶فیلدی setup + `staleConsentAccepted`)، `D16` (بازیابی اتمیک کاشی فعال پس از reload)، `D13` (ارتقای زنجیرهٔ ابزار)، `D12` (۲ نقص واقعی چیدمان + ماتریس ۳۵ ردیفه)، `D14` (مانیفست تفکیک سورس از خروجی بیلد).
- **دستاورد امنیتی اصلی:** `npm audit` **کامل** (نه فقط production) → **`found 0 vulnerabilities`**؛ قبلاً ۱۳ مورد (۲ critical). ارتقا: `wrangler 4.169.1`، `vitest 4.1.12`، `vite 8.4.0`، `miniflare 5.20261127.1-beta`، `undici 7.30.2`، `ws 8.21.0`، `sharp 0.35.5`، `esbuild 0.28.2` + `.nvmrc`/`engines` روی Node `>=22.12.0`.
- **شکاف واقعی CI که خودم پیدا و رفع کردم:** بسته ۷ تست جدید `apps/web` اضافه کرده بود (`qa003-web-logic`، `qa004-d16-d19-react`) ولی `scripts/run-tests.mjs` فقط `packages/core` و `apps/worker` را اجرا می‌کرد ⇒ **آن ۷ تست هرگز در CI اجرا نمی‌شدند**. `apps/web` اضافه شد؛ مجموع ۱۸۹ → **۲۳۴ تست**.
- **باگ تکراری بسته (سومین بار):** stub شبکه دوباره از `pine-v6-supercharts.test.ts` حذف شده بود؛ نسخهٔ hermetic با همان assertionها برگردانده و روی ساختار جدید بسته (`helpers/miniflare.ts` + `helpers/split-sql.ts`) پورت شد.
- **فایل حفظ‌شده از مخزن:** `wrangler.toml` (بسته متغیرهای `OWNER_TELEGRAM_ID`/`DEFAULT_SIGNAL_CHANNEL`/`HILINKUP_*` را ندارد).
- **تأیید مثبت:** بسته **نسخهٔ اصلاح‌شدهٔ ورک‌فلوهای ما** را دارد (`cf-step.sh`، PR trigger، schedule) و فیکس‌های اندروید (`PublicAssetsPathHandler`، `KeysDownloader`) هم در آن هست ⇒ این بار نیازی به بازگردانی ورک‌فلو نبود، فقط `node-version: 22`.
- **بررسی‌های لوکال (Node v22.22.3):** `npm ci` ✅ · `npm audit` کامل **۰** · typecheck **۰ خطا** · `run-tests.mjs` **20/20 + 7/7 + 207/207 = ۲۳۴** · بیلد + گارد **۱۴/۱۴** · `wrangler 4.169.1 --dry-run` ✅ · مهاجرت **۵۹/۵۹**.
- **ریسک ارتقا که بررسی شد:** دستورات `wrangler d1 migrations apply` / `deploy` / `pages deploy` بدون تغییر با wrangler 4 کار می‌کنند (dry-run با D1 binding تأیید کرد).
- **حادثهٔ ثبت‌شده:** در جریان همگام‌سازی، `WORKLOG.md` (که بسته ندارد) حذف شد؛ از `origin/arena/21fb7dd8` (`1b88c1e`) بازیابی شد — هیچ ردیفی گم نشد.
- **وضعیت:** ⏳ شاخهٔ `arena/21fb7dd8-dollarino` (کامیت `acc3aea`).
- **امنیت:** بستهٔ مثبت — سطح CVE صفر شد. اقدامات باز همچنان: `ADMIN_BOOTSTRAP_SECRET`، باطل‌کردن `cfut_…`، بستن `anyoneWithLink` روی `KIYA Proxy`، چرخش رمز پیش‌فرض مالک.

### 2026-11-29 — رفع ناپایداری واقعی CI (اشتراک D1 بین سوئیت‌های موازی)
- **مسئله:** run `46295657136` در CI شکست خورد: `v116-dapp-upgrade.test.ts` → `AssertionError: expected 1 to be 3` (`closedCount`)، در حالی که همان تست لوکال **۳ بار پشت‌سرهم** پاس شده بود.
- **تشخیص:** `pine-v6-supercharts.test.ts` و `v116-dapp-upgrade.test.ts` هر دو `d1Databases: ['DB']` را **بدون نام یکتا و بدون مسیر persistence** تعریف می‌کردند. با Miniflare 5 (همراه wrangler 4) این شکل خلاصه می‌تواند همان **انبار D1 پیش‌فرض** را به دو سوئیت همزمان بدهد ⇒ ردیف‌های seed یک سوئیت (`trades`/`dex_trades`/`perp_dex_orders`) به سوئیت دیگر نشت می‌کند و شمارش batch-close غلط می‌شود. لوکال فقط به‌خاطر تفاوت زمان‌بندی پاس می‌شد.
- **رفع:** نام دیتابیس یکتا برای هر سوئیت + `d1Persist: false` (`test-pine-v6-supercharts` و `test-v116-dapp-upgrade`). **هیچ assertion/تستی حذف یا skip نشد.**
- **تأیید:** سه اجرای متوالی `node scripts/run-tests.mjs` → **20/20 + 7/7 + 207/207** هر بار. CI: `46296858490` ✅ و APK `46296858501` ✅.
- **کشف جانبی مهم:** در `vitest@4` فلگ‌های `--minWorkers`/`--maxWorkers` از CLI **حذف شده‌اند** (`CACError: Unknown option`). این دقیقاً همان دلیلی است که کانفیگ‌محور بودن مرزهای worker در `vitest.config.base.mts` نجات‌بخش شد.
- **فایل‌ها:** `apps/worker/src/__tests__/pine-v6-supercharts.test.ts`، `apps/worker/src/__tests__/v116-dapp-upgrade.test.ts`.
- **وضعیت:** ✅ کامیت `b899619` — PR #19 سبز (`MERGEABLE`/`CLEAN`).
- **امنیت:** بدون تغییر سطح دسترسی؛ فقط ایزوله‌سازی محیط تست.

### 2026-11-30 — بستهٔ QA008-R3 (V11.7.4) از طریق **git bundle**
- **منبع:** `dollarino-git-bundle-v11.7.4-qa008-r3.bundle` + `HANDOFF-QA008-R3.md` + `D14-PUSH-KIT-QA008R3.md` + `Dollarino-V11.7.4-QA008R3-Complete.zip`.
- **🚨 ریسک بحرانی که شناسایی و اجتناب شد:** Push Kit دستور `git push --force-with-lease origin main` را پیشنهاد می‌داد. بررسی `git merge-base --is-ancestor` نشان داد تاریخچهٔ bundle با مخزن **_unrelated_** است و **هیچ‌کدام از کامیت‌های ما (PR #15–#19، فیکس‌های CI، D16/D19) در آن نیست**. اجرای آن دستور، کل تاریخچهٔ مخزن را نابود می‌کرد. **اجرا نشد** — به‌جای آن محتوای تگ با `git read-tree` روی شاخه اعمال شد (فایل‌ها منتقل شدند، تاریخچهٔ ما سالم ماند).
- **مقایسهٔ محتوایی (قبل از اعمال):** از ۵۱۶ فایل مخزن، تنها `WORKLOG.md` و ۳۶ دارایی تولیدی در bundle نبودند؛ ۱۴۱ فایل جدید همه مستندات QA و تصاویر تم روشن. فیکس‌های ما (`cf-step.sh` با `summarize_failure`، `proguard` با `KeysDownloader`، `helpers/miniflare.ts`) **در bundle حاضر بودند** — یعنی QA کار ما را حفظ کرده بود.
- **محتوای QA008-R3:** رفع سه ریشهٔ `PT-08` — (A) هویت شبکهٔ کانونیک با `CHAIN_UNRESOLVED` (fail-closed)، (B) قرارداد سخت نوع `feeUsd` قبل از coercion، (C) دیکد base58 و الزام ۶۴ بایت امضا / ۳۲ بایت آدرس در سولانا + مسدودسازی مسیر تزریق HTTP با `400 EVIDENCE_FIELDS_NOT_SETTABLE`. مهاجرت‌های تازه: `0060_pt_pro_trader_data_honesty`، `0061_qa007_strategy_verdict_identity`.
- **باگ تکراری بسته (چهارمین بار) — رفع ریشه‌ای:** stub شبکه دوباره حذف شده بود و دو تست به Binance/Bybit واقعی وصل می‌شدند. این بار به‌جای کپی دوباره، یک **helper مشترک** ساختم: `apps/worker/src/__tests__/helpers/exchange-stub.ts` (شامل `installExchangeFetchStub`، `realFetch`، `makeSyntheticCandles`، `buildStubKlines`) تا دفعهٔ بعد یک import کافی باشد.
- **شکاف CI که دوباره برگشته بود:** `WORKSPACES` در `run-tests.mjs` بازهم `apps/web` را نداشت ⇒ ۸ تست وب اجرا نمی‌شد. اضافه شد ⇒ ۳۰+۸+۳۴۶ = **۳۸۴ تست** (دقیقاً عدد گزارش QA).
- **ایزوله‌سازی D1 بازگردانده شد:** دو سوئیت دوباره `d1Databases: ['DB']` بدون نام یکتا بودند؛ نام یکتا + `d1Persist: false` اعمال شد.
- **فایل حفظ‌شدهٔ مخزن:** `wrangler.toml` — بسته `OWNER_TELEGRAM_ID`، `DEFAULT_SIGNAL_CHANNEL`، `HILINKUP_BASE_URL` و `HILINKUP_MODEL` را حذف کرده بود که **رفتار پروداکشن** (کانال سیگنال و مدل AI) را تغییر می‌داد.
- **بررسی‌های لوکال:** `npm ci` ✅ · `npm audit` کامل **۰** · typecheck **۰ خطا** · **۳۸۴/۳۸۴** تست · بیلد + گارد `11.7.4` · `wrangler --dry-run` با متغیرهای بازگردانده ✅ · مهاجرت **۶۱/۶۱**.
- **وضعیت:** ⏳ شاخهٔ `arena/087854c8-dollarino`.
- **امنیت:** بسته مثبت است (fail-closed روی مدرک جعلی). اما دو مورد باز: `ADMIN_BOOTSTRAP_SECRET` و باطل‌کردن `cfut_…`؛ به‌علاوه تگ‌های `v11.7.3-qa007-r2` / `v11.7.4-qa008-r3` عمومی نشده‌اند.

---

### 2026-12-01 — بستهٔ QA010-R5 (V11.7.6) — هویت دارایی/کیف پول در SQL + صداقت بنر
- **منبع:** `dollarino-git-bundle-v11.7.6-qa010-r5.bundle` (تگ `v11.7.6-qa010-r5` = `d5bbbe3`، ۱۶ کامیت، ۱۰.۲ MB) + `HANDOFF-QA010-R5.md` + `D14-PUSH-KIT-QA010R5.md`. `QA009-R4` در Drive با پیشوند `[SUPERSEDED-QA009-R4]` بازنشانی شده بود ⇒ مستقیم به R5 رفتیم.
- **بدون force-push — برای پنجمین بار:** `merge-base --is-ancestor e860ae4 <bundle>` بازهم **false**. کیت D14 این بار مسیر C را فقط با تگ امنیتی و واکشی قبلی مجاز کرده، ولی همان `git push --force-with-lease origin main` است ⇒ **اجرا نشد**. درخت با `git read-tree` اعمال شد.
- **محتوای R5 (پنج دفتر + دو نقص ابزار):**
  - `QA009-ASSET` — سه کوئری `token_address` را case-fold می‌کردند که روی الفبای base58 دو دارایی متمایز را ادغام می‌کرد. حالا `assetSqlMatch`/`compositeAssetKey` با چهار حالت صریح، مقایسهٔ زنجیرهٔ alias-aware، و `1 = 0` وقتی زنجیره حل نشود.
  - `PT-08 + VD-13` — بنر عمومی «بک‌تست واقعی» را وعده می‌داد درحالی‌که مسیر تست‌شده `historical=false`/`verifiedTradeCount=0`/`USER_CUSTOM_UNVERIFIED` برمی‌گرداند. حالا همهٔ بنرها + payload کش‌شده + fallback وب provenance واقعی را در هر دو زبان از یک ماژول واحد می‌گیرند، و تست آن را به DDL پین کرده.
  - `QA009-TONSQL` — «friendly ≢ raw» در SQL. هویت کانونیک حالا **ذخیره** می‌شود (مهاجرت `0062`) و predicate اول کلیدها، بعد املای legacy را می‌زند.
  - `QA010-C01` — سازندهٔ ناامن مانیفست داخل تگ منجمد بود؛ حالا سازندهٔ عمومی spec-driven + دو سازندهٔ تاریخیِ پین‌شده **داخل freeze** هستند و اثبات replay نقص v11.7.5 را بازتولید و v11.7.6 را ایمن ثابت می‌کند.
  - `QA010-D14KIT` — هر سه مسیر کیت قبلی در replay شکست می‌خوردند (refspec تگ‌ها، `remote add` تکراری، `git tag` روی کامیت غایب). هر سه رفع شد و `scripts/proof-d14-kit.py` همه را مکانیکی بازپخش می‌کند.
  - **یافتهٔ جاروی خودشان:** `auth.ts` بعد از پاک‌کردن آدرس‌ها کلیدهای کانونیک را جا می‌گذاشت (ریسک false-positive در predicate ضدتقلب) و ردیف‌های wallet-auth را بدون کلید می‌نوشت؛ `public-proof.ts` مالکیت کیف پول را با یک رشتهٔ دقیق برای هر ستون می‌سنجید. هر دو رفع و با D1 واقعی تست شدند.
- **مهاجرت‌های تازه:** `0062_qa010_wallet_identity_keys` (بدون backfill) و `0063_qa010_banner_provenance_honesty`.
- **باگ تکراری بسته (پنجمین بار):** helper `exchange-stub.ts` که دور قبل ساختم **در bundle نبود** ⇒ stub دوباره غایب و ۲ تست به Binance/Bybit واقعی وصل می‌شدند. helper برگردانده و تست pine به آن وصل شد (کپی محلی حذف، ۲۳ خط).
- **شکاف CI (سومین بار):** `WORKSPACES` بازهم `apps/web` را نداشت ⇒ ۱۶ تست وب اجرا نمی‌شد. اضافه شد.
- **`wrangler.toml` (سومین بار):** bundle چهار متغیر پروداکشن (`OWNER_TELEGRAM_ID`، `DEFAULT_SIGNAL_CHANNEL`، `HILINKUP_BASE_URL`، `HILINKUP_MODEL`) را حذف کرده بود ⇒ کانال سیگنال و مدل AI پروداکشن بی‌صدا عوض می‌شد. از مخزن بازگردانده شد.
- **آسیب‌پذیری تازه که خودم بستم:** `npm audit` کامل ۳ مورد **high** داد — `ws 8.20.0–8.22.2`، «Memory exhaustion DoS via unbounded automatic pong responses» (GHSA-37g9-w4hg-h9qr)، واردشده از `miniflare → wrangler` (dev-only، صفر مورد در production). وصلهٔ `ws@8.23.1` موجود بود ولی `miniflare` دقیقاً `8.21.0` را پین کرده و `npm audit fix` می‌خواست `wrangler` را به `3.107.3` **داون‌گرید** کند (breaking). نسخهٔ جدیدتر `miniflare` هم همان `8.21.0` را پین می‌کند. **راه‌حل:** lockfile به‌صورت هدفمند روی `ws@8.23.1` وصله شد (version/resolved/integrity + پین داخل `miniflare`)؛ `npm ci` + `npm audit` **۰** و `wrangler --dry-run` سالم. ارتقای `overrides` در npm به دلیل باگ `edgesOut`/`EOVERRIDE` شکست خورد ⇒ روش مستقیم lockfile انتخاب شد.
- **حادثهٔ ثبت‌شده:** محیط کاری بین نوبت‌ها به `e860ae4` ریست شده بود (شاخهٔ محلی عقب‌تر از `origin/arena/087854c8-dollarino` = `bab6bca`). کار قبلی روی GitHub سالم بود؛ `git reset --hard bab6bca` و ادامه. حتی یک خط از تاریخچه گم نشد.
- **بررسی‌های لوکال:** `npm ci` ✅ · `npm audit` کامل **۰** ✅ · typecheck **۰ خطا** ✅ · **۳۰+۱۶+۴۷۲ = ۵۱۸/۵۱۸** تست ✅ (۵۹ فایل) · بیلد ✅ · گارد نسخه **`11.7.6`** ✅ · `wrangler 4.169.1 --dry-run` با متغیرهای بازگردانده ✅ · مهاجرت **۶۳/۶۳** ✅.
- **وضعیت:** ⏳ شاخهٔ `arena/087854c8-dollarino`.
- **امنیت:** هر شش یافتهٔ QA مثبت و در ریشه رفع شده‌اند؛ مهم‌ترین اثر: بنر عمومی دیگر وعدهٔ دروغین «بک‌تست واقعی» نمی‌دهد و predicate ضدتقلب دیگر آدرس‌های case-متغیر را ادغام نمی‌کند. سطح CVE دوباره صفر شد. موارد باز: `ADMIN_BOOTSTRAP_SECRET`، باطل‌کردن `cfut_…`، بستن `anyoneWithLink` روی `KIYA Proxy`، چرخش رمز پیش‌فرض مالک.

---

## ۶) الگوی ثبت ردیف جدید (برای خودم)

```
### YYYY-MM-DD — <عنوان کوتاه کار>
- **مسئله / درخواست:**
- **رفع / اقدام:**
- **فایل‌ها:** (مسیر دقیق، هر فایل یک‌بار)
- **بررسی‌ها:** (دستور + نتیجه)
- **وضعیت:** ✅ / ⏳ / ⚠️ + هش/PR/ران
- **امنیت:** تأثیر امنیتی (مثبت/خنثی/نیازمند پیگیری)
```
