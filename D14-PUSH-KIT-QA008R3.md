# D14 — کیت انتشار روی GitHub (V11.7.4 / QA-008 R3)

**وضعیت D14:** هویت محلی **اثبات‌شده** است؛ شرط باز = ریموت عمومی.
**اجراکنندهٔ push:** **مالک** (آوید کیا). در محیط توسعه هیچ token/credential/ابزار GitHub وجود ندارد و طبق تصمیم ثبت‌شده (`skip_push`) هیچ push از اینجا انجام نمی‌شود.
**مخزن مقصد:** `https://github.com/AvidKiya/Dollarino.git`
**وضعیت عمومی فعلی:** `main` = `e860ae41cea2cd8e1d91473182a9c02cc44fd914` (تاریخی) — تگ‌های `v11.7.3-qa007-r2` و `v11.7.4-qa008-r3` در عمومی وجود ندارند.

---

## ۱. هویت دقیق چیزی که باید push شود

| مورد | مقدار |
|---|---|
| کامیت HEAD | `63d77613e36b6150687f352b24511812fa532937` |
| تگ | `v11.7.4-qa008-r3` (annotated) |
| درخت تگ | `eec04766324621d01eaf45c96511c123556c3f09` |
| فایل‌های ردیابی‌شده در تگ | **۶۲۰** |
| تگ دور قبل (باید همزمان منتقل شود) | `v11.7.3-qa007-r2` → `d52e83f0bab3b3eae23086ece8a3db5093dd59f8` (۶۱۰ فایل) |
| شاخه | `main` |

`--verify-tag` روی `v11.7.4-qa008-r3` مقدار **IDENTICAL** می‌دهد: تعداد اعضای ZIP == تعداد فایل‌های تگ،
only-in-zip ۰، only-in-tag ۰، byte mismatch ۰. یعنی بایت‌های بستهٔ تحویلی == بایت‌های تگ.

---

## ۲. مسیر A — push از کلونی موجود (ترجیحی)

اگر روی دستگاه خودتان کلونی از مخزن دارید که ریموتش GitHub است:

```bash
cd <your-Dollarino-clone>

# الف) باندل تازهٔ پس‌از-freeze را از درایو/بستهٔ تحویلی بگیرید و در مسیر محلی بگذارید:
#    dollarino-postfreeze-qa008r3.bundle
git remote -v                      # اگر origin نیست:
git remote add origin https://github.com/AvidKiya/Dollarino.git

# ب) همهٔ refها (شاخه + تگ‌ها) را از باندل وارد کنید
git fetch <path>/dollarino-postfreeze-qa008r3.bundle 'refs/heads/main:refs/remotes/bundle/main' 'refs/tags/*:refs/tags/bundle-tmp/*' --no-tags

# پ) شاخهٔ محلی را دقیقاً روی کامیت باندل بگذارید
git checkout -B main 63d77613e36b6150687f352b24511812fa532937
git tag -l 'v11.7.4-qa008-r3' || git tag -a v11.7.4-qa008-r3 -m "Dollarino V11.7.4 — QA-008 round 3" 63d77613e36b6150687f352b24511812fa532937
git tag -l 'v11.7.3-qa007-r2' || git tag -a v11.7.3-qa007-r2 -m "Dollarino V11.7.3 — QA-007 round 2" d52e83f0bab3b3eae23086ece8a3db5093dd59f8

# ت) اثبات پیش از push
git rev-parse HEAD                       # باید 63d77613… باشد
git rev-parse v11.7.4-qa008-r3^{commit}  # باید همان باشد
git ls-tree -r v11.7.4-qa008-r3 | wc -l  # باید 620 باشد
git status --porcelain                   # باید خالی باشد
python3 scripts/package-release.py --verify-tag v11.7.4-qa008-r3   # باید IDENTICAL بدهد

# ث) push
git push origin main
git push origin v11.7.3-qa007-r2 v11.7.4-qa008-r3
```

---

## ۳. مسیر B — کلونی مستقیم از باندل (وقتی کلونی محلی ندارید)

```bash
git clone <path>/dollarino-postfreeze-qa008r3.bundle Dollarino
cd Dollarino
git remote add origin https://github.com/AvidKiya/Dollarino.git
git ls-tree -r v11.7.4-qa008-r3 | wc -l          # 620
git log --oneline -3                             # 63d7761 ← ded6e3f ← c664065
git push -u origin main
git push origin v11.7.3-qa007-r2 v11.7.4-qa008-r3
```

---

## ۴. مسیر C — اگر GitHub تاریخچه را رد کرد (non-fast-forward)

`main` عمومی روی `e860ae41…` است و با تاریخچهٔ بازسازی‌شدهٔ محلی هم‌جد نیست، پس push معمولی ممکن است
با `! [rejected] non-fast-forward` رد شود. دو انتخاب:

```bash
# انتخاب ۱ (پیشنهادی): تاریخچهٔ تحویلی را مرجع کن — چون بستهٔ hash‌دار و manifest به همین تاریخچه گره خورده‌اند
git push --force-with-lease origin main
git push origin v11.7.3-qa007-r2 v11.7.4-qa008-r3

# انتخاب ۲: تاریخچهٔ عمومی را نگه دار و تگ‌ها را روی همان درخت بزن (نیاز به merge/rebase دارد و
#            تطابق بایت با ZIP تحویلی را از بین می‌برد → فقط اگر حفظ تاریخ عمومی برایتان مهم‌تر است)
```

> اگر انتخاب ۱ را انجام دادید، commit قبلی عمومی (`e860ae41…`) از دسترس `main` خارج می‌شود؛ برای
> نگهداری آن پیش از force-push یک تگ امنیتی بزنید:
> `git tag archive/pre-qa008r3-public e860ae41cea2cd8e1d91473182a9c02cc44fd914 && git push origin archive/pre-qa008r3-public`

---

## ۵. راستی‌آزمایی پس از push (اجباری — بدون این، D14 بسته نمی‌شود)

```bash
# از یک کلونی کاملاً تازه و مستقل (نه همان کلونی که push کردید)
git clone --bare https://github.com/AvidKiya/Dollarino.git /tmp/verify-d14.git
cd /tmp/verify-d14.git
git rev-parse main                                  # باید 63d77613… باشد
git rev-parse v11.7.4-qa008-r3^{commit}             # باید همان باشد
git ls-tree -r v11.7.4-qa008-r3 | wc -l             # باید 620 باشد
git rev-parse v11.7.3-qa007-r2^{commit}             # باید d52e83f0… باشد
git ls-tree -r v11.7.3-qa007-r2 | wc -l             # باید 610 باشد

# تطابق بایت: ZIP تحویلی را با درخت عمومی مقایسه کنید
cd <working-clone>
git fetch https://github.com/AvidKiya/Dollarino.git 'refs/tags/v11.7.4-qa008-r3:refs/tags/public-r3'
python3 scripts/package-release.py --verify-tag public-r3   # باید IDENTICAL بدهد
```

سپس در GitHub UI تأیید کنید: صفحهٔ Releases/Tags تگ `v11.7.4-qa008-r3` را نشان دهد و فایل
`apps/worker/src/version.ts` در `main` مقدار `11.7.4` داشته باشد.

**داده‌ای که برای بستن D14 لازم است:** خروجی خام همین دستورها + لینک صفحهٔ تگ. با آن، D14 از
`PARTIAL` به `CLOSED` می‌رود.

---

## ۶. قاعدهٔ rollback

اگر push اشتباهی انجام شد:

```bash
git push --force-with-lease origin <sha-قبلی>:refs/heads/main      # بازگرداندن main
git push origin :refs/tags/v11.7.4-qa008-r3                       # حذف تگ از ریموت
```

تگ و کامیت محلی دست‌نخورده می‌مانند؛ artifactهای hash‌دار هم تغییر نمی‌کنند. **هرگز** تگ محلی را
جابه‌جا نکنید (`git tag -f`) چون تطابق با ZIPهای منتشرشده از بین می‌رود.

---

## ۷. چه چیزی push نمی‌شود (صریح)

- `.dev.vars` (gitignore شده؛ در هیچ ZIP و هیچ کامیتی نیست).
- `.wrangler/state*` (دیتابیس‌های محلی آزمون).
- artifactهای `exports/` (ZIPها، باندل‌ها، manifest) — اینها فقط روی درایو منتشر می‌شوند، نه داخل مخزن؛
  باندل git خودش همهٔ تاریخچه و تگ‌ها را دارد.
- هیچ push به branch محافظت‌شدهٔ دیگر، هیچ ایجاد PR و هیچ تغییر در تنظیمات مخزن.

---

## ۸. ارتباط با بقیهٔ موارد باز

- **D12** (پذیرش دستگاه/کیبورد/افزونه) وابسته به D14 است: تا انتشار عمومی انجام نشود، QA نمی‌تواند مطمئن
  شود همان بایت‌ها را نصب کرده. برنامهٔ اجرا در `D12-ACCEPTANCE-PLAN-QA008R3.md`.
- **استقرار کلادفلر** مستقل از push است ولی باید از همان تگ انجام شود؛ رویهٔ به‌روز در
  `DEPLOY-CLOUDFLARE-V11.7.4.md` و راهنمای عمومی `DEPLOY-CLOUDFLARE.md`.
