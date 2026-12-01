# راهنمای استقرار واقعی (Production) پلتفرم Dollarino روی Cloudflare

> **به‌روزرسانی QA-008 R3 (2026-11-30):** این سند پیش‌تر با عنوان «V10.1» و با چند مقدار کهنه نوشته شده بود
> (مایگریشن‌های `0001..0033`، کارمزد ۱٪، و اجرای بی‌قیدِ اسکریپت استقرار). همهٔ این موارد با واقعیتِ
> مخزن در لحظهٔ انتشار **V11.7.4** جایگزین شدند و هر مقدار «پین‌شده» که می‌توانست کهنه شود حالا از خودِ
> مخزن خوانده می‌شود. راهنمای اختصاصی همین نسخه: **`DEPLOY-CLOUDFLARE-V11.7.4.md`**.
> راهنمای تحویل به QA/درایو: `DRIVE-HANDOFF-PROCEDURE.md`.

این پلتفرم برای اجرای **واقعی (Non-Demo / Production)** روی **Cloudflare Workers + Static Assets + D1 Database + Durable Objects** آماده است.

---

## ۰. پیش‌نیاز ابزار (پیش از هر دستور دیگر)

- **Node.js نسخهٔ ۲۲ یا بالاتر** — `package.json` مقدار `>=22.12.0` را الزامی می‌کند.
  ```bash
  node -v            # باید v22.x یا بالاتر باشد
  npm ls typescript  # باید typescript واقعی (۵.x) را نشان دهد
  ```
  > **هشدار تجربی:** یک toolchain کهنه یا shim جعلیِ `tsc` می‌تواند با **exit code صفر** پیام
  > «not the tsc command» چاپ کند؛ در این حالت گیتِ typecheck به‌غلط سبز می‌شود. همیشه خودِ نسخه را
  > ببینید، نه فقط کد خروج را.
- `npm ci` (نه `npm install`) تا دقیقاً همان lockfile نصب شود.
- `npx wrangler login`

---

## ۱. پیش‌نیازهای کلیدی Production

- حساب **Cloudflare** (Workers Paid برای Durable Objects 24/7 یا پلن استاندارد)
- توکن ربات تلگرام از `@BotFather` (`TELEGRAM_BOT_TOKEN`)
- کلید هوش مصنوعی (`HILINKUP_API_KEY` یا کلید OpenAI/DeepSeek/Anthropic/Gemini در پنل ادمین)
- آدرس کیف‌پول رسمی خودتان برای دریافت **کارمزد سرور از سود معاملات لایو** (TRC20 یا BEP20).
  نرخ فعلی از خودِ API خوانده می‌شود و در سند hardcode نیست:
  ```bash
  curl -s https://<your-domain>/api/health | python3 -c 'import json,sys;d=json.load(sys.stdin);print("fee%",d["profitShareFeePct"],"freeTrades",d["freeProfitableLiveTrades"])'
  ```
  در نسخهٔ ۱۱.۷.۴ این مقدار **۳٪ از سود خالص معاملات موفق لایو** پس از **۳ معاملهٔ سودده اول (رایگان)** است
  و اشتراک ماهانه‌ای وجود ندارد (`paidSubscriptions: false`).

---

## ۲. نصب، بیلد و اجرای مایگریشن‌ها

```bash
npm ci
npx wrangler login

# پشتیبان‌گیری از D1 تولید پیش از هر نوشتن (اجباری)
mkdir -p backups
npx wrangler d1 export dollarino-db --remote --output=backups/pre-deploy-$(date -u +%Y%m%dT%H%M%SZ).sql

# اعمال همهٔ مایگریشن‌های موجود در migrations/ (در نسخهٔ ۱۱.۷.۴ = ۶۱ فایل: 0001_init.sql تا
# 0061_qa007_strategy_verdict_identity.sql). تعداد را از مخزن بشمارید، نه از یک سند:
ls -1 migrations | wc -l
npx wrangler d1 migrations apply dollarino-db --remote
```

### اسکریپت آمادهٔ استقرار (بازنویسی‌شده در R3)

```bash
chmod +x scripts/deploy-production.sh
./scripts/deploy-production.sh                # حالت پیش‌فرض: فقط گیت‌ها، بدون استقرار
./scripts/deploy-production.sh --yes-deploy   # گیت‌ها + مایگریشن remote + wrangler deploy
```

**تغییر مهم رفتاری:** این اسکریپت دیگر به‌محض اجرا استقرار نمی‌کند. حالت پیش‌فرض فقط گیت‌ها را اجرا
می‌کند (version-guard، typecheck، تست کامل، بیلد افزونه/وب/اندروید، audit کنتراست، و تمرین کامل
مایگریشن‌ها روی یک **D1 محلیِ تازه**) و در پایان می‌گوید «nothing was published». انتشار واقعی فقط با
پرچم صریح `--yes-deploy` انجام می‌شود و پیش از آن:

- اگر Node < 22 باشد → خروج با خطا؛
- اگر working tree کثیف باشد → خروج با خطا (انتشارِ نسخهٔ کثیف ممنوع)؛
- اگر HEAD تگ داشته باشد → `package-release.py --verify-tag` باید **IDENTICAL** بدهد، وگرنه استقرار لغو می‌شود.

---

## ۳. تنظیم کلیدهای امنیتی روی Cloudflare (الزامی، فقط یک‌بار)

```bash
openssl rand -hex 32    | npx wrangler secret put SESSION_JWT_SECRET
openssl rand -base64 32 | npx wrangler secret put MASTER_ENCRYPTION_KEY
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put HILINKUP_API_KEY
npx wrangler secret put PUBLIC_WEB_URL   # مثال: https://dollarino.yourdomain.com
```

> برای اجرای محلی (`npx wrangler dev --local`) فایل `.dev.vars.example` را به `.dev.vars` کپی کنید.
> `.dev.vars` در `.gitignore` است و **هرگز** commit، zip یا آپلود نمی‌شود.
> برای اجرای محلیِ **فقط PAPER** مقدار `ALLOW_LIVE_TRADING` را در `.dev.vars` روی `false` بگذارید.

---

## ۴. راستی‌آزمایی پس از استقرار (اجباری)

```bash
curl -s https://<your-domain>/api/health            # version/release/assetVersion باید یکسان و برابر نسخهٔ منتشرشده باشد
python3 scripts/smoke-v1173-pt.py https://<your-domain>    # ۲۶ بررسی (نام فایل تاریخی است؛ نسخه را از سورس می‌خواند)
python3 scripts/reverify-qa007.py https://<your-domain>    # پروب مستقل PT-05/PT-07/C01/PT-08
python3 scripts/reverify-qa008.py https://<your-domain>    # پروب مستقل سه ریشهٔ PT-08 + مرز reachability
```

اگر `/api/health` نسخهٔ قدیمی نشان داد، یعنی Worker قدیمی سرویس می‌دهد (کش/assetVersion) و انتشار کامل نشده است.

**rollback:** `npx wrangler deployments list` و سپس `npx wrangler rollback`. اگر نسخهٔ منتشرشده مایگریشن
جدیدی داشته باشد، بازگرداندن schema فقط از فایل پشتیبان `backups/*.sql` ممکن است و دادهٔ پس از پشتیبان را
از بین می‌برد.

---

## ۵. راه‌اندازی اولیه Owner و چک‌لیست واقعی‌سازی

1. **راه‌اندازی اولیه Owner (با امنیت کامل):** روی دیتابیس خام، کافیست با اکانت تلگرام مدیر (`OWNER_TELEGRAM_ID`) در ربات `@Dollarino_bot` دکمه `/start` را بزنید تا فوری نقش `owner` بگیرید؛ یا یک‌بار درخواست `POST /api/auth/bootstrap-owner` را با `bootstrapSecret = SESSION_JWT_SECRET` ارسال کنید. ثبت‌نام مستقیم ایمیل برای کاربران عادی همچنان فقط از طریق تلگرام امن بسته باقی می‌ماند.
2. **ورود به تب مدیریت (`AdminPage`) → بخش سلامت سیستم (`Production Readiness`)**: همهٔ چراغ‌ها باید سبز شوند —
   کلید امنیتی `JWT Secret` و `AES Vault Key`؛ توکن ربات تلگرام + ثبت خودکار Webhook
   (`POST /api/webhook/telegram/setup`)؛ موتور هوش مصنوعی (یا افزودن کلید مدل در تب «موتور AI»)؛
   **تنظیم آدرس واقعی کیف‌پول دریافت کارمزد (TRC20 / BEP20)** تا هیچ آدرس نمایشی/پیش‌فرضی باقی نماند؛
   و وضعیت `ALLOW_LIVE_TRADING` در `wrangler.toml`.
3. **`ALLOW_LIVE_TRADING` یک سوئیچ ریسک است، نه یک تنظیم استقرار.** تا وقتی روشن نشده، همه‌چیز PAPER است.
   روشن‌کردن آن یعنی اجرای واقعی با پول واقعی و **نیاز به تصمیم صریح و جداگانهٔ مالک** دارد؛ در دورهای
   توسعه و QA همیشه `false` بوده است.
4. **اتصال واقعی کاربران (بدون حالت نمایشی):**
   - **شبکه‌ساز دمو ($۱۰,۰۰۰)**: برای آموزش و تست استراتژی همیشه آزاد و رایگان است.
   - **ترید واقعی (LIVE)**: کاربران می‌توانند از **Hyperliquid Trade-Only Agent Wallet** (اجرای خودکار ۲۴/۷ غیرامانی با امضای EIP-712)، **تایید دستی ۱-کلیکی در Trust Wallet DApp**، یا **صرافی‌های Toobit / Bitunix / KCEX** استفاده کنند.
   - **کارمزد سرور**: تنها از سود معاملات واقعی محاسبه می‌شود (نرخ جاری از `/api/health`؛ ببینید §۱) و در صورت گذشتن از سقف و مهلت تسویه، ربات لایو به‌صورت خودکار متوقف می‌شود.

---

## ۶. محدودهٔ صداقتِ داده در تولید (مهم برای پاسخ به QA)

در نسخهٔ ۱۱.۷.۴ هیچ **pipeline راستی‌آزمایی واقعیِ تراکنش** وجود ندارد. یعنی:

- هیچ «سابقهٔ عملکرد تاریخیِ تأییدشدهٔ روی‌زنجیره‌ای» در تولید ساخته نمی‌شود؛
- هر کیف‌پولِ فهرست‌شده (کشف خودکار، انتخاب سایت، یا افزودهٔ کاربر) نمونه‌های **ساختگی/بازاری** دارد و
  با برچسب `DEMO_SEED` / `USER_CUSTOM_UNVERIFIED` و `isHistoricalPerformance=false` نمایش داده می‌شود؛
- افزودن کیف‌پول دلخواه فقط `walletAddress` / `chainId` / `displayName` می‌پذیرد و هر فیلدِ مرتبط با رسید،
  تراکنش، سابقه یا آمار عملکرد با **۴۰۰ `EVIDENCE_FIELDS_NOT_SETTABLE`** و نام بردن فیلد رد می‌شود.

این وضعیت **مقصود** است: تا وقتی pipeline واقعی ساخته و با دادهٔ واقعی آزموده نشده، هیچ مسیری نمی‌تواند
ادعای «واقعی/تأییدشده» تولید کند. جزئیات فنی: `QA008-RESPONSE-V11.7.4-R3.md` §۴.
