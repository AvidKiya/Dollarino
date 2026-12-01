# رویه تحویل گوگل‌درایو — Dollarino (Drive Handoff Procedure)

**نسخه:** 1.1 · **تاریخ به‌روزرسانی:** 2026-11-30 (دور QA-008 R3 / V11.7.4) · **دامنه:** تمام دورهای تحویل (QA-00x / Vx.y.z)
**نیمه اجرایی:** `scripts/prepare-drive-handoff.py` → خروجی `drive-handoff-plan.json`
**الزام:** هر تحویل روی درایو باید دقیقاً طبق این رویه انجام شود؛ هر انحراف باید در `DEV-WORKLOG.md` ثبت شود.
**اسناد هم‌خانواده:** استقرار کلادفلر → `DEPLOY-CLOUDFLARE-V11.7.4.md` و `DEPLOY-CLOUDFLARE.md` · انتشار GitHub → `D14-PUSH-KIT-QA008R3.md` · پذیرش دستگاه → `D12-ACCEPTANCE-PLAN-QA008R3.md`.

### تغییرات نسخه 1.1 (از دل دور R3)

1. **قاعدهٔ ۸ اضافه شد:** artifactهای فریزشدهٔ دورهای قبل هرگز بازنویسی/repack نمی‌شوند؛ همهٔ
   بسته‌سازها نام را از نسخهٔ سورس مشتق می‌کنند.
2. **`package-release.py --round`** اجباری شد؛ نام‌های ZIP دیگر hardcode نیستند.
3. **ریشهٔ `package.json` یک سطحِ نسخه است** (چون `build-android.mjs` از آن می‌خواند) و هم در
   `sync-version.mjs` نوشته و هم در `version-guard.mjs` بررسی می‌شود.
4. **`deploy-production.sh` gates-only شد:** اجرای بی‌پرچم هیچ چیز منتشر نمی‌کند.
5. دام‌های تازه در §۱۱: پاس کاذب روی مجموعهٔ خالی، پین نسخه در اسکریپت‌ها، shim جعلی `tsc` با exit 0،
   رگرسیون HEAD بین نوبت‌ها.

---

## ۱) قواعد سخت (تخطی = توقف تحویل)

1. **فقط پوشه‌های زیر.** هیچ فایل/پوشه دیگری در درایو ساخته، جابه‌جا، ویرایش یا حذف نمی‌شود.
2. **حذف دائمی ممنوع.** فقط `trash_file`؛ هرگز `delete_file` و هرگز `empty_trash`. تاریخچه QA باید بماند.
3. **تغییر اشتراک‌گذاری ممنوع.** مجوزها ارثی (`anyoneWithLink`) می‌مانند؛ نه `make_public`، نه `make_private`، نه `create_permission`.
4. **`.dev.vars` هرگز.** نه داخل ZIP، نه آپلود، نه به‌صورت متن در هیچ سندی. تنها `.dev.vars.example` منتشر می‌شود.
5. **بدون استقرار/معامله واقعی.** این رویه مجوز deploy تولید، LIVE trading یا پول واقعی نیست.
6. **شناسه ساختگی ممنوع.** هر `file_id` باید از `list_files`/`get_file`/نتیجه آپلود همان نشست بیاید.
7. **سند = تگ.** بسته‌ها از درخت تگ ساخته می‌شوند، نه از working tree؛ کامیت‌های پس از انتشار (مستندات) داخل ZIP نمی‌روند.
8. **artifact فریزشدهٔ دور قبل هرگز بازنویسی نمی‌شود.** ZIP/باندل/manifest دورهای گذشته در manifest با
   `sha256` ثبت شده‌اند؛ دور جدید فقط فایل‌های **جدید با نام version-suffixed** می‌سازد. پیش از هر اجرای
   بسته‌ساز، `sha256sum -c` روی artifactهای دور قبل بگیرید و پس از اجرا دوباره — هر تغییر = توقف.
9. **هیچ پینِ نسخه‌ای در اسکریپت.** هر اسکریپتِ پروب/بسته‌سازی/استقرار باید نسخه، تعداد مایگریشن و
   policy version را **از سورس** بخواند. یک رشتهٔ hardcode مثل `RELEASE_VERSION="11.7.3"` در دور بعد
   به یک FAIL کاذب (یا بدتر: PASS کاذب) تبدیل می‌شود.

---

## ۲) نقشه پوشه‌ها

| نقش | شناسه پوشه | محتوا |
|---|---|---|
| والد (فقط خواندنی) | `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6` | «01 — Latest Version (همیشگی و در حال آپدیت)» |
| سورس / اندروید | `1jjNtxA5vT4-IWULhjKT84dM9FAAdia2f` | ZIP کامل پروژه + ZIP پروژه Android Studio |
| اکستنشن‌ها | `1fbhbgJ2eU-0ug7Y3cTYO0Nvx10HN2M1_` | ZIP های chrome / edge / firefox |
| اسناد | `1Dgo3Wr_lPQC_ax1mpZHQnbjhD8cCT4hq` | گزارش هر شناسه، manifest، handoff note، worklog، دفتر موارد باز، ZIP شواهد، همین رویه |

---

## ۳) پیش‌نیازها (قبل از هر تماس با درایو)

همه باید سبز باشند و لاگشان در repo ریشه وجود داشته باشد:

| گیت | دستور | لاگ |
|---|---|---|
| typecheck | `npm run typecheck` | `VERIFY-<ROUND>.txt` |
| build وب | `npm run build` | `VERIFY-<ROUND>.txt` |
| نگهبان نسخه | `node scripts/version-guard.mjs` | `VERIFY-<ROUND>.txt` |
| اکستنشن‌ها | `node scripts/build-extensions.mjs` | ZIP ها در `exports/` |
| اندروید | `node scripts/build-android.mjs --skip-web-build` | `VERIFY-<ROUND>.txt` |
| مهاجرت‌های D1 | `wrangler d1 migrations apply --local` | `VERIFY-<ROUND>.txt` (N/N) |
| تست کامل | `npm test` (جدای از گیت‌های دیگر اجرا شود) | `TEST-<ROUND>.txt` |
| دود زنده | `python3 scripts/smoke-*.py` روی worker لوکال | `SMOKE-…-<ROUND>.txt` |
| ممیزی کنتراست | `python3 scripts/audit-text-contrast.py` | `AUDIT-CONTRAST-….txt` |
| هویت انتشار | `git commit` + `git tag -a` | `VERIFY-<ROUND>.txt` |
| پروب مستقل QA | `python3 scripts/reverify-qa00<round>.py <url>` روی worker لوکال | `REVERIFY-QA<ROUND>.txt` |
| مهاجرت‌های D1 (فهرست) | `wrangler d1 migrations apply --local` روی state تازه | `MIGRATIONS-<ROUND>.txt` |

⚠️ اجرای هم‌زمان گیت سنگین با `npm test` باعث starve شدن CPU و timeout شدن تست‌های legacy می‌شود؛ تست کامل را **جدای** اجرا کنید.

---

## ۴) بسته‌سازی و اثبات تطابق (D14)

```bash
python3 scripts/package-release.py --from-tag <TAG> --round <ROUND>   # ساخت ZIP از درخت تگ
python3 scripts/package-release.py --verify-tag <TAG>                 # اثبات: باید IDENTICAL بدهد
```

`--round` انتخاب می‌کند کدام بستهٔ شواهد ساخته شود (`QA007-R2` یا `QA008-R3`)؛ بستهٔ شواهدِ دورهای
قبل **هرگز** بازسازی نمی‌شود. نام همهٔ ZIPها از `apps/worker/src/version.ts` مشتق می‌شود.

- عضویت = `git ls-tree -r --name-only <TAG>`؛ بایت هر عضو با `git show <TAG>:<path>` خوانده می‌شود.
- ZipInfo قطعی (timestamp ثابت، `0644`) → اجرای دوباره همان hash را می‌دهد.
- نتیجه `--verify-tag` باید باشد: **tag files == zip members، only-in-zip 0، only-in-tag 0، byte mismatches 0 → IDENTICAL**.
- اگر IDENTICAL نبود: هیچ آپلودی انجام نشود؛ اول `--from-tag` دوباره.
- `--verify-tag` را **دو بار** بزنید: یک بار بعد از ساخت، یک بار بعد از آخرین بازسازی evidence (چون manifest داخل آن می‌رود).

---

## ۵) manifest — ساختار و دو قاعده ضد-دور

فایل مرجع: `RELEASE-MANIFEST-V<ver>.json` در `exports/` (نسخه مستقل = معتبر).

```jsonc
{
  "generatedAtUtc": "…",
  "artifacts": { "<key>": { "fileName": "…", "bytes": 0, "sha256": "…" } },
  "gitIdentity": { "commit": "…", "tag": "…", "trackedFiles": 0, "repository": "…" },
  "packaging":   { "tool": "…", "membership": "…", "bytes": "…", "proof": "…", "note": "…" },
  "driveUploads":{ "<key>": "<file_id>", "trashedSuperseded…": ["…"], "supersededR1Renames": ["…"] },
  "<roundSummary>": { "scope": […], "workerTests": {…}, "smoke": {…}, "notDone": […], "ledgersUntouched": […] }
}
```

**قاعده ۱ — خودارجاعی ممنوع.** هیچ فایلی hash یا شناسه خودش را داخل خودش نگه نمی‌دارد:
- نسخه manifest **داخل** ZIP کامل = snapshot قبل از hash (بدون `sha256` نهایی، بدون `driveUploads`).
- نسخه **مستقل** در `exports/` و روی درایو = معتبر (همه hash ها + شناسه‌ها).
- manifest آخرین فایل آپلود می‌شود؛ `driveUploads.manifest` همیشه `'self'`.

**قاعده ۲ — دو پاس برای evidence.** ZIP شواهد خودش manifest را embed می‌کند، پس:
پاس A → hash همه artifact ها جز evidence داخل manifest؛ بازسازی evidence؛ پاس B → hash evidence داخل manifest مستقل.
نتیجه: manifestِ داخل evidence همه hash ها را دارد جز hash خود evidence (که در `note` توضیح داده می‌شود).

**قاعده ۳ — ضد-آبشار شناسه‌ها.** اسناد (report، ledger، worklog، رویه) به یکدیگر با **نام** ارجاع می‌دهند نه شناسه؛ شناسه‌ها فقط در manifest و handoff note می‌آیند. این‌طور با هر بار تعویض فایل، کل شبکه اسناد بی‌اعتبار نمی‌شود.

---

## ۶) جاروب secrets (قبل از آپلود، اجباری)

`prepare-drive-handoff.py` این را انجام می‌دهد و در صورت هر برخورد **exit 1** می‌دهد:

- الگوها: `AKIA…`، `-----BEGIN … PRIVATE KEY-----`، `sk-…`، `ghp_…`، `gho_…`، `github_pat_…`، `AIza…`، `xox[baprs]-…`، JWT سه‌بخشی `eyJ…`.
- نام‌های ممنوع: `.dev.vars`, `.git-credentials`, `.netrc`, `credentials.json` — هم در سطح فایل، هم **داخل تک‌تک اعضای ZIP**.
- بررسی اضافی: `git ls-files .dev.vars` باید خالی باشد (یعنی gitignore شده).

---

## ۷) نام‌گذاری و سیاست SUPERSEDED

| نوع | الگو | نمونه |
|---|---|---|
| سورس کامل | `Dollarino-V<ver>-<ROUND>-Complete.zip` | `Dollarino-V11.7.3-QA007R2-Complete.zip` |
| اندروید | `Dollarino-Android-App-Source-v<ver>-<ROUND>.zip` | `…-v11.7.3-QA007R2.zip` |
| اکستنشن | `dollarino-extension-<kind>-v<ver>-<round>.zip` | `dollarino-extension-chrome-v11.7.3-qa007r2.zip` |
| شواهد | `dollarino-<round>-evidence-v<ver>.zip` | `dollarino-qa007-r2-evidence-v11.7.3.zip` |
| manifest | `RELEASE-MANIFEST-V<ver بدون نقطه>-<ROUND>.json` | `RELEASE-MANIFEST-V1173-QA007R2.json` |
| گزارش | `<QA-ID>-RESPONSE-V<ver>-R<n>.md` | `QA008-RESPONSE-V11.7.4-R3.md` |
| لاگ گیت | `TEST-<ROUND>.txt` / `SMOKE-<ROUND>.txt` / `REVERIFY-<ROUND>.txt` / `MIGRATIONS-<ROUND>.txt` / `VERIFY-<ROUND>.txt` | `TEST-QA008R3.txt` |
| رویهٔ استقرار | `DEPLOY-CLOUDFLARE-V<ver>.md` (+ `DEPLOY-CLOUDFLARE.md` عمومی) | `DEPLOY-CLOUDFLARE-V11.7.4.md` |
| کیت انتشار | `D14-PUSH-KIT-<ROUND>.md` | `D14-PUSH-KIT-QA008R3.md` |
| برنامهٔ پذیرش | `D12-ACCEPTANCE-PLAN-<ROUND>.md` | `D12-ACCEPTANCE-PLAN-QA008R3.md` |
| دفتر باز | `OPEN-ITEMS-LEDGER-<ROUND>.md` | `OPEN-ITEMS-LEDGER-QA007R2.md` |
| نسخه قدیمی | `[SUPERSEDED-<PREV-ROUND>] <نام قبلی>` | `[SUPERSEDED-QA007-R1] …` |

- **تغییر نام به جای حذف:** هر نسخه دور قبل با پیشوند `[SUPERSEDED-…]` می‌ماند تا QA بتواند diff بگیرد.
- **واسطه‌ها:** اگر حین یک دور مجبور به جایگزینی فایل شدید (مثلاً hash عوض شد)، نسخه قبلی را `trash_file` کنید و شناسه‌های trashed را در `driveUploads.trashedSuperseded…` بنویسید.

---

## ۸) رویه اجرایی (ترتیب تماس‌ها با درایو)

1. `list_files` روی هر سه پوشه با `q: '<FOLDER_ID>' in parents and trashed = false` → ثبت همه `id`/`name` موجود.
2. `update_file` → تغییر نام نسخه‌های دور قبل به `[SUPERSEDED-<PREV>] …` (موازی، همه در یک پاسخ).
3. `upload_file` → باینری‌ها: ZIP کامل و اندروید در پوشه سورس؛ سه ZIP اکستنشن در پوشه اکستنشن‌ها. (`upload_file` فقط **یک** parent می‌گیرد؛ برای هر مقصد یک آپلود جدا.)
4. `upload_file` → اسناد: گزارش، handoff note، دفتر موارد باز، worklog، ZIP شواهد، همین رویه.
5. شناسه‌های برگشتی را در `driveUploads` manifest بنویسید → **سپس manifest را آخرین بار آپلود کنید**.
6. `trash_file` برای واسطه‌های همان دور + ثبت شناسه‌ها در manifest.
7. `create_comment` روی گزارش/handoff برای تصمیم‌های بعد از freeze شدن artifact ها (هر نظر ≤ ۴۰۹۶ بایت).
8. `list_files` دوباره روی هر سه پوشه → تأیید: از هر artifact **دقیقاً یک نسخه نهایی**، `size` برابر بایت محلی، پیشوندهای `[SUPERSEDED-…]` سر جایشان.
9. `list_permissions` روی یک artifact → تأیید ارثی بودن اشتراک‌گذاری (بدون تغییر).
10. ثبت دور در `DEV-WORKLOG.md` و `OPEN-ITEMS-LEDGER.md` → `git commit` (بدون amend روی تگ).

---

## ۹) تأیید پایانی (تعریف «تحویل تمیز»)

- [ ] `--verify-tag` → IDENTICAL (دو بار).
- [ ] hash همه artifact ها در manifest مستقل؛ اندازه‌های درایو == اندازه‌های محلی.
- [ ] جاروب secrets: 0 برخورد؛ `.dev.vars` در هیچ ZIP نیست.
- [ ] از هر فایل نهایی یک نسخه در درایو؛ بدون تکرار؛ قدیمی‌ها rename شده (نه حذف).
- [ ] شناسه‌های trashed و rename شده در manifest ثبت شده.
- [ ] تصمیم‌های پس از freeze به‌صورت comment روی اسناد مرتبط.
- [ ] `git status` تمیز؛ تگ دست‌نخورده؛ HEAD فقط کامیت‌های مستندات پس از انتشار.
- [ ] دفتر موارد باز به‌روز: وضعیت هر شناسه، موارد «انجام‌نشده/آزمون‌نشده» صریح.

---

## ۱۰) بازیابی توسط QA

1. از پوشه سورس: `Dollarino-V<ver>-<ROUND>-Complete.zip` → باز کنید؛ عضویت == درخت تگ.
2. از `gitIdentity.commit` و `gitIdentity.tag` در manifest → `git checkout <tag>` و `git status` باید تمیز بماند.
3. `sha256sum` هر بسته را با `artifacts` manifest مقایسه کنید.
4. شواهد: `TEST-<ROUND>.txt`، `SMOKE-…txt`، `VERIFY-<ROUND>.txt`، `AUDIT-CONTRAST-….txt` داخل ZIP شواهد.
5. اجرای محلی: `npm ci` → `wrangler d1 migrations apply --local` → `npm test` → `wrangler dev --local` → `python3 scripts/smoke-*.py`.
6. **بازتست مستقل فقط با اعلام صریح کاربر** («آپدیت شد/بررسی کن») شروع می‌شود.

---

## ۱۱) دام‌های شناخته‌شده

| دام | راه‌حل |
|---|---|
| گذاشتن hash/شناسه فایل داخل خودش | قاعده ۱؛ manifest آخرین آپلود، `driveUploads.manifest = 'self'` |
| آبشار شناسه‌ها با هر بار تعویض سند | قاعده ۳: اسناد با نام ارجاع می‌دهند، نه شناسه |
| `update_file_content` برای ZIP بزرگ | ممکن نیست (inline): برای باینری فقط `trash_file` + `upload_file` |
| ساخت ZIP از working tree | `--from-tag`؛ وگرنه کامیت‌های مستنداتی داخل بسته می‌روند |
| `pkill -f vite` شل خودش را می‌کشد | الگو را با براکت بنویسید: `pkill -f "v[i]te"` |
| اجرای هم‌زمان گیت و `npm test` | تست کامل جدای همه گیت‌ها |
| چک smoke با کلید/endpoint اشتباه → `rows=0` و پاس کاذب | assert کنید `len(rows) > 0`؛ endpoint درست از کد خوانده شود |
| نظر درایو > ۴۰۹۶ بایت | به چند نظر بشکنید |
| پاس کاذب روی مجموعهٔ خالی (`rows=0` ولی «PASS») | هر پروب باید `len(...) > 0` را assert کند؛ نمونه‌ها از `recent_trades_json` **پارس** شوند نه از کلید `sampleTrades` |
| پین نسخه/policy در اسکریپت پروب | مقدار را از سورس بخوانید (regex روی `version.ts` / `tx-evidence.ts`) |
| `tsc` جعلی/کهنه با exit 0 | `npm ls typescript` + `node -p "require('./node_modules/typescript/package.json').version"` (واقعی = 5.9.3) |
| رگرسیون HEAD بین نوبت‌ها | اول هر نوبت `git log --oneline -3` و `git status --porcelain`؛ بازیابی از باندل پس‌از-freeze با `fetch` + `update-ref` + `git reset -q` |
| `build-android.mjs` نسخه را از ریشهٔ `package.json` می‌خواند | ریشهٔ `package.json` هم هدف `sync-version.mjs` و هم بررسی `version-guard.mjs` است |
| `deploy-production.sh` را فقط برای گیت اجرا کردید | پیش‌فرض gates-only است؛ انتشار فقط با `--yes-deploy` |

---

## ۱۲) چک‌لیست کپی-پیست هر دور

```bash
# 1) گیت‌ها (تست کامل جدا)
npm run typecheck && npm run build && node scripts/version-guard.mjs
node scripts/build-extensions.mjs && node scripts/build-android.mjs --skip-web-build
timeout 1400 npm test > TEST-<ROUND>.txt; echo "EXIT=$?"
python3 scripts/smoke-<...>.py > SMOKE-<ROUND>.txt
python3 scripts/reverify-qa00<round>.py > REVERIFY-<ROUND>.txt

# 2) هویت انتشار
git add -A && git commit -m "<round summary>" && git tag -a <TAG> -m "<round>"

# 3) بسته‌سازی + اثبات
python3 scripts/package-release.py --from-tag <TAG> --round <ROUND>
python3 scripts/package-release.py --verify-tag <TAG>     # → IDENTICAL

# 4) آماده‌سازی تحویل (hash + جاروب + نقشه)
python3 scripts/prepare-drive-handoff.py --tag <TAG> --round <ROUND> --version <VER> --prev-round <PREV>

# 5) اجرا روی درایو طبق §۸ و تأیید طبق §۹
```

اگر `prepare-drive-handoff.py` با `exit 1` تمام شد → **هیچ آپلودی انجام نشود**؛ اول خطا را حل کنید.
