# دليل أنماط تجربة المستخدم (UX Patterns Playbook)

مرجع حي يوثّق **المشاكل التي واجهناها في الموبايل وكيف حللناها** حتى نعيد استخدام نفس الحلول والأنماط في باقي مساحات تطبيق **أفق | Ofoq** بنفس الجودة والاتساق.

> **قاعدة الاستخدام:** قبل بناء أي `Modal` أو `Bottom Sheet` أو `Quick Search` في مساحة جديدة، راجع الجدول أدناه واستخدم الـ hooks والمكوّنات المشتركة الجاهزة بدل إعادة التنفيذ من الصفر.

---

## جدول متابعة التطبيق عبر المساحات

| # | النمط (Pattern) | المكوّن / الـ Hook المشترك | المنزل (`home`) | العبادات (`worship`) | الصحة (`health`) | العمل (`work`) | الخطط (`plans`) |
| :-: | :--- | :--- | :-: | :-: | :-: | :-: | :-: |
| 01 | **استهلاك زر الرجوع للـ Overlays** | [`useBackClose`](../../src/hooks/useBackClose.ts) | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ✅ مطبّق |
| 02 | **تفريق نوافذ التفاصيل عن النماذج (هوامش + حماية الإدخال)** | `kind="details"` / `kind="form"` في [`ResponsiveOverlay`](../../src/components/ui/ResponsiveOverlay.tsx) و [`HomeModal`](../../src/features/home/components/HomeModal.tsx) | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ✅ مطبّق |
| 03 | **شريط البحث السريع العائم على الموبايل** | نمط `floating-search-pill` في [`HomeSpace.tsx`](../../src/features/home/HomeSpace.tsx) و [`PlansSpace.tsx`](../../src/features/plans/PlansSpace.tsx) | ✅ مطبّق | ⏳ حسب الحاجة | ⏳ حسب الحاجة | ⏳ حسب الحاجة | ✅ مطبّق |
| 04 | **نموذج الإدخال التدرّجي بالنوافذ الفرعية (ClickUp Sub-Sheets)** | [`form-primitives.tsx`](../../src/components/ui/form-primitives.tsx) و `HomeFocusSection` / `HomeSectionLauncher` / `useFormFocusSection` في [`HomeFormPrimitives.tsx`](../../src/features/home/components/HomeFormPrimitives.tsx) | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ✅ مطبّق |
| 05 | **المدخلات الذكية الموحّدة والاقتراح السياقي للوحدات** | `FormSelectPicker` في [`form-primitives.tsx`](../../src/components/ui/form-primitives.tsx) و `HomeSelectPicker` / `QuantityUnitField` / `suggestUnitsForItem` في [`HomeFormPrimitives.tsx`](../../src/features/home/components/HomeFormPrimitives.tsx) و [`homePreferences.ts`](../../src/features/home/homePreferences.ts) | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ✅ مطبّق |
| 06 | **توافق لوحة المفاتيح، منع الاهتزاز، والتركيز الذكي** | [`useVisualViewport.ts`](../../src/hooks/useVisualViewport.ts) + `viewport` في `index.html` و `shells/*.html` | ✅ عام | ✅ عام | ✅ عام | ✅ عام | ✅ عام |
| 07 | **إصلاح التمرير العمودي داخل نماذج Flexbox** | `[&>*]:shrink-0` و `shrink-0` على الكروت ذات `overflow-hidden` | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ✅ مطبّق |
| 08 | **نوافذ التأكيد الموحّدة وحماية التعديلات غير المحفوظة** | [`ConfirmOverlay`](../../src/components/ui/ResponsiveOverlay.tsx) (`tone="danger" \| "warning" \| "primary"`) | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ✅ مطبّق |
| 09 | **الإشعارات عالية التباين (داكن وفاتح)** | [`sonner.tsx`](../../src/components/ui/sonner.tsx) + `.ant-message` في [`index.css`](../../src/index.css) | ✅ عام | ✅ عام | ✅ عام | ✅ عام | ✅ عام |
| 10 | **إخفاء تلميحات اختصارات لوحة المفاتيح على الموبايل** | `hidden md:inline` / `hidden md:flex` + placeholders نظيفة | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ✅ مطبّق |
| 11 | **التخصيص المرن والإضافة الفورية بدون تضخم الإعدادات** | `CreatableChipPicker` / `HomeSelectPicker` / [`HomeCustomizeSheet.tsx`](../../src/features/home/components/HomeCustomizeSheet.tsx) | ✅ مطبّق | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً | ⏳ لاحقاً |
| 12 | **الوسائط السياقية وصياغة الرسائل العربية الواضحة** | القسم العلوي في [`RecipeDialog.tsx`](../../src/features/home/recipes/RecipeDialog.tsx) | ✅ مطبّق | ⏳ حسب الحاجة | ⏳ حسب الحاجة | ⏳ حسب الحاجة | ⏳ حسب الحاجة |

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

## النمط 04: نموذج الإدخال التدرّجي بالنوافذ الفرعية (ClickUp Sub-Sheets)

### المشكلة
1. وجود صندوق واحد باسم `تفاصيل إضافية (اختياري)` يخفي حقولاً مختلفة وغير مترابطة يجعل المستخدم يبحث عن كل حقل بدون وضوح.
2. فتح جميع الأقسام أو توسيع البطاقات في نفس مكان الفورم (Inline Expansion) على الموبايل يسبب زحمة بصرية وتمرير طويل يقلل السلاسة مقارنة بتجربة **ClickUp**.

### السبب الجذري
جمع الإدخال الأساسي والتفاصيل الفرعية في مسار رأسي واحد طويل بدون فصل بين **شاشة النظرة السريعة (Overview Sheet)** و**شاشة تعديل القسم (Focused Sub-Sheet)**.

### الحل
تحويل كل مجموعة حقول مترابطة إلى **صف ملخص نظيف** داخل الفورم الرئيسي يفتح **نافذة فرعية مستقلة (`Radix Dialog`)** عند الضغط عليه:
1. **الفورم الرئيسي هادئ ومختصر:** العنوان المطلوب فقط في الأعلى + صفوف ملخص من سطر واحد (`HomeFocusSection` مطوية افتراضياً عبر `useFormFocusSection(null)`) + شريط أزرار متقطعة **`+`** (`HomeSectionLauncher`) للأقسام الاختيارية المغلقة.
2. **عرض القيم كملخص فوري (`HomeSummaryPill`):** كل صف يعرض القيم المُدخلة داخل شارات دلالية (`neutral` / `primary` / `warning` / `danger` / `success`).
3. **النافذة الفرعية المستقلة:** `Bottom Sheet` بعرض الشاشة الكامل على الموبايل (`z-[120]`) و`Dialog` مدمج في المنتصف على الديسكتوب (`max-w-md` أو `max-w-lg` للشاشات ذات العمودين)، برأس واضح وزر `×`، ودعم `useBackClose` لإغلاق النافذة الفرعية فقط.
4. **فوتر واضح داخل النافذة الفرعية:** زرَي **`مسح`** و**`تم`** عند وجود قيمة، أو زر **`تم`** بعرض كامل عندما يكون القسم فارغاً.
5. **العودة التلقائية لشريط `+`:** إذا فتح المستخدم قسماً اختيارياً ولم يكتب فيه شيئاً ثم أغلقه، لا يترك صفاً فارغاً خلفه بل يعود تلقائياً لشريط **`+`**.

### الملفات المطبّق فيها
- [`src/features/home/components/HomeFormPrimitives.tsx`](../../src/features/home/components/HomeFormPrimitives.tsx) (`useFormFocusSection`, `HomeFocusSection`, `HomeSummaryPill`, `HomeSectionLauncher`)
- الفورمز الـ 8 في مساحة المنزل: `InventoryDialog`, `RecipeDialog`, `ShoppingReceiveModal`, `ShoppingView`, `HomeTaskModal`, `HomeRoutineModal`, `HomeMaintenanceModal`, `HomeProjectModal`.

### كيفية إعادة الاستخدام في مساحة أخرى
```tsx
const focus = useFormFocusSection<'schedule' | 'notes'>(null);
const hasSchedule = Boolean(dueDate);
const showSchedule = hasSchedule || focus.activeSection === 'schedule';

{showSchedule && (
  <HomeFocusSection
    title="الموعد والمدة"
    icon={<Calendar />}
    open={focus.isOpen('schedule')}
    onOpen={() => focus.openSection('schedule')}
    onDone={() => focus.closeSection('schedule')}
    onClear={() => setDueDate('')}
    isEmptyOptional={!hasSchedule}
    summary={dueDate ? <HomeSummaryPill tone="primary">{dueDate}</HomeSummaryPill> : undefined}
  >
    {/* حقول القسم */}
  </HomeFocusSection>
)}
```

---

## النمط 05: المدخلات الذكية الموحّدة والاقتراح السياقي للوحدات

### المشكلة
1. استخدام قوائم `<select>` الخام يكسر هوية التطبيق ويصعب لمسه على الموبايل.
2. عرض كل الوحدات الممكنة (كيلو، جرام، فص، رشة، كرتونة، شريط…) دفعة واحدة يربك المستخدم عند إدخال صنف معروف مثل **بيض** أو **لبن** أو **ثوم**.
3. تشتت شكل حقول الكميات، الأوقات، المدد، الأسعار، والأولويات بين نموذج وآخر.

### السبب الجذري
غياب طبقة مكوّنات إدخال موحّدة ومرتبطة بسياق الصنف ونوع الاستخدام (`recipe` مقابل `pantry`).

### الحل
1. **منع `<select>` الخام تماماً:** استبداله بمكوّن **`HomeSelectPicker`** المبني على `Radix` (`Bottom Sheet` على الموبايل و`Popover` على الديسكتوب بطبقة `z-[var(--z-popover)]` = `130` لتطفو فوق النوافذ الفرعية `120`) مع دعم إضافة خيار جديد مباشرة.
2. **توحيد حقول الإدخال داخل [`HomeFormPrimitives.tsx`](../../src/features/home/components/HomeFormPrimitives.tsx):**
   - `QuantityUnitField` (كبسولة عداد +/- مع شرائح أرقام ديناميكية حسب الوحدة)
   - `StepperPresetField` (للأفراد، حد التنبيه، حد الكفاية)
   - `DurationPickerField` (للمدد في المهام والوصفات)
   - `CurrencyField` (للأسعار والتكاليف)
   - `HomeSegmentedControl` (للأولوية، الحالة، التكرار، خطوة الزيادة)
   - `HomeTogglePill` / `HomeToggleCard` (للاختيارات الثنائية الواضحة)
   - `SmartTimeField` (اختيار وقت سريع + حقل وقت)
   - `CreatableChipPicker` (اختيار مفرد/متعدد مع إضافة فورية)
   - [`DatePicker`](../../src/components/ui/date-picker.tsx) (تاريخ عربي مع اختصارات `expiry` / `schedule`)
3. **الاقتراح الذكي للوحدات (`suggestUnitsForItem`):** تطبيع النص العربي ومطابقة 11 مجموعة شائعة (بيض، سوائل وألبان، ثوم/زنجبيل، بهارات، ورقيات، لحوم/أسماك، حبوب وبقوليات، خضار وفواكه، أجبان، مخبوزات، منظفات وأدوية) لعرض الوحدات المناسبة للسياق أولاً (`recipe` للوصفات و`pantry` للخزين والمشتريات)، وطيّ الباقي خلف زر **`+ باقي الوحدات`** / **`كل الوحدات`**.

### الملفات المطبّق فيها
- [`src/features/home/homePreferences.ts`](../../src/features/home/homePreferences.ts) (`suggestUnitsForItem`)
- [`src/features/home/components/HomeFormPrimitives.tsx`](../../src/features/home/components/HomeFormPrimitives.tsx) (`HomeSelectPicker`, `QuantityUnitField`, وباقي المكوّنات)
- [`src/features/home/recipes/RecipeDialog.tsx`](../../src/features/home/recipes/RecipeDialog.tsx)، [`InventoryDialog.tsx`](../../src/features/home/inventory/InventoryDialog.tsx)، [`ShoppingView.tsx`](../../src/features/home/shopping/ShoppingView.tsx)، [`ShoppingReceiveModal.tsx`](../../src/features/home/shopping/ShoppingReceiveModal.tsx)، [`HomeCustomizeSheet.tsx`](../../src/features/home/components/HomeCustomizeSheet.tsx)

---

## النمط 06: توافق لوحة المفاتيح على الموبايل، منع الاهتزاز، والتركيز الذكي

### المشكلة
1. عند فتح الكيبورد داخل Bottom Sheet كانت الحقول تختفي تحته أو يظهر فراغ أبيض كبير أسفل الشاشة.
2. عند فتح نافذة متعددة الحقول (مثل المكونات) أو تعديل سجل موجود، كان الكيبورد يفتح قسراً على أول حقل.
3. وجود `transition-[bottom,max-height]` ومؤقتات تمرير متعددة سبب **اهتزازاً (Jitter/Bounce)** فوق وتحت أثناء فتح الكيبورد.
4. عند اختيار المكون الثاني في وضع التعديل كان المكون الأول يظل هو الظاهر أعلى الشاشة.

### السبب الجذري
- عدم ضبط `interactive-widget=resizes-content` في `<meta name="viewport">`.
- تعارض `vaul`'s `repositionInputs` و`CSS transitions` مع أنيميشن الكيبورد الأصلي في النظام.
- إطلاق أكثر من `scrollTo` بتوقيتات متنافسة أثناء تغيّر `visualViewport`.

### الحل
1. **Viewport:** إضافة `viewport-fit=cover, interactive-widget=resizes-content` في [`index.html`](../../index.html) وجميع ملفات `shells/*.html`.
2. **Hook موحّد [`src/hooks/useVisualViewport.ts`](../../src/hooks/useVisualViewport.ts):**
   - `useVisualViewport(enabled)` (RAF-throttled) لحساب `keyboardInset`, `viewportHeight`, `isKeyboardOpen`.
   - `blurActiveElement()` لإغلاق الكيبورد بسلاسة قبل إغلاق أي نافذة.
   - `scrollFocusedFieldIntoView(container, behavior)` لتمرير **حاوية النافذة فقط** وإظهار `[data-focus-card]` النشط في القمة.
3. **قواعد السلاسة (Frame-Locked 1:1):**
   - **منع `transition-[bottom,max-height]` و`transition-[padding-bottom]`** على النوافذ المتأثرة بالكيبورد.
   - تعطيل `repositionInputs={false}` في Vaul `<Drawer>` داخل [`ResponsiveOverlay.tsx`](../../src/components/ui/ResponsiveOverlay.tsx).
   - **مساران غير متنافسَين للتمرير:** عند تغيّر `viewportHeight` نستخدم `debounce` واحد (`120ms`, `behavior: 'auto'`). وعند التنقل بين حقول والكيبورد مفتوح مسبقاً نستخدم `requestAnimationFrame` واحد (`behavior: 'smooth'`).
   - إزالة الـ bottom safe-area padding أثناء فتح الكيبورد (`pb-0` / `pb-2`) ليطفو الفوتر ملاصقاً للكيبورد.
4. **التركيز الذكي (Smart Auto-Focus):**
   - في `HomeFocusSection`: فتح الكيبورد تلقائياً **فقط إذا كان بالنافذة حقل إدخال واحد**.
   - في `HomeModal`: التركيز تلقائياً فقط إذا كان أول حقل فارغاً (`!field.value.trim()`).
   - استخدام `autoFocus={!original}` في التعديل و`autoFocus={creating}` في الإضافة.
5. **شريط إجراء ثابت (`<footer>`):** وضع أزرار الحفظ/الإلغاء خارج الجسم القابل للتمرير (مرتبطة بـ `form="..."`) لتبقى ظاهرة دائماً فوق الكيبورد مثل ClickUp، مع زر صغير لإخفاء الكيبورد فقط (`ChevronDown` → `blurActiveElement`) داخل النوافذ الفرعية.

### الملفات المطبّق فيها
- [`index.html`](../../index.html) و `shells/*.html` (7 ملفات)
- [`src/hooks/useVisualViewport.ts`](../../src/hooks/useVisualViewport.ts)
- [`src/components/ui/drawer.tsx`](../../src/components/ui/drawer.tsx) و [`ResponsiveOverlay.tsx`](../../src/components/ui/ResponsiveOverlay.tsx)
- [`src/features/home/components/HomeModal.tsx`](../../src/features/home/components/HomeModal.tsx) و [`HomeFormPrimitives.tsx`](../../src/features/home/components/HomeFormPrimitives.tsx)
- `HomeTaskModal`, `HomeRoutineModal`, `HomeMaintenanceModal`, `HomeProjectModal`, `InventoryDialog`, `RecipeDialog`

---

## النمط 07: إصلاح التمرير العمودي داخل نماذج Flexbox

### المشكلة
عند فتح بعض الفورمز الطويلة أو الكروت القابلة للطي، لم يكن السكرول العمودي يعمل وكانت الحقول تُقص من الأسفل.

### السبب الجذري
داخل حاوية `flex flex-col overflow-y-auto`، أي ابن مباشر يحمل `overflow-hidden` و`flex-shrink: 1` الافتراضي يسمح للمتصفح بتقليص ارتفاعه وقص محتواه بدلاً من تفعيل شريط التمرير للأب.

### الحل
إضافة **`[&>*]:shrink-0`** على كل `<form>` أو حاوية `flex-col` قابلة للتمرير، و**`shrink-0`** على الكروت الداخلية التي تحتوي `overflow-hidden`.

### قاعدة إعادة الاستخدام
```tsx
<form className="flex flex-col gap-4 [&>*]:shrink-0">
  <div className="shrink-0 overflow-hidden rounded-2xl ...">...</div>
</form>
```

---

## النمط 08: نوافذ التأكيد الموحّدة وحماية التعديلات غير المحفوظة

### المشكلة
1. الضغط على `X` أو زر الرجوع أثناء وجود بيانات غير محفوظة لم يكن يُظهر تنبيهاً واضحاً وموحداً في كل الفورمز.
2. الشكل القديم لـ `ConfirmOverlay` (عنوان + محتوى `sr-only`) كان بدائياً وغير متناسق مع هوية التطبيق.

### الحل
1. إعادة تصميم [`ConfirmOverlay`](../../src/components/ui/ResponsiveOverlay.tsx) بنافذة أنيقة: `Bottom Sheet` بعرض الشاشة الكامل على الموبايل و`Dialog` مدمج في المنتصف (`max-w-sm`) على الديسكتوب، مع:
   - خاصية **`tone?: 'danger' | 'warning' | 'primary'`** و`icon` اختياري.
   - أيقونة وسطية داخل هالة لونية ناعمة وحركة دخول خفيفة (`framer-motion`).
   - زران متوازيان (`grid-cols-2`) بارتفاع `h-11`، وحماية من الإغلاق العرضي بالضغط خارج النافذة ودعم `useBackClose`.
2. تتبّع `dirty` وتوجيه كل مسارات الإغلاق (`X`، `إلغاء`، زر الرجوع) عبر **`requestClose()`** لإظهار `<ConfirmOverlay tone="warning" ... />` قبل تجاهل التعديلات.

### الملفات المطبّق فيها
- [`src/components/ui/ResponsiveOverlay.tsx`](../../src/components/ui/ResponsiveOverlay.tsx) (`ConfirmOverlay`)
- `RecipeDialog`, `InventoryDialog`, `ShoppingView` (شيت إضافة صنف), `HomeTaskModal`, `HomeRoutineModal`, `HomeMaintenanceModal`, `HomeProjectModal`.

---

## النمط 09: الإشعارات عالية التباين (Dark & Light Modes)

### المشكلة
في الوضع الداكن، كانت رسائل النجاح والتحديث تظهر أحياناً بخلفية كحلية داكنة ونص أخضر باهت يصعب ملاحظته، مع اختلاف واضح بين شكل `toast.*` (Sonner) و`message.*` (Ant Design).

### السبب الجذري
تفعيل `richColors` في Sonner مع ألوان الوضع الداكن الافتراضية، وعدم وجود تنسيق موحّد لـ `.ant-message-notice-content`.

### الحل
1. في [`src/components/ui/sonner.tsx`](../../src/components/ui/sonner.tsx): إزالة `richColors`، ضبط `dir="rtl"` و`position="top-center"` و`duration={3200}` و`closeButton`، واستخدام خلفية `var(--bg-surface-elevated)` مع نص `var(--text-primary)`، وإطار جانبي دلالي **`border-s-4`**، وأيقونات `lucide-react` داخل شارات ملونة ناعمة.
2. في [`src/index.css`](../../src/index.css): تطبيق نفس القيم والألوان على `.ant-message-notice-content` وحالات `success / error / warning / info` لضمان تطابق كامل بين النظامين في الوضعين الداكن والفاتح.

---

## النمط 10: إخفاء تلميحات اختصارات لوحة المفاتيح على الموبايل

### المشكلة
ظهور نصوص مثل `Ctrl + Enter للحفظ` و`Ctrl+V` و`Esc` و`واضغط Enter… (/)` على شاشات الموبايل اللمسية حيث لا توجد لوحة مفاتيح فعلية.

### الحل
- إخفاء جميع شارات وأيقونات الاختصارات على الموبايل باستخدام **`hidden md:inline`** / **`hidden md:block`** / **`hidden md:flex`** (بدلاً من `sm:` لضمان إخفائها تحت `768px`).
- تنظيف جميع الـ placeholders من عبارات `واضغط Enter` و`(/)`.

### الملفات المطبّق فيها
- [`RecipeDialog.tsx`](../../src/features/home/recipes/RecipeDialog.tsx)، [`HomeCommandPalette.tsx`](../../src/features/home/HomeCommandPalette.tsx)، [`HomeOverview.tsx`](../../src/features/home/HomeOverview.tsx)، [`HomeTasksView.tsx`](../../src/features/home/tasks/HomeTasksView.tsx)، [`HomeProjectModal.tsx`](../../src/features/home/projects/HomeProjectModal.tsx).

---

## النمط 11: التخصيص المرن والإضافة الفورية بدون تضخم الإعدادات

### المشكلة
المستخدم قد يحتاج لإضافة وحدة/مكان/جهة/تصنيف/وجبة جديدة بسرعة، أو تغيير ترتيب أقسام الرئيسية، دون تكديس عشرات الخيارات داخل شاشة إعدادات معقدة (**Preference Bloat**).

### الحل
1. **إضافة فورية في مكان الاستخدام (Inline Creation):** داخل `CreatableChipPicker` و`HomeSelectPicker` بحيث يضيف المستخدم العنصر الجديد أثناء الإدخال نفسه دون مغادرة الفورم.
2. **شيت تخصيص مركّز ([`HomeCustomizeSheet.tsx`](../../src/features/home/components/HomeCustomizeSheet.tsx)):** مخصص فقط للأشياء البنيوية الدائمة (الوجبات مع باقات نمط البيت مثل رمضان، القوائم، ترتيب أقسام الرئيسية `overviewWidgetOrder`، والافتراضيات الذكية).
3. **تجنّب إعدادات السلوك الجزئية:** مثل إعداد لطي/فتح بطاقات الفورم — الأفضل اعتماد افتراضي ذكي (مثل النوافذ الفرعية) بدلاً من نقل القرار للمستخدم.

---

## النمط 12: الوسائط السياقية وصياغة الرسائل العربية الواضحة

### المشكلة
1. إخفاء قسم صورة/فيديو الوصفة أسفل الفورم كان يباعد بين العنوان والرابط عند اللصق.
2. رسائل حالة الوسائط كانت مربكة مثل *"الرابط محفوظ"* (توحي أن الوصفة نفسها حُفظت) أو تعرض تفاصيل تقنية مثل `(${sizeKb} KB)`.

### الحل
1. **تجميع سياقي في الأعلى:** وضع الوسائط مباشرة تحت حقل العنوان:
   - عند وجود صورة: بطاقة غلاف أنيقة مع شارة المصدر وزرَي **تغيير الصورة** و**إزالة**.
   - عند عدم وجود وسائط: شريط سريع من زرين (**لصق رابط فيديو** / **إضافة صورة**).
   - إخفاء حقل **رابط صورة مباشر** خلف زر تبديل ثانوي لا يظهر إلا عند الحاجة.
2. **صياغة عربية بشرية واضحة:** استبدال المصطلحات التقنية أو الملتبسة برسائل صريحة تصف ما حدث وما يمكن فعله تالياً (مثل: `تم قبول الرابط — البوست خاص، يمكنك رفع صورة يدوياً أو المتابعة بدونه`، و`تم رفع الصورة بنجاح ✓`).

---

## قائمة التحقق السريعة قبل تسليم أي فورم أو شاشة جديدة (Pre-Flight Checklist)

- [ ] لا توجد `<select>` خام — استخدام `HomeSelectPicker` أو `HomeSegmentedControl` أو `CreatableChipPicker`.
- [ ] لا توجد `Modal`/`Drawer` يدوية — استخدام `ResponsiveOverlay` أو `HomeModal` مع `kind="details" | "form"`.
- [ ] كل نافذة فرعية/مخصصة مربوطة بـ `useBackClose` وتستخدم `blurActiveElement()` عند الإغلاق.
- [ ] كل `<form>` أو حاوية قابلة للتمرير تحمل `[&>*]:shrink-0`، وكل كارت `overflow-hidden` يحمل `shrink-0`.
- [ ] أزرار الحفظ/الإلغاء داخل `<footer>` ثابت يطفو فوق الكيبورد دون فراغ سفلي.
- [ ] عدم وضع `transition-[bottom,max-height]` على أي نافذة تتبع `useVisualViewport`.
- [ ] تفعيل `autoFocus` فقط عند إضافة سجل جديد فارغ أو داخل نافذة فرعية بحقل إدخال واحد، مع وسم الكروت المتكررة بـ `data-focus-card`.
- [ ] ربط مسارات الإغلاق (`X`، `إلغاء`، الرجوع) بـ `dirty` + `ConfirmOverlay` (`tone="warning"` للتجاهل و`tone="danger"` للحذف).
- [ ] إخفاء جميع تلميحات اختصارات لوحة المفاتيح على الموبايل (`hidden md:inline` / `hidden md:flex`) وتنظيف الـ placeholders.
- [ ] تمرير `itemName` لحقول الكمية/الوحدة لتفعيل الاقتراح الذكي للوحدات (`suggestUnitsForItem`).
- [ ] التحقق من وضوح الرسائل العربية وتباين `toast` / `message` في الوضعين الداكن والفاتح.

---

## ملاحظات إضافية / تحديثات قادمة
أضف أي ملاحظات UX جديدة بنفس القالب: **(المشكلة ← السبب الجذري ← الحل ← الملفات ← طريقة إعادة الاستخدام)** وحدث جدول المتابعة في الأعلى.
