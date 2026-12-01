# D14 — بازسازی هویت انتشار پس از خسارت محیطی (QA007-R2)

**تاریخ:** 2026-11-30 · **دور:** QA007-R2 · **نسخه:** 11.7.3 · **وضعیت:** بازیابی کامل محتوا؛ SHA اصلی غیرقابل بازیابی

## ۱) چه اتفاقی افتاد
بین دو نوبت کاری، محیط اجرا (sandbox) ری‌استارت شد. snapshot فایل‌های کاری **`.git` را شامل نمی‌شود**، بنابراین:
- تمام آبجکت‌های git از بین رفتند: کامیت انتشار `9f6646a2e5a6f70fe668fdb614fe5ef4de900879`، آبجکت تگ `v11.7.3-qa007-r2`، ایندکس، و ۵ کامیت مستنداتی پس از انتشار.
- `node_modules` و Node 22 دانلودشده نیز پاک شدند (node سیستم: v20.20.2).
- فایل‌های کاری سالم برگشتند (mtime همگی `2026-11-30 04:46`).

## ۲) چه چیزی سالم ماند (و راستی‌آزمایی شد)
| مورد | نتیجه |
|---|---|
| ۶ artifact در `/home/user/exports` | **۶/۶ مطابقت کامل sha256 و bytes با manifest** |
| همه آپلودهای درایو | دست‌نخورده؛ `list_files` بعد از ری‌استارت همان شناسه‌ها/اندازه‌ها را برگرداند |
| درخت کاری نسبت به ZIP منتشرشده | از ۶۱۰ عضو، فقط ۲ فایل متفاوت (`DEV-WORKLOG.md`, `scripts/package-release.py` = ویرایش‌های پس از تگ) و ۴ فایل جدید پس از انتشار → **هیچ فاسدشدگی‌ای وجود ندارد** |

## ۳) بازیابی (قابل تکرار)
```bash
# ۱. استخراج درخت انتشار از ZIP منتشرشده (منبع حقیقت = بایت‌های تحویل‌شده)
python3 - <<'PY2'
import zipfile, shutil, os
shutil.rmtree('/tmp/reltree', ignore_errors=True); os.makedirs('/tmp/reltree')
zipfile.ZipFile('/home/user/exports/dollarino-complete-project-v11.7.3.zip').extractall('/tmp/reltree')
PY2

# ۲. بازسازی tree بدون دست‌زدن به درخت کاری، با ایندکس موقت
git init -b main
git config user.name "Avid Kiya"; git config user.email "avidkiya@gmail.com"
GIT_INDEX_FILE=/tmp/rel.index GIT_WORK_TREE=/tmp/reltree git add -A
TREE=$(GIT_INDEX_FILE=/tmp/rel.index git write-tree)          # -> 515763320156ed6d58d2a51b54114b586900d3ed

# ۳. ساخت کامیت با پیام اصلی + trailer شفافِ بازسازی، و تگ annotated
COMMIT=$(git commit-tree "$TREE" -m "<original subject> + [RECONSTRUCTED …]")   # -> d52e83f0bab3b3eae23086ece8a3db5093dd59f8
git update-ref refs/heads/main "$COMMIT"; git reset -q
git tag -a v11.7.3-qa007-r2 -m "…reconstructed…" "$COMMIT"

# ۴. اثبات تطابق
python3 scripts/package-release.py --verify-tag v11.7.3-qa007-r2
#   tag files 610 | zip members 610 | only-in-zip 0 | only-in-tag 0 | byte mismatches 0 -> IDENTICAL
```

## ۴) هویت اکنون
| فیلد | مقدار |
|---|---|
| تگ | `v11.7.3-qa007-r2` |
| کامیت بازسازی‌شده | `d52e83f0bab3b3eae23086ece8a3db5093dd59f8` |
| tree | `515763320156ed6d58d2a51b54114b586900d3ed` (۶۱۰ فایل) |
| کامیت اصلی (تاریخی) | `9f6646a2e5a6f70fe668fdb614fe5ef4de900879` — در manifest و اسناد درایو به‌عنوان سابقه نگه داشته می‌شود |
| اثبات محتوا | `--verify-tag` → **IDENTICAL** (۰ اختلاف عضو، ۰ اختلاف بایت) |
| sha256 بسته کامل | `e615ed8ce4c3f1caeef9a4f09a38ece96a1ec243760c91a9c4c012fcdcea08e3` (تغییر نکرده) |

## ۵) چه چیزی قابل بازیابی نیست (صریح)
1. **SHA کامیت اصلی.** ساخت مجدد آن به timestamp دقیق (author و committer، چون `--amend` استفاده شده بود)، بدنه احتمالی پیام، و bit های mode زمان ساخت نیاز دارد؛ هیچ‌کدام ثبت نشده بود. بنابراین `9f6646a2e5a6f70fe668fdb614fe5ef4de900879` دیگر محلی قابل `git cat-file` نیست — فقط یک سابقه مستند است.
2. **آبجکت تگ annotated اصلی** (tagger date ناشناخته).
3. **تاریخچه کامیت‌ها** — repo تک‌کامیتی بود، پس چیزی از دست نرفت جز ۵ کامیت مستنداتی که محتوایشان به‌صورت فایل محفوظ است و دوباره کامیت شد.
4. **نتایج زنده گیت‌ها** — برای اجرای دوباره `npm test`/`build` به `npm ci` و Node 22 نیاز است. چون هیچ کد محصولی تغییر نکرده و artifact ها با manifest مطابقت دارند، اجرای دوباره گیت‌ها برای این بازیابی لازم نبود؛ در دور بعد باید پیش از تحویل اجرا شوند.

## ۶) اثر روی D14
- معیار «commit/tag دقیق متناظر با ZIP و manifest» **از نظر محتوا برقرار و دوباره اثبات شد**: ZIP ⇔ tree ⇔ tag ⇔ commit.
- **push به GitHub همچنان OWNER-DEFERRED** است (تصمیم 2026-11-30)؛ این رخداد هیچ چیز را روی remote تغییر نداد.
- manifest یک بلوک `gitIdentityReconstruction` گرفت تا هر دو SHA و علت ثبت شود.

## ۷) قاعده پیشگیری (به رویه اضافه شد)
پس از هر تگ، یک **git bundle** در `exports/` ساخته و همراه بسته‌ها تحویل داده شود تا هویت انتشار از ری‌استارت محیط جان سالم ببرد:
```bash
git bundle create /home/user/exports/dollarino-git-bundle-<TAG>.bundle --all
git bundle verify  /home/user/exports/dollarino-git-bundle-<TAG>.bundle
```
بازیابی از bundle: `git clone <bundle> repo` (یا `git fetch <bundle> 'refs/*:refs/*'`) — در این صورت SHA اصلی هم عیناً برمی‌گردد.
