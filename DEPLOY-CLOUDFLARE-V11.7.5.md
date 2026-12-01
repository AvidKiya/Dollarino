# راهنمای استقرار و انتشار نسخه **Dollarino V11.7.5** روی کلادفلر (دور QA-009 R4)

> **بنیان‌گذار و معمار نرم‌افزار:** آوید کیا (`Avid Kiya`)
> **نسخه:** `V11.7.5` · **تگ انتشار:** `v11.7.5-qa009-r4` · **کامیت/درخت/تعداد فایل:** در `RELEASE-MANIFEST-V1175-QA009R4.json` ثبت شده‌اند (تنها مرجع معتبر؛ در متن سند hash ناپایدار نمی‌نویسیم)
> **وضعیت این سند:** رویهٔ اجرایی برای **مالک**. در دور R3 هیچ استقرار واقعی انجام نشد (فقط LOCAL/PAPER).

---

## ۰. پیش از هر چیز — سه قاعدهٔ سخت

1. **Node 22 الزامی است.** `package.json` نسخهٔ `>=22.12.0` می‌خواهد. یک toolchain کهنه یا shim جعلی `tsc` **با exit code صفر** پیام «not the tsc command» چاپ می‌کند؛ یعنی گیت به‌غلط سبز می‌شود. پیش از اجرا: `node -v` و `npm ls typescript`.
2. **artifactهای فریزشدهٔ دورهای قبل هرگز بازنویسی نمی‌شوند.** ZIPها و باندل‌های V11.7.3 در manifest با sha256 ثبت شده‌اند. همهٔ اسکریپت‌های بسته‌سازی حالا نام‌های **version-suffixed** می‌سازند (`-v11.7.5.zip`)، پس دورِ جدید فایلِ دورِ قبل را لمس نمی‌کند. اگر روزی نام‌ها یکسان شد، **توقف کنید**.
3. **`ALLOW_LIVE_TRADING`** در `wrangler.toml` روی `true` است. این تنها متغیری است که پول واقعی را در معرض ریسک می‌گذارد. تغییر آن نیاز به **مجوز صریح و جداگانهٔ مالک** دارد و بخشی از این رویه نیست.

---

## ۱. ترتیب درست انتشار (به همین ترتیب اجرا شود)

```bash
# ۰) ابزار و وابستگی‌ها
node -v                                   # باید 22.x باشد
npm ci                                    # نصب دقیق بر اساس lockfile

# ۱) گیت‌ها — بدون استقرار (حالت پیش‌فرض اسکریپت)
bash scripts/deploy-production.sh         # version-guard + typecheck + npm test + build ها + contrast + D1 محلیِ تازه

# ۲) هویت انتشار (D14): کامیت تمیز + تگ
git status --porcelain                    # باید خالی باشد
git log --oneline -1
git tag -l 'v11.7.5*'

# ۳) بسته‌سازی دقیقاً از تگ (نه از working tree) + اثبات تطابق
python3 scripts/package-release.py --from-tag v11.7.5-qa009-r4 --round QA008-R3
python3 scripts/package-release.py --verify-tag v11.7.5-qa009-r4     # باید IDENTICAL باشد

# ۴) push به گیت‌هاب (توسط مالک — کیت کامل در D14-PUSH-KIT-QA009R4.md)

# ۵) پشتیبان‌گیری از D1 تولید پیش از هر نوشتن
mkdir -p backups
npx wrangler d1 export dollarino-db --remote --output=backups/pre-11.7.5-$(date -u +%Y%m%dT%H%M%SZ).sql

# ۶) استقرار واقعی (فقط با پرچم صریح)
bash scripts/deploy-production.sh --yes-deploy
```

`scripts/deploy-production.sh` در این نسخه **بازنویسی** شده است:

| پیش از R3 | پس از R3 |
|---|---|
| بنر hardcode «V11.7.2» | نسخه از `apps/worker/src/version.ts` خوانده می‌شود |
| «migrations (0001..0058)» hardcode | تعداد و آخرین فایل از `migrations/` شمارش می‌شود (**۶۱** فایل) |
| به‌محض اجرا **استقرار می‌کرد** | پیش‌فرض **فقط گیت‌ها** است؛ استقرار تنها با `--yes-deploy` |
| بدون بررسی Node | اگر Node < 22 باشد → exit 1 |
| بدون تمرین D1 | همهٔ ۶۱ مایگریشن روی **state محلیِ تازه** (`.wrangler/state-deploy-check`) اعمال و تعداد از `d1_migrations` بازخوانی می‌شود |
| بدون بررسی هویت | پیش از انتشار: `--verify-tag` و رد کردن working tree کثیف |
| بدون یادآوری پشتیبان | دستور `wrangler d1 export --remote` پیش از مایگریشن چاپ می‌شود |

---

## ۲. آنچه در V11.7.5 عوض شده و چرا به استقرار مربوط است

- **هیچ تغییر schema وجود ندارد** — تعداد مایگریشن‌ها همان **۶۱** است (`0001_init.sql` → `0061_qa007_strategy_verdict_identity.sql`). `wrangler d1 migrations apply --remote` در این نسخه مایگریشن جدیدی اجرا نمی‌کند و باید «No migrations to apply» بگوید.
- تغییرات فقط در لایهٔ Worker است و **secret/binding/Durable Object جدیدی نمی‌خواهد**: ماژول جدید `apps/worker/src/dex/chain-address-identity.ts` (هویت آدرس، chain-aware)، `tx-evidence.ts` (حذف مقایسهٔ case-flattened و کد جدید `WALLET_MALFORMED`)، `smart-copy.ts` (allowlist سخت‌گیرانهٔ کیف‌پول سفارشی + تطبیق chain-aware برای seedها + تعمیر دو seed نامعتبر)، `routes/copy-trade.ts` (کد خطای `UNKNOWN_FIELDS_NOT_ACCEPTED`)، و چهار مسیر مقایسهٔ آدرس در `routes/subscriptions.ts`، `services/treasury.ts`، `services/server-fee.ts` و `routes/trustwallet.ts`.
- `TX_EVIDENCE_POLICY_VERSION` از `1.1.0-qa008-pt08` به **`1.2.0-qa009-d`** تغییر کرد. هر گزارشی که پس از استقرار این مقدار را نشان ندهد، یعنی Worker قدیمی سرویس می‌دهد.
- **رفتار API عوض شده است (عمدی):** بدنهٔ `POST /api/copy-trade/smart-wallets/custom` با هر فیلد ناشناخته — حتی `nested` بی‌خطر — حالا **۴۰۰ `UNKNOWN_FIELDS_NOT_ACCEPTED`** می‌دهد، نه ۲۰۰. کلاینت وب فقط همان سه فیلد مجاز را می‌فرستد، ولی اگر integration بیرونی دارید که فیلد اضافه می‌فرستد، پیش از استقرار آن را اصلاح کنید.
- assets اندروید و ZIPهای افزونه با نسخهٔ **11.7.5** بازسازی شدند (`android-bundle-meta.json` = `v11.7.5`).
- دو آدرس نامعتبر در دادهٔ دمو (`CURATED_SMART_SEEDS`) تعمیر شد. اگر ردیفهایی از قبل با آن آدرس‌ها در D1 تولید وجود دارند، اجرای بعدی `discoverTop10SmartTraders` آنها را با آدرس اصلاح‌شده upsert می‌کند؛ ردیف قدیمی با `stats_provenance='DEMO_SEED'` می‌ماند و نیاز به تغییر دستی ندارد. این دادهٔ دمو است، نه دادهٔ کاربر.

---

## ۳. secrets (فقط یک‌بار برای هر instance)

```bash
openssl rand -hex 32    | npx wrangler secret put SESSION_JWT_SECRET
openssl rand -base64 32 | npx wrangler secret put MASTER_ENCRYPTION_KEY
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put HILINKUP_API_KEY
npx wrangler secret put PUBLIC_WEB_URL      # مثال: https://dollarino.yourdomain.com
```

`.dev.vars` **هرگز** آپلود، zip یا commit نمی‌شود (در `.gitignore` است) و محتوای آن در هیچ artifact انتشاری وجود ندارد.

---

## ۴. راستی‌آزمایی پس از استقرار (اجباری — بدون این مرحله، انتشار تأییدشده نیست)

```bash
# ۱) نسخهٔ سرویس‌دهنده باید دقیقاً 11.7.5 باشد
curl -s https://<your-domain>/api/health | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d["version"],d["release"],d["assetVersion"],d["buildSurface"])'
# انتظار: 11.7.5 V11.7.5 1175 worker

# ۲) smoke کامل (نام فایل تاریخی است؛ نسخه را از سورس می‌خواند)
python3 scripts/smoke-v1173-pt.py https://<your-domain>            # انتظار: 26/26

# ۳) پروب مستقل QA-007 (مهاجرت‌داده)
python3 scripts/reverify-qa007.py https://<your-domain>            # انتظار: 23/23

# ۴) پروب مستقل QA-008 — سه ریشهٔ PT-08 + مرز reachability
python3 scripts/reverify-qa008.py https://<your-domain>            # انتظار: 26/26

# ۵) پروب مستقل QA-009 — هویت chain-aware کیف‌پول + قرارداد §6
python3 scripts/reverify-qa009.py https://<your-domain>            # انتظار: 38/38
```

> ⚠️ پروب‌ها روی دامنهٔ **تولید** یک کاربر آزمایشی ثبت‌نام می‌کنند و در حالت PAPER معاملهٔ آزمایشی می‌سازند. اگر نمی‌خواهید دادهٔ آزمایشی در D1 تولید بماند، آن‌ها را روی یک preview deployment اجرا کنید یا پس از اجرا رکوردهای تستی را پاک کنید. هر چهار پروب **read-only نسبت به پول واقعی** هستند و هیچ سفارش LIVE نمی‌فرستند.

نشانهٔ سلامت PT-08 روی تولید (بدون نیاز به پروب): در صفحهٔ کپی‌ترید، هیچ کیف‌پولی نباید «عملکرد تاریخی تاییدشده (آن‌چین)» نشان دهد، و افزودن کیف‌پول دلخواه با فیلد اضافه‌ای مثل `sourceReceipt` باید **۴۰۰ `EVIDENCE_FIELDS_NOT_SETTABLE`** بدهد و نام فیلد را بگوید، و با هر فیلد ناشناختهٔ دیگر (مثلاً `nested`) باید **۴۰۰ `UNKNOWN_FIELDS_NOT_ACCEPTED`** بدهد.

---

## ۵. rollback

```bash
# بازگشت به آخرین نسخهٔ منتشرشدهٔ پایدار (V11.7.4)
npx wrangler deployments list             # شناسهٔ deployment فعلی و قبلی
npx wrangler rollback                     # بازگشت به نسخهٔ قبلی Worker
```

- چون V11.7.5 **هیچ مایگریشن جدیدی ندارد**، rollback نیازی به بازگرداندن schema ندارد.
- اگر روزی نسخه‌ای مایگریشن داشت، پیش از rollback فایل پشتیبان `backups/pre-*.sql` را با `wrangler d1 execute --remote --file=...` برگردانید — و بدانید این کار دادهٔ پس از پشتیبان را از بین می‌برد.

---

## ۶. دامنهٔ این دور (صریح)

انجام شد: گیت‌ها (typecheck، ۴۴۵ تست در ۶۰ فایل، ۶۱/۶۱ مایگریشن روی state تازه، کنتراست ۶۰۵/۰)، پروب‌های HTTP روی Worker محلی در حالت PAPER (۳۸+۲۶+۲۳+۲۶ = ۱۱۳ بررسی)، بسته‌سازی از تگ و اثبات تطابق، بازسازی افزونه‌ها و bundle اندروید، و به‌روزرسانی همین رویه.
**انجام نشد:** `git push` (کار مالک — کیت در `D14-PUSH-KIT-QA009R4.md`)، `wrangler deploy`، هر دستور `--remote` روی D1، ساخت APK با Gradle، نصب افزونه روی مرورگر واقعی، و هر تراکنش یا فراخوانی واقعی روی زنجیره (هیچ RPC/explorer صدا زده نشد). هیچ pipeline راستی‌آزمایی واقعی وجود ندارد، پس هیچ «سابقهٔ تأییدشدهٔ واقعی» روی تولید ساخته نمی‌شود و همهٔ مسیرها `unverified` می‌مانند — این وضعیت **مقصود** است نه نقص.

> **اصلاحیهٔ صداقت (این دور):** در نسخهٔ R3 همین سند (`DEPLOY-CLOUDFLARE-V11.7.4.md`) به‌جای گیومهٔ بسته‌کنندهٔ فارسی، یک نویسهٔ CJK (کد `U+300D`) تایپ شده بود. آن فایل hash‌دار و فریزشده است و ویرایش نشد (تا تطابق بایت با ZIP تحویلی V11.7.4 نشکند)؛ در این نسخه اصلاح شد و مورد علنی در گزارش دور و در کامنت درایو ثبت می‌شود.
