# D14 — کیت انتشار روی GitHub (V11.7.5 / QA-009 R4)

**وضعیت D14:** هویت محلی **اثبات‌شده** است؛ شرط باز = ریموت عمومی.
**اجراکنندهٔ push:** **مالک** (آوید کیا). در محیط توسعه هیچ token/credential/ابزار GitHub وجود ندارد و طبق تصمیم ثبت‌شده (`skip_push`) هیچ push از اینجا انجام نمی‌شود.
**مخزن مقصد:** `https://github.com/AvidKiya/Dollarino.git`
**وضعیت عمومی فعلی:** `main` = `e860ae41cea2cd8e1d91473182a9c02cc44fd914` (تاریخی) — هیچ‌کدام از تگ‌های `v11.7.3-qa007-r2`، `v11.7.4-qa008-r3` و `v11.7.5-qa009-r4` در عمومی وجود ندارند.

---

## ۱. هویت دقیق چیزی که باید push شود

| مورد | مقدار | منبع |
|---|---|---|
| تگ انتشار | `v11.7.5-qa009-r4` (annotated) | `git tag` |
| کامیت تگ | `a068a3d9f24ad9b28774d8d55d41c73414f9640f` | `git rev-parse v11.7.5-qa009-r4^{commit}` |
| درخت تگ | `5fd1e92ef6444d514199bd6046650f9113971229` | `git rev-parse v11.7.5-qa009-r4^{tree}` |
| فایل‌های ردیابی‌شده در تگ | **۶۳۸** | `git ls-tree -r --name-only v11.7.5-qa009-r4 \| wc -l` |
| تگ دور قبل (باید همزمان منتقل شود) | `v11.7.4-qa008-r3` → `63d77613e36b6150687f352b24511812fa532937` (۶۲۰ فایل) | manifest R3 |
| تگ دو دور قبل | `v11.7.3-qa007-r2` → `d52e83f0bab3b3eae23086ece8a3db5093dd59f8` (۶۱۰ فایل) | manifest R2 |
| شاخه | `main` — HEAD آن **پس از** کامیت مستندات پس‌از-freeze در `gitIdentity.mainHeadAfterPostFreezeDocs` در manifest ثبت شده است (عمداً در متن این سند hash ناپایدار نمی‌نویسیم) | `RELEASE-MANIFEST-V1175-QA009R4.json` |

`scripts/package-release.py --verify-tag v11.7.5-qa009-r4` مقدار **IDENTICAL** می‌دهد: ۶۳۸ فایل تگ == ۶۳۸ عضو ZIP،
only-in-zip ۰، only-in-tag ۰، byte mismatch ۰. یعنی بایت‌های بستهٔ تحویلی == بایت‌های تگ.

> **نکتهٔ مهم دربارهٔ ZIP و مستندات:** بستهٔ `Dollarino-V11.7.5-QA009R4-Complete.zip` دقیقاً درخت **تگ** است.
> لاگ‌های گیت و همین کیت و فرم D12 در کامیت **پس‌از-freeze** قرار دارند و عمداً داخل آن ZIP نیستند؛
> در باندل `dollarino-postfreeze-qa009r4.bundle` (که `--all` ساخته شده) همهٔ آنها همراه با هر سه تگ موجود است.

---

## ۲. مسیر A — push از کلونی موجود (ترجیحی)

اگر روی دستگاه خودتان کلونی از مخزن دارید که ریموتش GitHub است:

```bash
cd <your-Dollarino-clone>

# الف) باندل تازهٔ پس‌از-freeze را از درایو/بستهٔ تحویلی بگیرید و در مسیر محلی بگذارید:
#    dollarino-postfreeze-qa009r4.bundle
git remote -v                      # اگر origin نیست:
git remote add origin https://github.com/AvidKiya/Dollarino.git

# ب) همهٔ refها (شاخه + تگ‌ها) را از باندل وارد کنید
git fetch <path>/dollarino-postfreeze-qa009r4.bundle 'refs/heads/main:refs/remotes/bundle/main' 'refs/tags/*:refs/tags/bundle-tmp/*' --no-tags

# پ) شاخهٔ محلی را دقیقاً روی کامیت باندل بگذارید (sha را از خود باندل بخوانید، نه از حافظه)
git bundle list-heads <path>/dollarino-postfreeze-qa009r4.bundle     # main و سه تگ را نشان می‌دهد
git checkout -B main $(git bundle list-heads <path>/dollarino-postfreeze-qa009r4.bundle | awk '/refs\/heads\/main/{print $1}')

for t in v11.7.5-qa009-r4 v11.7.4-qa008-r3 v11.7.3-qa007-r2; do
  git tag -l "$t" >/dev/null || echo "MISSING TAG: $t"
done

# ت) اثبات پیش از push
git rev-parse v11.7.5-qa009-r4^{commit}    # باید a068a3d9f24ad9b28774d8d55d41c73414f9640f باشد
git ls-tree -r v11.7.5-qa009-r4 | wc -l    # باید 638 باشد
git status --porcelain                     # باید خالی باشد
python3 scripts/package-release.py --verify-tag v11.7.5-qa009-r4    # باید IDENTICAL بدهد

# ث) push
git push origin main
git push origin v11.7.3-qa007-r2 v11.7.4-qa008-r3 v11.7.5-qa009-r4
```

---

## ۳. مسیر B — کلونی مستقیم از باندل (وقتی کلونی محلی ندارید)

```bash
git clone <path>/dollarino-postfreeze-qa009r4.bundle Dollarino
cd Dollarino
git remote add origin https://github.com/AvidKiya/Dollarino.git
git ls-tree -r v11.7.5-qa009-r4 | wc -l          # 638
git ls-tree -r v11.7.4-qa008-r3 | wc -l          # 620
git log --oneline -3                             # کامیت مستندات ← a068a3d (تگ R4) ← ab66a7f (پس‌از-freeze R3)
git push -u origin main
git push origin v11.7.3-qa007-r2 v11.7.4-qa008-r3 v11.7.5-qa009-r4
```

اگر فقط خودِ نسخهٔ انتشار (بدون مستندات پس‌از-freeze) را می‌خواهید، از باندل تگ‌دقیق استفاده کنید:
`git clone <path>/dollarino-git-bundle-v11.7.5-qa009-r4.bundle Dollarino-release`.

---

## ۴. مسیر C — اگر GitHub تاریخچه را رد کرد (non-fast-forward)

`main` عمومی روی `e860ae41…` است و با تاریخچهٔ بازسازی‌شدهٔ محلی هم‌جد نیست، پس push معمولی ممکن است
با `! [rejected] non-fast-forward` رد شود. دو انتخاب:

```bash
# انتخاب ۱ (پیشنهادی): تاریخچهٔ تحویلی را مرجع کن — چون بستهٔ hash‌دار و manifest به همین تاریخچه گره خورده‌اند
git tag archive/pre-qa009r4-public e860ae41cea2cd8e1d91473182a9c02cc44fd914
git push origin archive/pre-qa009r4-public          # تگ امنیتی پیش از force-push
git push --force-with-lease origin main
git push origin v11.7.3-qa007-r2 v11.7.4-qa008-r3 v11.7.5-qa009-r4

# انتخاب ۲: تاریخچهٔ عمومی را نگه دار و تگ‌ها را روی همان درخت بزن (نیاز به merge/rebase دارد و
#            تطابق بایت با ZIP تحویلی را از بین می‌برد → فقط اگر حفظ تاریخ عمومی برایتان مهم‌تر است)
```

> تگ `archive/pre-qa009r4-public` تنها برای این است که commit قبلی عمومی (`e860ae41…`) پس از force-push
> از دسترس خارج نشود. اگر آن را نزدید و force-push کردید، بازیابی آن commit فقط از راه reflog/github support ممکن است.

---

## ۵. راستی‌آزمایی پس از push (اجباری — بدون این، D14 بسته نمی‌شود)

```bash
# از یک کلونی کاملاً تازه و مستقل (نه همان کلونی که push کردید)
git clone --bare https://github.com/AvidKiya/Dollarino.git /tmp/verify-d14.git
cd /tmp/verify-d14.git
git rev-parse v11.7.5-qa009-r4^{commit}             # باید a068a3d9… باشد
git ls-tree -r v11.7.5-qa009-r4 | wc -l             # باید 638 باشد
git rev-parse v11.7.4-qa008-r3^{commit}             # باید 63d77613… باشد
git ls-tree -r v11.7.4-qa008-r3 | wc -l             # باید 620 باشد
git rev-parse v11.7.3-qa007-r2^{commit}             # باید d52e83f0… باشد
git ls-tree -r v11.7.3-qa007-r2 | wc -l             # باید 610 باشد
git rev-parse main                                  # باید برابر HEAD ثبت‌شده در manifest باشد

# تطابق بایت: ZIP تحویلی را با درخت عمومی مقایسه کنید
cd <working-clone>
git fetch https://github.com/AvidKiya/Dollarino.git 'refs/tags/v11.7.5-qa009-r4:refs/tags/public-r4'
python3 scripts/package-release.py --verify-tag public-r4   # باید IDENTICAL بدهد
```

سپس در GitHub UI تأیید کنید: صفحهٔ Releases/Tags تگ `v11.7.5-qa009-r4` را نشان دهد و فایل
`apps/worker/src/version.ts` در `main` مقدار `11.7.5` داشته باشد و
`apps/worker/src/dex/chain-address-identity.ts` وجود داشته باشد (ماژول جدید این دور).

**داده‌ای که برای بستن D14 لازم است:** خروجی خام همین دستورها + لینک صفحهٔ تگ. با آن، D14 از
`PARTIAL` به `CLOSED` می‌رود.

---

## ۶. قاعدهٔ rollback

اگر push اشتباهی انجام شد:

```bash
git push --force-with-lease origin <sha-قبلی>:refs/heads/main      # بازگرداندن main
git push origin :refs/tags/v11.7.5-qa009-r4                       # حذف تگ از ریموت
```

تگ و کامیت محلی دست‌نخورده می‌مانند؛ artifactهای hash‌دار هم تغییر نمی‌کنند. **هرگز** تگ محلی را
جابه‌جا نکنید (`git tag -f`) چون تطابق با ZIPهای منتشرشده از بین می‌رود.

---

## ۷. چه چیزی push نمی‌شود (صریح)

- `.dev.vars` (gitignore شده؛ در هیچ ZIP و هیچ کامیتی نیست — sha256 آن فقط به‌عنوان شاهد PAPER در manifest ثبت شده).
- `.wrangler/state*` (دیتابیس‌های محلی آزمون).
- artifactهای `exports/` (ZIPها، باندل‌ها، manifest) — اینها فقط روی درایو منتشر می‌شوند، نه داخل مخزن؛
  باندل git خودش همهٔ تاریخچه و تگ‌ها را دارد.
- هیچ push به branch محافظت‌شدهٔ دیگر، هیچ ایجاد PR و هیچ تغییر در تنظیمات مخزن.
- **هیچ secret، توکن یا کلید خصوصی** — جاروی secret روی همهٔ artifactها (از جمله اعضای داخلی ZIPها) توسط
  `scripts/prepare-drive-handoff.py` اجرا شده و نتیجهٔ آن در `drive-handoff-plan-QA009R4.json` ثبت می‌شود.

---

## ۸. ارتباط با بقیهٔ موارد باز

- **D12** (پذیرش دستگاه/کیبورد/افزونه) وابسته به D14 است: تا انتشار عمومی انجام نشود، QA نمی‌تواند مطمئن
  شود همان بایت‌ها را نصب کرده. فرم اجرایی در `D12-ACCEPTANCE-PLAN-QA009R4.md`.
- **QA009-E2E** (پذیرش (d) در QA-009): پیش از روشن‌کردن pipeline راستی‌آزمایی واقعی باید یک بررسی مثبت و یک
  بررسی منفی end-to-end با منشأ read-only و قابل ردیابی انجام شود. این مورد **باز** است و push یا استقرار
  آن را نمی‌بندد.
- **استقرار کلادفلر** مستقل از push است ولی باید از همان تگ انجام شود؛ رویهٔ به‌روز در
  `DEPLOY-CLOUDFLARE-V11.7.5.md` و راهنمای عمومی `DEPLOY-CLOUDFLARE.md`. توجه: استقرار این نسخه **رفتار
  API را عوض می‌کند** (`400 UNKNOWN_FIELDS_NOT_ACCEPTED` برای فیلد ناشناخته) — پیش از استقرار، integration
  بیرونی را بررسی کنید.
- **تغییر `ALLOW_LIVE_TRADING`** بخشی از این کیت نیست و به مجوز صریح و جداگانهٔ مالک نیاز دارد. QA-009
  مجوز LIVE نیست.
