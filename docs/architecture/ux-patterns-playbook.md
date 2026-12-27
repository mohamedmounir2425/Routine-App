# دليل أنماط تجربة المستخدم (UX Patterns Playbook)

مرجع حي يوثّق **المشاكل التي واجهناها في الموبايل وكيف حللناها** حتى نعيد استخدام نفس الحلول والأنماط في باقي مساحات تطبيق **أفق | Ofoq** بنفس الجودة والاتساق.

> **قاعدة الاستخدام:** قبل بناء أي `Modal` أو `Bottom Sheet` أو `Quick Search` في مساحة جديدة، راجع الجدول أدناه واستخدم الـ hooks والمكوّنات المشتركة الجاهزة بدل إعادة التنفيذ من الصفر.

---

## جدول متابعة التطبيق عبر المساحات

| # | النمط (Pattern) | المكوّن / الـ Hook المشترك | المنزل (`home`) | العبادات (`worship`) | الصحة (`health`) | العمل (`work`) | الخطط (`plans`) |
| :-: | :--- | :--- | :-: | :-: | :-: | :-: | :-: |
| 01 | **استهلاك زر الرجوع للـ Overlays** | [`useBackClose`](../../src/hooks/useBackClose.ts) | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً |
| 02 | **تفريق نوافذ التفاصيل عن النماذج (هوامش + حماية الإدخال)** | `kind="details"` / `kind="form"` في [`ResponsiveOverlay`](../../src/components/ui/ResponsiveOverlay.tsx) و [`HomeModal`](../../src/features/home/components/HomeModal.tsx) | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً |
| 03 | **شريط البحث السريع العائم على الموبايل** | نمط `floating-search-pill` في [`HomeSpace.tsx`](../../src/features/home/HomeSpace.tsx) | ✅ مطبّق | ⏳ حسب الحاجة | ⏳ حسب الحاجة | ⏳ حسب الحاجة | ⏳ حسب الحاجة |

---

## النمط 01: سلوك زر الرجوع (Back Button) مع الـ Bottom Sheet / Modal

### المشكلة
عند فتح نافذة تفاصيل أو نموذج (Bottom Sheet / Drawer / Modal) على الموبايل والضغط على زر الرجوع (Hardware/Gesture Back)، كان المتصفح يغلق النافذة **ويُرجع المستخدم للصفحة السابقة في نفس الوقت** (فيخرج من الشاشة التي كان فيها).

### السبب الجذري
حالة فتح النافذة كانت محفوظة في React state محلي فقط (`useState`) بدون وجود مدخل موازٍ في `window.history`، فكان `popstate` يذهب مباشرةً لتغيير المسار في React Router.

### الحل
إنشاء Hook مشترك [`src/hooks/useBackClose.ts`](../../src/hooks/useBackClose.ts) يدير **LIFO Stack** مركزي لكل النوافذ المفتوحة:
1. عند فتح أي نافذة، يدفع مدخلاً بنفس الرابط (`window.history.pushState`) مع حفظ `state` الخاص بـ React Router وإضافة `__overlayId`.
2. عند ضغط زر الرجوع (`popstate`)، يتم استهلاك الحدث لإغلاق **النافذة العلوية فقط** (`overlayStack.pop()` → `top.close()`) مع بقاء المستخدم في نفس الصفحة.
3. عند الإغلاق البرمجي (زر X أو الضغط خارج النافذة أو الحفظ)، يتم التراجع الصامت عن المدخل عبر `queueMicrotask` + `ignoringPopCount` حتى لا يتراكم سجل التصفح.
4. يعالج إعادة استخدام المدخل عند `React StrictMode` أو الانتقال المباشر من **نافذة تفاصيل** إلى **نافذة تعديل**.

### الملفات المطبّق فيها
- [`src/hooks/useBackClose.ts`](../../src/hooks/useBackClose.ts) (الـ Hook الرئيسي)
- [`src/components/ui/ResponsiveOverlay.tsx`](../../src/components/ui/ResponsiveOverlay.tsx) (تلقائي لكل استخداماته)
- [`src/features/home/components/HomeModal.tsx`](../../src/features/home/components/HomeModal.tsx) (تلقائي لكل استخداماته)
- [`src/features/home/recipes/RecipeLibrary.tsx`](../../src/features/home/recipes/RecipeLibrary.tsx) (Drawer تفاصيل الوصفة)
- [`src/features/home/sharing/NotificationCenterPopover.tsx`](../../src/features/home/sharing/NotificationCenterPopover.tsx) (Drawer الإشعارات على الموبايل)
- [`src/features/home/HomeCommandPalette.tsx`](../../src/features/home/HomeCommandPalette.tsx) (لوحة البحث الشامل)
- [`src/features/home/HomeSpace.tsx`](../../src/features/home/HomeSpace.tsx) (قائمة الـ Hub السفلية `+` وشريط البحث السريع)

### كيفية إعادة الاستخدام في مساحة أخرى
```tsx
import { useBackClose } from '../../hooks/useBackClose';

// لأي Drawer أو Modal مخصص لا يستخدم ResponsiveOverlay:
useBackClose(isOpen, () => setIsOpen(false));
```
> لو كان المكوّن مبنياً على `ResponsiveOverlay`، فهو يحصل على هذا السلوك **تلقائياً**.

---

## النمط 02: نوافذ التفاصيل مقابل حماية النماذج (Bottom Sheets بعرض الشاشة الكامل)

### المشكلة
1. على الموبايل، وجود هوامش جانبية يضيق مساحة الإدخال ويعطي إحساساً غير متسق مع التطبيقات الحديثة.
2. في نفس الوقت، السماح بالإغلاق بالضغط خارج النافذة أو السحب داخل **نماذج الإدخال (Forms)** قد يُفقد المستخدم البيانات التي كتبها بالخطأ، والحل المريح للإغلاق على الموبايل هو **زر الرجوع (Back Button)** عبر `useBackClose`.

### الحل
كل الـ Bottom Sheets على الموبايل تأخذ **عرض الشاشة الكامل (`inset-x-0`)** مع `overflow-hidden` على الحاوية و`data-vaul-no-drag touch-pan-y overflow-y-auto overscroll-contain` على جسم السكرول، مع فصل سلوك الإغلاق عبر خاصية `kind?: 'details' | 'form'`:
- **`kind="details"`** (افتراضي في `ResponsiveOverlay` — لنوافذ المعاينة، التفاصيل، الفلاتر، الاختصارات):
  - السماح بالضغط على الـ Backdrop العلوي أو السحب للأسفل (`dismissible={true}`) **+ زر الرجوع** عبر `useBackClose`.
- **`kind="form"`** (افتراضي في `HomeModal` — لنماذج الإضافة والتعديل والاستلام ونوافذ التأكيد الحساسة):
  - منع الإغلاق بالضغط خارج النافذة (`onPointerDownOutside` / `onInteractOutside` → `preventDefault()`، و`dismissible={false}`) لحماية بيانات المستخدم.
  - الإغلاق يتم عبر أزرار **إلغاء / X / حفظ** أو **زر الرجوع** عبر `useBackClose`.

### الملفات المطبّق فيها
- [`src/components/ui/drawer.tsx`](../../src/components/ui/drawer.tsx) (`variant?: 'details' | 'form'`)
- [`src/components/ui/ResponsiveOverlay.tsx`](../../src/components/ui/ResponsiveOverlay.tsx) (`kind?: 'details' | 'form'`، و `ConfirmOverlay` يستخدم `kind="form"`)
- [`src/features/home/components/HomeModal.tsx`](../../src/features/home/components/HomeModal.tsx) (`kind?: 'details' | 'form'`, افتراضي `'form'`)
- **التفاصيل والفلاتر (`details` + هوامش جانبية 14px):**
  - [`src/features/home/recipes/RecipeLibrary.tsx`](../../src/features/home/recipes/RecipeLibrary.tsx) (تفاصيل الوصفة يتحول لـ Bottom Sheet بهوامش جانبية على الموبايل + شيت الفلاتر)
  - [`src/features/home/inventory/InventoryLibrary.tsx`](../../src/features/home/inventory/InventoryLibrary.tsx) (تفاصيل الصنف + شيت الفلاتر)
  - [`src/features/home/shopping/ShoppingView.tsx`](../../src/features/home/shopping/ShoppingView.tsx) (تفاصيل الصنف + شيت الفلاتر)
  - [`src/features/home/components/KeyboardShortcutsModal.tsx`](../../src/features/home/components/KeyboardShortcutsModal.tsx)
  - [`src/features/home/sharing/NotificationCenterPopover.tsx`](../../src/features/home/sharing/NotificationCenterPopover.tsx) (موبايل)
  - [`src/features/home/HomeSpace.tsx`](../../src/features/home/HomeSpace.tsx) (قائمة الـ Hub السفلية `+`)
- **النماذج (`form` + حماية ضد الإغلاق العرضي):**
  - [`src/features/home/shopping/ShoppingView.tsx`](../../src/features/home/shopping/ShoppingView.tsx) (نموذج إضافة صنف للمشتريات)
  - [`src/features/home/shopping/ShoppingReceiveModal.tsx`](../../src/features/home/shopping/ShoppingReceiveModal.tsx)
  - [`src/features/home/inventory/InventoryDialog.tsx`](../../src/features/home/inventory/InventoryDialog.tsx)
  - [`src/features/home/inventory/InventoryBulkDialog.tsx`](../../src/features/home/inventory/InventoryBulkDialog.tsx)
  - `RecipeDialog` و `QuickShareModal` (تستفيد تلقائياً من افتراضي `HomeModal` = `'form'`)

### كيفية إعادة الاستخدام في مساحة أخرى
```tsx
// نافذة تفاصيل أو فلاتر:
<ResponsiveOverlay open={open} onOpenChange={setOpen} kind="details" title="التفاصيل">
  ...
</ResponsiveOverlay>

// نافذة نموذج إدخال:
<ResponsiveOverlay open={open} onOpenChange={setOpen} kind="form" title="إضافة عنصر">
  ...
</ResponsiveOverlay>
```

---

## النمط 03: شريط البحث السريع العائم على الموبايل (Quick Search Floating Bar)

### المشاكل
1. أيقونة الفلاتر (`SlidersHorizontal`) لم تكن ظاهرة قبل فتح البحث، فكان المستخدم يضطر لفتح البحث أولاً للوصول للفلاتر.
2. كانت هناك طبقة مظللة وضبابية (`Backdrop / Mask`) تغطي الشاشة خلف شريط البحث وتحجب النتائج أثناء الكتابة.
3. عند التمرير للأسفل ثم فتح البحث والكتابة، تظل الشاشة في منتصف/أسفل القائمة فلا يرى المستخدم النتائج الأولى المفلترة.
4. زر `X` كان ملتبساً بين مسح النص وبين إغلاق شريط البحث كله.

### الحل (في [`src/features/home/HomeSpace.tsx`](../../src/features/home/HomeSpace.tsx))
1. **إظهار أيقونة الفلاتر افتراضياً:** داخل الزر المطوي (Collapsed Pill) يظهر فاصل عمودي رفيع ثم زر الفلاتر مباشرةً مع شارة عدد الفلاتر النشطة (`routeFilterCount`) لفتح الفلاتر بنقرة واحدة بدون فتح البحث.
2. **إزالة الـ Backdrop / Mask بالكامل:** حذف طبقة `floating-search-backdrop` ليظل محتوى القائمة والنتائج واضحاً بالكامل أثناء الكتابة والتمرير.
3. **العودة التلقائية لأعلى القائمة أثناء الكتابة:** عند إدخال نص في البحث (`next.length > 0`) مع وجود `window.scrollY > 40`، يُستدعى `window.scrollTo({ top: 0, behavior: 'smooth' })` لإظهار النتائج المفلترة من البداية.
4. **فصل زر المسح عن زر الإغلاق:**
   - **زر مسح النص (Clear):** داخل حقل الإدخال باستخدام أيقونة `CircleX` لمسح النص فقط وإبقاء التركيز داخل الحقل.
   - **زر إغلاق الشريط (Close):** زر دائري منفصل **خارج** حقل الإدخال بأيقونة `X` لإغلاق شريط البحث بالكامل (بديل صريح وواضح عن الـ Mask).
5. **دعم زر الرجوع:** ربط `useBackClose(searchPillExpanded, closeSearchPill)` لإغلاق الشريط الموسّع عند ضغط زر الرجوع على الموبايل.

### قائمة فحص عند التطبيق في مساحة أخرى
- [ ] زر الفلاتر ظاهر في الحالة المطوية قبل فتح البحث.
- [ ] لا توجد طبقة `backdrop` / `mask` مظللة خلف شريط البحث العائم.
- [ ] الكتابة تعمل `scrollTo({ top: 0, behavior: 'smooth' })` عند الحاجة.
- [ ] زر المسح (`CircleX`) داخل الـ Input وزر الإغلاق (`X`) منفصل خارجه.
- [ ] الشريط الموسّع مرتبط بـ `useBackClose`.

---

## ملاحظات إضافية / تحديثات قادمة
أضف أي ملاحظات UX جديدة بنفس القالب: **(المشكلة ← السبب الجذري ← الحل ← الملفات ← طريقة إعادة الاستخدام)** وحدث جدول المتابعة في الأعلى.
