# Kitchen & Home Space — Designer Reference Bundle

Total files: 39

## Table of Contents
1. `docs/architecture/spaces/home.md`
2. `src/features/home/HomeSpace.tsx`
3. `src/features/home/HomeOverview.tsx`
4. `src/features/home/components/KitchenHeader.tsx`
5. `src/features/home/HomeUIProvider.tsx`
6. `src/features/home/homeTheme.ts`
7. `src/features/home/home.tokens.css`
8. `src/features/home/home.css`
9. `src/features/home/components/HomeButton.tsx`
10. `src/features/home/components/HomeInputs.tsx`
11. `src/features/home/components/HomeLayouts.tsx`
12. `src/features/home/HomeSection.tsx`
13. `src/features/home/components/HomeModal.tsx`
14. `src/features/home/HomeConfirm.tsx`
15. `src/features/home/HomeWorkflowDialog.tsx`
16. `src/features/home/HomeSelect.tsx`
17. `src/features/home/components/HomeCompletion.tsx`
18. `src/features/home/components/QuickInlineAdd.tsx`
19. `src/features/home/components/KeyboardShortcutsModal.tsx`
20. `src/features/home/recipes/RecipeLibrary.tsx`
21. `src/features/home/recipes/RecipeDialog.tsx`
22. `src/features/home/recipes/recipes.css`
23. `src/features/home/recipes/recipeModel.ts`
24. `src/features/home/recipes/recipeRepository.ts`
25. `src/features/home/inventory/InventoryLibrary.tsx`
26. `src/features/home/inventory/InventoryTable.tsx`
27. `src/features/home/inventory/InventoryItemUI.tsx`
28. `src/features/home/inventory/InventoryDialog.tsx`
29. `src/features/home/inventory/InventoryBulkDialog.tsx`
30. `src/features/home/inventory/PantryReview.tsx`
31. `src/features/home/inventory/inventory.css`
32. `src/features/home/inventory/inventoryModel.ts`
33. `src/features/home/inventory/inventoryPresentation.ts`
34. `src/features/home/inventory/inventoryImport.ts`
35. `src/features/home/inventory/inventoryRepository.ts`
36. `src/features/home/shopping/ShoppingView.tsx`
37. `src/features/home/shopping/ShoppingReceiveModal.tsx`
38. `src/features/home/shopping/shoppingModel.ts`
39. `src/features/home/shopping/shoppingRepository.ts`

---

## File: `docs/architecture/spaces/home.md`

```markdown
# مساحة المنزل والأسرة

## الموجود فعليًا

### المخزون والجرد — منفذ

المسار `/home/inventory` داخل المطبخ بجانب الوصفات، مع مدخل مباشر من الرئيسية. يدعم البحث والمكان والتصنيف وفلاتر «استخدم أولًا / صلاحية قريبة أو متجاوزة / قليل / نفد». لا يخمّن تاريخ صلاحية ولا يعتبر الكمية المجهولة صفرًا.

الإدخال: صنف منفرد؛ دفعة منظمة؛ نص سريع؛ لصق خلايا Excel (بالعناوين لدعم اختلاف ترتيب الأعمدة، أو بالترتيب الموضح)؛ ورفع XLSX/CSV/TSV. مكتبة read-excel-file مثبتة بإصدار محدد وتحمّل عند اختيار XLSX؛ الورقة الأولى فقط وحد ٢ ميجابايت و٥٠٠ صف. المعاينة قبل التأكيد، ولا تُكتب البيانات أثناء القراءة. لصق جدول متعدد الخلايا في خانة الإدخال ينقله إلى صفوف منظمة.

الجرد يستبدل الموجود، والمشتريات تضيف كمية بوحدة مطابقة إلى كمية سابقة معروفة. اختلاف المكان أو الصلاحية يحتاج دفعة مستقلة. الجرد الجزئي لا يغيّر الغائب. الجرد الكامل لمكان واحد يعرض الغائب ويتطلب تأكيد اعتباره نافدًا. الحفظ الدفعي المحلي معاملة واحدة؛ إذا تغير أصل أحد الصفوف أثناء المعاينة يتوقف الحفظ كله. انتقال الصفوف للسحابة مستقل لكل سجل وقد يحتاج مراجعة تعارضات.

تاريخ آخر جرد منفصل عن آخر تعديل. سجل history داخل نفس الصنف ينتقل مع كمية الصنف في نفس عملية CAS؛ يحفظ قبل/بعد ونوع العملية والوحدة والفرق. الفرق «تغير مسجل» وليس استهلاكًا فعليًا مع مشتريات وهدر غير مسجلين. السجل شخصي قابل للاستيراد والتصحيح، وليس سجل تدقيق غير قابل للتعديل. حذف الصنف يحذف تاريخه النشط؛ تسجيل النفاد يحتفظ بالتاريخ. الإضافة للمشتريات إجراء صريح ولا يُضاف مخزون تلقائيًا عند إكمال الشراء.

Dexie v10 يضيف inventoryItems، وJSON v3 يضم الآن 14 جدولًا محمولًا. Supabase `inventory_items`: id text PK؛ user_id UUID FK إلى Auth مع cascade؛ name/category/location/unit/state/notes/package_unit نصوص؛ quantity/package_size/low_threshold numeric اختيارية؛ approximate/use_first boolean؛ expires_on date اختياري؛ last_counted_at timestamptz اختياري؛ history JSONB؛ created_at/updated_at timestamptz. لكل دفعة مختلفة سجل مستقل؛ لا يوجد قيد UNIQUE للاسم. فهرس (user_id,location). RLS قراءة المالك، وكتابة RPC محمية بالإصدارات فقط، مع قيود الكمية/الحالة والتحقق من history وآثار الحذف.

Migration المطبق: [add_inventory_audits](../../../supabase/migrations/20261101181201_add_inventory_audits.sql). نجح [اختبار Supabase بحسابين](../../../supabase/tests/inventory_integration.sql) مع ROLLBACK، وأكد فحص لاحق عدم بقاء الحسابات. المخطط السحابي الأقدم لا يمنع مزامنة باقي المساحات؛ المخزون يبقى محليًا مع رسالة عدم اكتمال حتى تفعيل جدوله.

واجهة الجرد تستخدم Ant Design (Table/Select/AutoComplete/Segmented/Modal/Card)، مع theme provider يتابع Light/Dark. التفاصيل الاختيارية خلف توسيع الصف؛ وعلى الموبايل بطاقات إدخال. مساحة المنزل ومكتبتها تحملان عند فتح المساحة للحفاظ على خفة بقية التطبيق. الثيم الفاتح يمتد إلى الهيدر وشريط الموبايل السفلي والحقول.

### تصميم وتنقل المنزل — منفذ

المساحة لها layout مستقل، مع تنقل: **الرئيسية، المطبخ، المشتريات، إدارة المنزل**. إدارة المنزل تجمع المهام والروتين المنزلي والصيانة ومشاريع المنزل؛ الروابط القديمة ما زالت تعمل. أُلغي شريط المساحات الفرعي المكرر لهذه المساحة فقط، وتوافق ترتيب السحب بين الأقسام مع التنقل الجديد.

الثيم موحد في القوائم ونوافذ الإضافة: خلفية فحمية دافئة #211D19، كروت #2D2722، نص كريمي #F5EEE5، طوبي #E3A27B للإجراءات وزيتوني للحالات والعناصر المختارة. القيم في home.css، وتنسيق الوصفات في recipes.css. التأثير محصور داخل المنزل ونوافذه، مع تعديل خلفية التطبيق أثناء فتح مسارات المنزل فقط.

الرئيسية تقدم المطبخ أولًا: فلاتر الوجبات وروابط مباشرة للوصفات المحفوظة، ثم معاينة المشتريات والأعمال المستحقة اليوم. لا تعرض وجبات مجدولة أو مخزونًا غير موجودين. الوصفات متاحة مباشرة من تنقل المطبخ، دون بانر وسيط.

المشتريات /home/shopping قائمة مستقلة، بإضافة مباشرة وبحث وفلاتر «لم تُشترَ / تم الشراء / الكل». تستخدم المهام الحالية بعلامات المشتريات للتوافق؛ لا توجد مزامنة تلقائية مع المخزون. المهام العامة لا تكرر المشتريات والروتين والصيانة. القوائم والرئيسية تتحدث عبر Dexie liveQuery بعد التعديل أو المزامنة.

المكونات منظمة باسم وكمية؛ تفاصيل الوصفة الإضافية قابلة للفتح بدل ظهور فورم طويل عند الإضافة. كل نوافذ المنزل تستخدم Radix Dialog مع focus trap وEscape، ولوحة سفلية للموبايل. الحقول بحجم 16px وأهداف لمس لا تقل عن 44px في المدخلات الأساسية.

التحقق: 173 اختبارًا محليًا، TypeScript والبناء/PWA، وlint للملفات المتغيرة. معاينة Chrome headless لم تنتج صورة في البيئة الحالية؛ المراجعة البصرية وتجربة جهاز موبايل فعلي ما زالت مطلوبة. لم يتغير مخطط Supabase في تحديث التصميم.

مكتبة الأكلات `/home/recipes` منفذة: الكل افتراضيًا، وتصنيفات متعددة لنفس الأكلة، وبحث بالاسم وبمكونات متعددة (كل المكونات المطلوبة)، ومفضلة ووسم خفيفة شخصي وفلتر ٣٠ دقيقة وترتيب الاسم/المدة/آخر تعديل. الاسم فقط مطلوب؛ المكونات باسم وكمية اختيارية، وخطوات التحضير والمدة والأفراد والملاحظات وروابط الصورة وYouTube اختيارية. الفيديو يفتح عند الطلب.

Radix Dialog يدير التركيز والإغلاق؛ نافذة للكمبيوتر ولوحة سفلية للموبايل. N للإضافة، / للبحث، Ctrl/Cmd+Enter للحفظ، وEsc للإغلاق مع مراجعة التعديلات غير المحفوظة. الحذف يحتاج تأكيدًا، ونسخة قديمة لا تستبدل تعديلًا أحدث أثناء التحرير.

Dexie schema v9: recipes بمفتاح id وفهارس title/updatedAt/*mealTypes. JSON v3 يشمل recipes ويقبل الملفات القديمة بدونه. Supabase public.recipes مربوط بالإصدارات والتعارضات والحذف؛ كل حساب يقرأ بياناته فقط. **المشاركة بين حسابين، ربط المخزون، وجدول الأسبوع لم يُنفذوا بعد.**

حقول Supabase: id text PK، user_id uuid FK إلى auth.users مع cascade، title text، meal_types text[]، ingredients JSONB من {name, quantity}، steps JSONB نصوص مرتبة، notes/image_url/video_url text، duration_minutes وservings أرقام اختيارية، is_favorite/is_light boolean، created_at/updated_at timestamptz. فهرس (user_id,updated_at). RLS يسمح SELECT للمالك؛ الكتابة عبر sync_apply_mutation فقط، واللقطة عبر sync_read_snapshot. Trigger يتحقق من JSON ويحدث sync_entity_versions. الكتابة المباشرة وanon ممنوعان.

Migration: [add_recipe_library](../../../supabase/migrations/20261101143722_add_recipe_library.sql). [اختبار backend](../../../supabase/tests/recipe_library_integration.sql) نجح بحسابين مؤقتين ثم ROLLBACK. إجمالي الاختبارات المحلية 173. المراجعة البصرية توقفت لأن أداة التحكم لم تستطع تأكيد URL؛ تجربة الموبايل الفعلية لم تُجرَ.

المسارات تحت /home: recipes, shopping, tasks, projects, routines, maintenance. مهام منزلية ومهام متكررة ومشاريع متعددة الخطوات وإجراء تالٍ وصيانة بقوالب جاهزة، داخل تصميم المنزل المخصص.

| الكيان | التخزين المحلي | Supabase الحالي |
|---|---|---|
| مهمة منزل | tasks مع spaceId=home | life_tasks مع metadata المهمة |
| روتين منزل | نفس المهمة مع isRecurring وrecurrenceRule | نفس الجدول مع recurring_completion_dates |
| صيانة | مهمة منزل مع نص/علامة في العنوان | لا يوجد نوع صيانة مستقل |
| مشروع تحسين | projects مع spaceId=home أو غير محدد للتوافق | projects موجود وspace_id يميز المنزل والعمل |

الصيانة تُستخرج حاليًا بكلمات في العنوان مثل صيانة/تكييف/سباكة/كهرباء/أجهزة/فحص أو بداية [. بعض تمييز المشتريات نصي أيضًا؛ لا تعتبره تصنيفًا منظمًا يمكن الاعتماد عليه كعقد backend. قواعد المهمة والمشروع في [المشترك](../shared-data.md) و[العمل](work.md)، والأعمدة الفعلية في [اللقطة](../supabase-current.md).

## الأجزاء المتفق عليها المتبقية

واجهة بيتنا تعرض ملخصًا محدودًا لما يحتاج تصرفًا: وجبة اليوم، استخدام أولًا، نواقص، ومهمة منزلية أو موعد. التفاصيل في أقسام المطبخ والمشتريات والمهام والصيانة والتحسينات والخروجات. عرض مريح للموبايل والبحث والفلترة، مع تصميم مختلف عن مساحة العمل.

### المطبخ والجرد

الجرد دوري، وليس مطلوبًا إنقاص الكمية مع كل استخدام. الإدخال المنظم السريع (اسم/كمية/وحدة/مكان) أساسي، بجانبه نص حر وصور ورق ومراجعة استخراج ونسخ خلايا Excel أو ملف. الصورة والذكاء الاصطناعي لا يحفظان نتيجة دون معاينة.

يفصل الإدخال بين شراء جديد يضيف كمية، وجرد يحدد الموجود الآن. الجرد الافتراضي يعدل المذكور فقط؛ عدم ذكر صنف لا يعني نفاده. جرد مكان كامل يحتاج مراجعة الأصناف الغائبة قبل تغيير حالتها. فرق جردين نقص مخزون تقديري؛ لا يسمى استهلاكًا دقيقًا مع مشتريات أو هدر غير مسجلين.

المجهول لا يساوي صفرًا. ادعم كمية دقيقة أو تقريبية أو موجود/قليل/خلص، ومكانًا غير محدد. احفظ عدد العبوات وحجم العبوة منفصلين عند معرفتهما. افصل تاريخ الصلاحية عن ملاحظة الحالة الفعلية مثل «استخدم أولًا»، ولا تخترع موعد صلاحية من الصورة.

### اقتراحات الأكل وجدول الأسبوع

مكتبة اقتراحات شخصية مشتركة، وكل أكلة تقبل أكثر من تصنيف: فطار/غدا/عشاء/سناكس/سندوتشات. عرض الكل افتراضي، والتصنيف فلتر لا قيد يمنع اختيار أكلة فطار للعشاء. الاسم مطلوب فقط؛ المكونات والكميات والخطوات والمدة والحصص والملاحظات ورابط الصورة ورابط YouTube اختيارية، والصورة والفيديو يمكن اجتماعهما.

البحث بمكون أو أكثر يقارن المكتبة بالمخزون، ويوضح سبب الاقتراح والنواقص وعدم يقين الكميات وحداثة الجرد. لا يضمن توفر حصة كاملة مع كمية مجهولة. الوجبة الخفيفة وسم يختاره المستخدم وليست حمية محسوبة طبيًا.

أيام العمل الأحد–الخميس. الجدول يقبل فطار الشغل/سندوتشات وغداء بعد العودة وعشاء اختياري وسناكس وmovie night، مع بواقي وتجهيز مسبق وأكل خارج البيت. اختيار وجبة لا يخصم المخزون تلقائيًا.

## بنية مقترحة للـbackend — أسماء مبدئية

| الكيان المقترح | الحد الأدنى للبيانات والعلاقة |
|---|---|
| InventoryItem | id، اسم، تصنيف، مكان، كمية ووحدة أو حالة مجهولة، وقت آخر جرد |
| InventoryLot | itemId، كمية العبوة/الدفعة، expiryDate اختياري، حالة الاستخدام؛ يميز صلاحيات دفعات نفس الصنف |
| InventoryAudit / AuditEntry | هوية الجرد وتوقيته ونطاقه جزئي/كامل، item/lot، الكمية السابقة والمعدودة، ملاحظات |
| Recipe / Ingredient / Step | هوية الوصفة، وسوم الوجبات، روابط، حصص، مكونات مرجعية أو نصية، خطوات مرتبة |
| MealPlanEntry | التاريخ ونوع الوجبة، recipeId أو ملاحظة/بواقي، حصص وملاحظات |
| ShoppingList / Item | القائمة والصنف والكمية وحالة الشراء ومصدر الاقتراح |
| MaintenanceDetail | taskId، نوع المشكلة/الجهاز، الفني والموعد والحالة والتكلفة الاختيارية |
| SharingGrant | مورد ونوعه، عضو وصلاحية؛ يخضع لتصميم المشاركة المشترك |

لا توجد هذه الجداول محليًا أو سحابيًا حاليًا. قبل التنفيذ يجب تثبيت الوحدات والدفعات والتعامل مع التكرار والتزامن. استخدم مهمة واحدة في Today مثل «شراء النواقص» مرتبطة بالقائمة بدل تحويل كل صنف لمهمة.

## نقل .NET والتوافق

افصل Inventory/Audits وRecipes وMealPlanning وShopping عن TaskService. نقل المهام القديمة إلى أنواع منظمة يحتاج معاينة، ولا يعتمد على الكلمات في العنوان وحدها. المشاركة اختيارية على القسم أو العنصر؛ امتلاك حساب زوج أو زوجة لا يمنح وصولًا تلقائيًا. أضف الكيانات الجديدة للنسخ المحمولة واختبارات الاستعادة مع كل ميزة.

المراجع: [HomeSpace](../../../src/features/home/HomeSpace.tsx)، [الصيانة](../../../src/features/home/maintenance/HomeMaintenanceView.tsx)، [الروتينات](../../../src/features/home/routines/HomeRoutinesView.tsx)، [lifeOs](../../../src/types/lifeOs.ts).


### ربط التغذية الشخصية

التطبيق يركب adapter للصحة يستدعي listNutritionRecipes من public.ts، ويفتح الوصفة بمعرفها في مكتبة المنزل ثم يعيد المستخدم لمسودة التغذية. لا تستورد الصحة واجهات المنزل، ولا تُنسخ الوصفات، ولا يؤدي الربط أو تسجيل الالتزام لتغيير المخزون أو المشتريات. التغذية والوزن خاصان بالحساب وليسا بيانات أسرة.
``````

---

## File: `src/features/home/HomeSpace.tsx`

```tsx
import { lazy, Suspense, type ReactNode } from 'react';
import { Routes, Route, Navigate, NavLink, Link, useLocation } from 'react-router-dom';
import { ArrowRight, House, CookingPot, ShoppingBasket, LayoutList } from 'lucide-react';
import { HomeOverview } from './HomeOverview';
import { HomeTasksView } from './tasks/HomeTasksView';
import { HomeProjectsView } from './projects/HomeProjectsView';
import { HomeRoutinesView } from './routines/HomeRoutinesView';
import { HomeMaintenanceView } from './maintenance/HomeMaintenanceView';
import { HomeUIProvider } from './HomeUIProvider';
import './home.css';

const RecipeLibrary = lazy(() => import('./recipes/RecipeLibrary').then(module => ({ default: module.RecipeLibrary })));
const InventoryLibrary = lazy(() => import('./inventory/InventoryLibrary').then(module => ({ default: module.InventoryLibrary })));
const ShoppingView = lazy(() => import('./shopping/ShoppingView').then(module => ({ default: module.ShoppingView })));
const management = [
  { to: '/home/tasks', label: 'المهام' }, { to: '/home/routines', label: 'الروتين المنزلي' },
  { to: '/home/maintenance', label: 'الصيانة' }, { to: '/home/projects', label: 'مشاريع المنزل' },
];

function HomeNavItem({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return <Link to={to} aria-current={active ? 'page' : undefined}
    className={'flex min-h-[49px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold no-underline transition-colors max-[600px]:min-h-[52px] max-[600px]:flex-col max-[600px]:gap-1 max-[600px]:px-1 max-[600px]:text-[11px] ' +
      (active ? 'border-home-border bg-home-selection text-home-selection-text' : 'border-transparent text-home-muted hover:bg-home-raised hover:text-home-text')}>
    {children}
  </Link>;
}

export function HomeSpace() {
  const { pathname } = useLocation();
  const isManagement = management.some(item => pathname.startsWith(item.to));
  return <HomeUIProvider>
    <div className="home-space home-theme min-w-0 overflow-clip rounded-[26px] border border-home-border bg-home-bg max-[600px]:rounded-[20px]" dir="rtl">
      <header className="home-header flex items-center justify-between gap-5 !bg-home-bg px-5 py-3 !shadow-none !backdrop-filter-none max-[600px]:px-3 max-[600px]:py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/spaces" aria-label="العودة إلى المساحات" className="grid size-11 shrink-0 place-items-center rounded-home-control text-home-muted hover:bg-home-raised"><ArrowRight size={19} /></Link>
          <div className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-home-border bg-home-raised text-home-accent"><House size={25} /></div>
          <h1 className="text-xl font-black max-[600px]:text-lg">المنزل والأسرة</h1>
        </div>
      </header>
      <nav aria-label="أقسام المنزل والأسرة" className="sticky top-14 z-25 grid grid-cols-4 gap-1.5 border-b border-home-border bg-home-bg px-7 pt-3 pb-4 max-[767px]:top-13 max-[600px]:gap-1 max-[600px]:px-2.5 max-[600px]:pt-2 max-[600px]:pb-3">
        <HomeNavItem to="/home" active={pathname === '/home'}><House size={19} /><span>الرئيسية</span></HomeNavItem>
        <HomeNavItem to="/home/recipes" active={/\/home\/(recipes|inventory)/.test(pathname)}><CookingPot size={19} /><span>المطبخ</span></HomeNavItem>
        <HomeNavItem to="/home/shopping" active={pathname.startsWith('/home/shopping')}><ShoppingBasket size={19} /><span>المشتريات</span></HomeNavItem>
        <HomeNavItem to="/home/tasks" active={isManagement}><LayoutList size={19} /><span>إدارة المنزل</span></HomeNavItem>
      </nav>
      {isManagement && <nav aria-label="أقسام إدارة المنزل" className="flex gap-2 overflow-x-auto px-7 pt-3.5 [scrollbar-width:none] max-[600px]:px-3">
        {management.map(item => <NavLink key={item.to} to={item.to} className={({ isActive }) => 'inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 py-2 text-sm font-semibold no-underline ' + (isActive ? 'border-home-accent bg-home-selection text-home-selection-text' : 'border-home-border bg-home-panel text-home-muted hover:text-home-text')}>{item.label}</NavLink>)}
      </nav>}
      <div className="px-6 pt-6.5 pb-7.5 max-[767px]:pt-4 max-[600px]:px-3 max-[600px]:pb-6">
        <Routes>
          <Route index element={<HomeOverview />} />
          <Route path="tasks" element={<HomeTasksView />} />
          <Route path="shopping" element={<Suspense fallback={<p role="status" className="p-6 text-center text-home-muted">جارٍ تحميل قائمة المشتريات…</p>}><ShoppingView /></Suspense>} />
          <Route path="projects" element={<HomeProjectsView />} />
          <Route path="routines" element={<HomeRoutinesView />} />
          <Route path="maintenance" element={<HomeMaintenanceView />} />
          <Route path="recipes" element={<Suspense fallback={<p role="status" className="p-6 text-center text-home-muted">جارٍ تحميل أكلات البيت…</p>}><RecipeLibrary /></Suspense>} />
          <Route path="inventory" element={<Suspense fallback={<p role="status" className="p-6 text-center text-home-muted">جارٍ تحميل خزين البيت…</p>}><InventoryLibrary /></Suspense>} />
          <Route path="kitchen" element={<Navigate to="/home/recipes" replace />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </div>
    </div>
  </HomeUIProvider>;
}
``````

---

## File: `src/features/home/HomeOverview.tsx`

```tsx
import { HomeStack } from './components/HomeLayouts';
import { HomeButton } from './components/HomeButton';
import { HomeCompletion } from './components/HomeCompletion';
import { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { liveQuery } from 'dexie';
import { Link } from 'react-router-dom';
import { App } from 'antd';
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Check,
  Clock3,
  CookingPot,
  ShoppingBasket,
  ListChecks,
  Sparkles,
  Dices,
  Pin,
  Heart,
  Plus,
  UtensilsCrossed
} from 'lucide-react';
import { db } from '../../db/database';
import type { LifeTask } from '../../types';
import { toggleTaskCompletion } from '../../db/taskQueries';
import { getLocalDateString } from '../../utils/dateUtils';
import { isHomeTaskDone, isShoppingTask } from './homeTasks';
import { MEAL_TYPES, safeMediaUrl, type Recipe } from './recipes/recipeModel';
import { isSpaceTaskDue } from '../../shared/tasks/taskCalendar';
import { inventoryFlags, type InventoryItem } from './inventory/inventoryModel';
import { toggleRecipeFavorite } from './recipes/recipeRepository';
import { HomeCompactSearch } from './components/HomeInputs';
import {
  deriveShoppingState,
  emptyShoppingDraft,
  formatShoppingQuantityBadge,
  parseShoppingTitle as parseStandaloneShoppingTitle,
  type ShoppingItem,
} from './shopping/shoppingModel';
import {
  addRecipeIngredientsToShopping,
  migrateLegacyShoppingTasks,
  saveShoppingItem,
  toggleShoppingItemBought,
} from './shopping/shoppingRepository';

export function HomeOverview() {
  const { message: antMessage } = App.useApp();
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  // Interactive Meal State
  const [selectedMealFilter, setSelectedMealFilter] = useState<string>('all');
  const [featuredIndex, setFeaturedIndex] = useState<number>(0);
  const [pinnedMealId, setPinnedMealId] = useState<string>('');

  // Horizontal scroll shadow for filter pills
  const pillsRef = useRef<HTMLDivElement>(null);
  const [scrollShadows, setScrollShadows] = useState({ start: false, end: false });

  // Shopping List Filter & Scroll State (max 5.5 items with scroll shadows)
  const [shoppingFilter, setShoppingFilter] = useState<'pending' | 'completed' | 'all'>('pending');
  const [shoppingDraft, setShoppingDraft] = useState('');
  const shoppingListRef = useRef<HTMLUListElement>(null);
  const [shoppingScroll, setShoppingScroll] = useState({ top: false, bottom: false });

  // Tasks List Scroll State (max 5.5 items with scroll shadows)
  const tasksListRef = useRef<HTMLUListElement>(null);
  const [tasksScroll, setTasksScroll] = useState({ top: false, bottom: false });

  const updateScrollShadows = useCallback(() => {
    const el = pillsRef.current;
    if (!el) return;
    const isOverflowing = el.scrollWidth > el.clientWidth + 2;
    if (!isOverflowing) {
      setScrollShadows({ start: false, end: false });
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    const current = Math.abs(el.scrollLeft);
    setScrollShadows({
      start: current > 6,
      end: current < maxScroll - 6
    });
  }, []);

  const updateShoppingScroll = useCallback(() => {
    const el = shoppingListRef.current;
    if (!el) return;
    const isOverflowing = el.scrollHeight > el.clientHeight + 2;
    if (!isOverflowing) {
      setShoppingScroll({ top: false, bottom: false });
      return;
    }
    const maxScroll = el.scrollHeight - el.clientHeight;
    const current = el.scrollTop;
    setShoppingScroll({
      top: current > 4,
      bottom: current < maxScroll - 4
    });
  }, []);

  const updateTasksScroll = useCallback(() => {
    const el = tasksListRef.current;
    if (!el) return;
    const isOverflowing = el.scrollHeight > el.clientHeight + 2;
    if (!isOverflowing) {
      setTasksScroll({ top: false, bottom: false });
      return;
    }
    const maxScroll = el.scrollHeight - el.clientHeight;
    const current = el.scrollTop;
    setTasksScroll({
      top: current > 4,
      bottom: current < maxScroll - 4
    });
  }, []);

  useEffect(() => {
    updateScrollShadows();
    window.addEventListener('resize', updateScrollShadows);
    return () => window.removeEventListener('resize', updateScrollShadows);
  }, [updateScrollShadows]);

  const today = getLocalDateString();
  const PIN_KEY = `home_pinned_meal_${today}`;

  useEffect(() => {
    const savedPin = localStorage.getItem(PIN_KEY);
    if (savedPin) setPinnedMealId(savedPin);
  }, [PIN_KEY]);

  useEffect(() => {
    void migrateLegacyShoppingTasks();
    const subscription = liveQuery(async () => ({
      tasks: await db.tasks.where('spaceId').equals('home').toArray(),
      shoppingItems: await db.shoppingItems.toArray(),
      recipes: await db.recipes.toArray(),
      inventory: await db.inventoryItems.toArray()
    })).subscribe({
      next: data => {
        setTasks(data.tasks);
        setShoppingItems(
          data.shoppingItems
            .filter(item => !item.archivedAt)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
        setRecipes(data.recipes);
        setInventory(data.inventory);
        setLoading(false);
      },
      error: () => {
        antMessage.error('تعذر تحميل بيانات المنزل. أعد فتح الصفحة.');
        setLoading(false);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Filter shopping items
  const allShoppingTasks = shoppingItems;

  const pendingShopping = useMemo(
    () =>
      allShoppingTasks.filter(item => {
        const state = deriveShoppingState(item);
        return state === 'needed' || state === 'partially_bought';
      }),
    [allShoppingTasks]
  );

  const completedShopping = useMemo(
    () =>
      allShoppingTasks.filter(item => {
        const state = deriveShoppingState(item);
        return state === 'bought_pending_stock' || state === 'stocked';
      }),
    [allShoppingTasks]
  );

  // Backward compatibility: shopping = pendingShopping
  const shopping = pendingShopping;

  const displayedShopping = useMemo(() => {
    if (shoppingFilter === 'pending') return pendingShopping;
    if (shoppingFilter === 'completed') return completedShopping;
    // 'all': pending first, completed last
    return [...pendingShopping, ...completedShopping];
  }, [shoppingFilter, pendingShopping, completedShopping]);

  useEffect(() => {
    updateShoppingScroll();
  }, [displayedShopping, updateShoppingScroll]);

  const due = useMemo(
    () =>
      tasks
        .filter(
          task =>
            !isShoppingTask(task) &&
            !isHomeTaskDone(task, today) &&
            isSpaceTaskDue(task, today) &&
            (task.isRecurring || (!!task.dueDate && task.dueDate <= today))
        )
        .sort(
          (a, b) =>
            (a.dueDate ?? today).localeCompare(b.dueDate ?? today) ||
            Number(b.priority === 'high') - Number(a.priority === 'high')
        ),
    [tasks, today]
  );

  useEffect(() => {
    updateTasksScroll();
  }, [due, updateTasksScroll]);

  // Expiring/Urgent inventory items
  const urgentInventory = useMemo(() => {
    return inventory.filter(item => {
      const flags = inventoryFlags(item, today);
      return flags.useFirst || flags.expiring || flags.expired;
    });
  }, [inventory, today]);

  // Current time of day label
  const mealPeriodInfo = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) {
      return { id: 'breakfast', label: 'الإفطار', icon: '🍳' };
    }
    if (hour >= 12 && hour < 18) {
      return { id: 'lunch', label: 'الغداء', icon: '🍲' };
    }
    return { id: 'dinner', label: 'العشاء', icon: '🥗' };
  }, []);

  // Filtered recipe list based on selected filter
  const filteredRecipes = useMemo(() => {
    if (!recipes.length) return [];
    if (selectedMealFilter === 'all') return recipes;
    if (selectedMealFilter === 'quick') {
      return recipes.filter(r => r.durationMinutes !== null && r.durationMinutes <= 30);
    }
    if (selectedMealFilter === 'light') {
      return recipes.filter(r => r.isLight);
    }
    return recipes.filter(r => r.mealTypes.some(type => type === selectedMealFilter));
  }, [recipes, selectedMealFilter]);

  // Determine current featured recipe
  const featuredRecipe = useMemo(() => {
    if (!recipes.length) return null;
    if (pinnedMealId) {
      const pinned = recipes.find(r => r.id === pinnedMealId);
      if (pinned) return pinned;
    }
    const pool = filteredRecipes.length ? filteredRecipes : recipes;
    const safeIndex = featuredIndex % pool.length;
    return pool[safeIndex] ?? pool[0] ?? null;
  }, [recipes, filteredRecipes, pinnedMealId, featuredIndex]);

  const toggleTask = async (task: LifeTask) => {
    if (busy) return;
    setBusy(task.id);
    try {
      await toggleTaskCompletion(task.id, today);
    } catch {
      antMessage.error('تعذر حفظ التغيير. حاول مرة أخرى.');
    } finally {
      setBusy('');
    }
  };

  const toggleShopItem = async (item: ShoppingItem) => {
    if (busy) return;
    setBusy(item.id);
    try {
      const updated = await toggleShoppingItemBought(item.id);
      antMessage.success(
        updated.isBought ? 'تم شطب الغرض من المشتريات ✅' : 'أُعيد الغرض إلى قائمة النواقص 🛒'
      );
    } catch {
      antMessage.error('تعذر حفظ التغيير. حاول مرة أخرى.');
    } finally {
      setBusy('');
    }
  };

  const addQuickShopItem = async (text: string) => {
    if (busy) return;
    setBusy('quick_shop');
    try {
      const parsed = parseStandaloneShoppingTitle(text);
      await saveShoppingItem({
        ...emptyShoppingDraft(),
        title: parsed.title,
        quantityText: parsed.quantityText,
        sourceType: 'manual',
      });
      setShoppingDraft('');
      antMessage.success(`أُضيف «${parsed.title}» إلى المشتريات 🛒`);
    } catch {
      antMessage.error('تعذر إضافة الغرض للمشتريات.');
    } finally {
      setBusy('');
    }
  };

  const togglePinMeal = (recipeId: string) => {
    if (pinnedMealId === recipeId) {
      localStorage.removeItem(PIN_KEY);
      setPinnedMealId('');
      antMessage.info('تم إلغاء تثبيت وجبة اليوم.');
    } else {
      localStorage.setItem(PIN_KEY, recipeId);
      setPinnedMealId(recipeId);
      antMessage.success('تم اعتماد هذه الوجبة كوجبة اليوم للأسرة ⭐');
    }
  };

  const toggleFavorite = async (recipe: Recipe) => {
    try {
      await toggleRecipeFavorite(recipe.id);
      antMessage.success(recipe.isFavorite ? 'أُزيلت من المفضلة' : 'أُضيفت إلى المفضلة ♥');
    } catch {
      antMessage.error('تعذر تحديث المفضلة.');
    }
  };

  const randomizeMeal = () => {
    const pool = filteredRecipes.length ? filteredRecipes : recipes;
    if (pool.length <= 1) return;
    if (pinnedMealId) {
      localStorage.removeItem(PIN_KEY);
      setPinnedMealId('');
    }
    let nextIdx = Math.floor(Math.random() * pool.length);
    if (nextIdx === featuredIndex) {
      nextIdx = (nextIdx + 1) % pool.length;
    }
    setFeaturedIndex(nextIdx);
  };

  const sendIngredientsToShopping = async (recipe: Recipe) => {
    if (!recipe.ingredients.length) {
      antMessage.info('هذه الوصفة لا تحتوي مقادير مسجلة لنقلها.');
      return;
    }
    setBusy('ingredients');
    try {
      const { added } = await addRecipeIngredientsToShopping(recipe);
      if (added > 0) {
        antMessage.success(`تم نقل ${added} مقادير من «${recipe.title}» إلى المشتريات بنجاح 🛒`);
      } else {
        antMessage.info('جميع مقادير هذه الطبخة موجودة بالفعل في المشتريات.');
      }
    } catch {
      antMessage.error('تعذر نقل المقادير للمشتريات.');
    } finally {
      setBusy('');
    }
  };

  const featuredIcon = featuredRecipe
    ? MEAL_TYPES.find(t => featuredRecipe.mealTypes.includes(t.id))?.icon ?? '🍲'
    : '🍲';

  const hasCoverImage = featuredRecipe && safeMediaUrl(featuredRecipe.imageUrl);

  return (
    <HomeStack className="home-overview flex flex-col gap-5 [.home-space_&]:gap-4" dir="rtl">
      {/* 🌟 Household Vital Stats Bar (نبض البيت) */}
      <section className="home-pulse-bar grid grid-cols-[repeat(3,__1fr)] gap-3 min-[769px]:max-[1024.01px]:!gap-2.5 max-[768.01px]:grid-cols-[repeat(3,_!_1fr)] max-[768.01px]:!gap-[7px] max-[480.01px]:!gap-[5px]" aria-label="ملخص حالة المنزل اليوم">
        <Link to="/home/shopping" className="home-pulse-card is-shopping flex items-center justify-between gap-3 bg-home-panel border border-solid border-home-border rounded-home-panel p-[12px_16px] no-underline text-home-text [transition:all_.15s_ease] min-w-0 [box-shadow:0_1px_3px_rgba(0,_0,_0,_0.03)] hover:border-home-accent hover:[transform:translateY(-1px)] [&.is-shopping]:bg-[rgba(227,__162,__123,__0.1)] [&.is-shopping]:border-[rgba(227,__162,__123,__0.4)] [&.is-inventory]:bg-[rgba(180,__199,__151,__0.14)] [&.is-inventory]:border-[rgba(180,__199,__151,__0.42)] [&.is-tasks]:bg-[rgba(147,__197,__253,__0.12)] [&.is-tasks]:border-[rgba(147,__197,__253,__0.42)] min-[769px]:max-[1024.01px]:!p-[10px_14px] min-[769px]:max-[1024.01px]:!gap-2 min-[769px]:max-[1024.01px]:!rounded-home-control max-[768.01px]:!flex-col max-[768.01px]:!items-start max-[768.01px]:!justify-center max-[768.01px]:!gap-1 max-[768.01px]:!p-[8px_10px] max-[768.01px]:!rounded-home-control max-[768.01px]:!min-h-14.5 max-[480.01px]:!p-[7px_8px] max-[480.01px]:!gap-[3px]">
          <div className="home-pulse-header flex items-center gap-2.5 min-w-0 max-[768.01px]:!flex max-[768.01px]:!items-center max-[768.01px]:!gap-[5px] max-[768.01px]:!w-full">
            <div className="home-pulse-icon is-shopping w-8.5 h-8.5 rounded-[10px] grid place-items-center shrink-0 [&_svg]:w-[17px] [&_svg]:h-[17px] [&.is-shopping]:bg-[rgba(227,__162,__123,__0.28)] [&.is-shopping]:text-home-accent [&.is-inventory]:bg-[rgba(180,__199,__151,__0.35)] [&.is-inventory]:text-home-green [&.is-tasks]:bg-[rgba(147,__197,__253,__0.35)] [&.is-tasks]:text-[#2563eb] [html.dark_&.is-tasks]:text-[#60a5fa] min-[769px]:max-[1024.01px]:!w-7.5 min-[769px]:max-[1024.01px]:!h-7.5 min-[769px]:max-[1024.01px]:!rounded-[8px] min-[769px]:max-[1024.01px]:[&_svg]:!w-[15px] min-[769px]:max-[1024.01px]:[&_svg]:!h-[15px] max-[768.01px]:!w-5 max-[768.01px]:!h-5 max-[768.01px]:!rounded-[6px] max-[768.01px]:[&_svg]:!w-3 max-[768.01px]:[&_svg]:!h-3 max-[480.01px]:!w-4.5 max-[480.01px]:!h-4.5 max-[480.01px]:[&_svg]:!w-[11px] max-[480.01px]:[&_svg]:!h-[11px]">
              <ShoppingBasket size={14} />
            </div>
            <span className="home-pulse-title text-[13px] text-home-text font-bold whitespace-nowrap min-[769px]:max-[1024.01px]:!text-[12px] max-[768.01px]:!text-[10.5px] max-[768.01px]:!font-bold max-[768.01px]:!text-home-muted max-[768.01px]:!whitespace-nowrap max-[768.01px]:!overflow-hidden max-[768.01px]:!text-ellipsis max-[480.01px]:!text-[9.5px]">المشتريات</span>
          </div>
          <div className="home-pulse-value flex items-baseline shrink-0 max-[768.01px]:!w-full">
            {shopping.length ? (
              <span className="home-pulse-metric is-shopping inline-flex items-baseline gap-[3px] whitespace-nowrap [&_strong]:text-[18px] [&_strong]:font-extrabold [&_strong]:leading-[1] [&_small]:text-[12px] [&_small]:font-bold [&_small]:text-home-muted [&.is-shopping_strong]:text-home-accent [&.is-inventory_strong]:text-home-green [&.is-tasks_strong]:text-[#2563eb] [html.dark_&.is-tasks_strong]:text-[#60a5fa] [&.is-urgent_strong]:text-[#d97706] [html.dark_&.is-urgent_strong]:text-[#fbbf24] [&.is-done]:text-home-green [&.is-done]:text-[12px] [&.is-done]:font-bold [&.is-done]:inline-flex [&.is-done]:items-center [&.is-done]:gap-1 min-[769px]:max-[1024.01px]:[&_strong]:!text-[16px] min-[769px]:max-[1024.01px]:[&_small]:!text-[11px] max-[768.01px]:!inline-flex max-[768.01px]:!items-baseline max-[768.01px]:!gap-[3px] max-[768.01px]:!whitespace-nowrap max-[768.01px]:[&_strong]:!text-[15px] max-[768.01px]:[&_strong]:!font-extrabold max-[768.01px]:[&_strong]:!leading-[1] max-[768.01px]:[&_small]:!text-[10.5px] max-[768.01px]:[&_small]:!font-bold max-[768.01px]:[&.is-done]:!text-[11px] max-[480.01px]:[&_strong]:!text-[14px] max-[480.01px]:[&_small]:!text-[10px]">
                <strong>{shopping.length}</strong> <small>نواقص</small>
              </span>
            ) : (
              <span className="home-pulse-metric is-done inline-flex items-baseline gap-[3px] whitespace-nowrap [&_strong]:text-[18px] [&_strong]:font-extrabold [&_strong]:leading-[1] [&_small]:text-[12px] [&_small]:font-bold [&_small]:text-home-muted [&.is-shopping_strong]:text-home-accent [&.is-inventory_strong]:text-home-green [&.is-tasks_strong]:text-[#2563eb] [html.dark_&.is-tasks_strong]:text-[#60a5fa] [&.is-urgent_strong]:text-[#d97706] [html.dark_&.is-urgent_strong]:text-[#fbbf24] [&.is-done]:text-home-green [&.is-done]:text-[12px] [&.is-done]:font-bold [&.is-done]:inline-flex [&.is-done]:items-center [&.is-done]:gap-1 min-[769px]:max-[1024.01px]:[&_strong]:!text-[16px] min-[769px]:max-[1024.01px]:[&_small]:!text-[11px] max-[768.01px]:!inline-flex max-[768.01px]:!items-baseline max-[768.01px]:!gap-[3px] max-[768.01px]:!whitespace-nowrap max-[768.01px]:[&_strong]:!text-[15px] max-[768.01px]:[&_strong]:!font-extrabold max-[768.01px]:[&_strong]:!leading-[1] max-[768.01px]:[&_small]:!text-[10.5px] max-[768.01px]:[&_small]:!font-bold max-[768.01px]:[&.is-done]:!text-[11px] max-[480.01px]:[&_strong]:!text-[14px] max-[480.01px]:[&_small]:!text-[10px]">
                <Check size={13} /> <small>مكتملة</small>
              </span>
            )}
          </div>
        </Link>

        <Link to="/home/inventory" className="home-pulse-card is-inventory flex items-center justify-between gap-3 bg-home-panel border border-solid border-home-border rounded-home-panel p-[12px_16px] no-underline text-home-text [transition:all_.15s_ease] min-w-0 [box-shadow:0_1px_3px_rgba(0,_0,_0,_0.03)] hover:border-home-accent hover:[transform:translateY(-1px)] [&.is-shopping]:bg-[rgba(227,__162,__123,__0.1)] [&.is-shopping]:border-[rgba(227,__162,__123,__0.4)] [&.is-inventory]:bg-[rgba(180,__199,__151,__0.14)] [&.is-inventory]:border-[rgba(180,__199,__151,__0.42)] [&.is-tasks]:bg-[rgba(147,__197,__253,__0.12)] [&.is-tasks]:border-[rgba(147,__197,__253,__0.42)] min-[769px]:max-[1024.01px]:!p-[10px_14px] min-[769px]:max-[1024.01px]:!gap-2 min-[769px]:max-[1024.01px]:!rounded-home-control max-[768.01px]:!flex-col max-[768.01px]:!items-start max-[768.01px]:!justify-center max-[768.01px]:!gap-1 max-[768.01px]:!p-[8px_10px] max-[768.01px]:!rounded-home-control max-[768.01px]:!min-h-14.5 max-[480.01px]:!p-[7px_8px] max-[480.01px]:!gap-[3px]">
          <div className="home-pulse-header flex items-center gap-2.5 min-w-0 max-[768.01px]:!flex max-[768.01px]:!items-center max-[768.01px]:!gap-[5px] max-[768.01px]:!w-full">
            <div className="home-pulse-icon is-inventory w-8.5 h-8.5 rounded-[10px] grid place-items-center shrink-0 [&_svg]:w-[17px] [&_svg]:h-[17px] [&.is-shopping]:bg-[rgba(227,__162,__123,__0.28)] [&.is-shopping]:text-home-accent [&.is-inventory]:bg-[rgba(180,__199,__151,__0.35)] [&.is-inventory]:text-home-green [&.is-tasks]:bg-[rgba(147,__197,__253,__0.35)] [&.is-tasks]:text-[#2563eb] [html.dark_&.is-tasks]:text-[#60a5fa] min-[769px]:max-[1024.01px]:!w-7.5 min-[769px]:max-[1024.01px]:!h-7.5 min-[769px]:max-[1024.01px]:!rounded-[8px] min-[769px]:max-[1024.01px]:[&_svg]:!w-[15px] min-[769px]:max-[1024.01px]:[&_svg]:!h-[15px] max-[768.01px]:!w-5 max-[768.01px]:!h-5 max-[768.01px]:!rounded-[6px] max-[768.01px]:[&_svg]:!w-3 max-[768.01px]:[&_svg]:!h-3 max-[480.01px]:!w-4.5 max-[480.01px]:!h-4.5 max-[480.01px]:[&_svg]:!w-[11px] max-[480.01px]:[&_svg]:!h-[11px]">
              <Archive size={14} />
            </div>
            <span className="home-pulse-title text-[13px] text-home-text font-bold whitespace-nowrap min-[769px]:max-[1024.01px]:!text-[12px] max-[768.01px]:!text-[10.5px] max-[768.01px]:!font-bold max-[768.01px]:!text-home-muted max-[768.01px]:!whitespace-nowrap max-[768.01px]:!overflow-hidden max-[768.01px]:!text-ellipsis max-[480.01px]:!text-[9.5px]">المخزون</span>
          </div>
          <div className="home-pulse-value flex items-baseline shrink-0 max-[768.01px]:!w-full">
            {urgentInventory.length ? (
              <span className="home-pulse-metric is-urgent inline-flex items-baseline gap-[3px] whitespace-nowrap [&_strong]:text-[18px] [&_strong]:font-extrabold [&_strong]:leading-[1] [&_small]:text-[12px] [&_small]:font-bold [&_small]:text-home-muted [&.is-shopping_strong]:text-home-accent [&.is-inventory_strong]:text-home-green [&.is-tasks_strong]:text-[#2563eb] [html.dark_&.is-tasks_strong]:text-[#60a5fa] [&.is-urgent_strong]:text-[#d97706] [html.dark_&.is-urgent_strong]:text-[#fbbf24] [&.is-done]:text-home-green [&.is-done]:text-[12px] [&.is-done]:font-bold [&.is-done]:inline-flex [&.is-done]:items-center [&.is-done]:gap-1 min-[769px]:max-[1024.01px]:[&_strong]:!text-[16px] min-[769px]:max-[1024.01px]:[&_small]:!text-[11px] max-[768.01px]:!inline-flex max-[768.01px]:!items-baseline max-[768.01px]:!gap-[3px] max-[768.01px]:!whitespace-nowrap max-[768.01px]:[&_strong]:!text-[15px] max-[768.01px]:[&_strong]:!font-extrabold max-[768.01px]:[&_strong]:!leading-[1] max-[768.01px]:[&_small]:!text-[10.5px] max-[768.01px]:[&_small]:!font-bold max-[768.01px]:[&.is-done]:!text-[11px] max-[480.01px]:[&_strong]:!text-[14px] max-[480.01px]:[&_small]:!text-[10px]">
                <strong>{urgentInventory.length}</strong> <small>للاستهلاك</small>
              </span>
            ) : (
              <span className="home-pulse-metric is-inventory inline-flex items-baseline gap-[3px] whitespace-nowrap [&_strong]:text-[18px] [&_strong]:font-extrabold [&_strong]:leading-[1] [&_small]:text-[12px] [&_small]:font-bold [&_small]:text-home-muted [&.is-shopping_strong]:text-home-accent [&.is-inventory_strong]:text-home-green [&.is-tasks_strong]:text-[#2563eb] [html.dark_&.is-tasks_strong]:text-[#60a5fa] [&.is-urgent_strong]:text-[#d97706] [html.dark_&.is-urgent_strong]:text-[#fbbf24] [&.is-done]:text-home-green [&.is-done]:text-[12px] [&.is-done]:font-bold [&.is-done]:inline-flex [&.is-done]:items-center [&.is-done]:gap-1 min-[769px]:max-[1024.01px]:[&_strong]:!text-[16px] min-[769px]:max-[1024.01px]:[&_small]:!text-[11px] max-[768.01px]:!inline-flex max-[768.01px]:!items-baseline max-[768.01px]:!gap-[3px] max-[768.01px]:!whitespace-nowrap max-[768.01px]:[&_strong]:!text-[15px] max-[768.01px]:[&_strong]:!font-extrabold max-[768.01px]:[&_strong]:!leading-[1] max-[768.01px]:[&_small]:!text-[10.5px] max-[768.01px]:[&_small]:!font-bold max-[768.01px]:[&.is-done]:!text-[11px] max-[480.01px]:[&_strong]:!text-[14px] max-[480.01px]:[&_small]:!text-[10px]">
                <strong>{inventory.length}</strong> <small>صنف</small>
              </span>
            )}
          </div>
        </Link>

        <Link to="/home/tasks" className="home-pulse-card is-tasks flex items-center justify-between gap-3 bg-home-panel border border-solid border-home-border rounded-home-panel p-[12px_16px] no-underline text-home-text [transition:all_.15s_ease] min-w-0 [box-shadow:0_1px_3px_rgba(0,_0,_0,_0.03)] hover:border-home-accent hover:[transform:translateY(-1px)] [&.is-shopping]:bg-[rgba(227,__162,__123,__0.1)] [&.is-shopping]:border-[rgba(227,__162,__123,__0.4)] [&.is-inventory]:bg-[rgba(180,__199,__151,__0.14)] [&.is-inventory]:border-[rgba(180,__199,__151,__0.42)] [&.is-tasks]:bg-[rgba(147,__197,__253,__0.12)] [&.is-tasks]:border-[rgba(147,__197,__253,__0.42)] min-[769px]:max-[1024.01px]:!p-[10px_14px] min-[769px]:max-[1024.01px]:!gap-2 min-[769px]:max-[1024.01px]:!rounded-home-control max-[768.01px]:!flex-col max-[768.01px]:!items-start max-[768.01px]:!justify-center max-[768.01px]:!gap-1 max-[768.01px]:!p-[8px_10px] max-[768.01px]:!rounded-home-control max-[768.01px]:!min-h-14.5 max-[480.01px]:!p-[7px_8px] max-[480.01px]:!gap-[3px]">
          <div className="home-pulse-header flex items-center gap-2.5 min-w-0 max-[768.01px]:!flex max-[768.01px]:!items-center max-[768.01px]:!gap-[5px] max-[768.01px]:!w-full">
            <div className="home-pulse-icon is-tasks w-8.5 h-8.5 rounded-[10px] grid place-items-center shrink-0 [&_svg]:w-[17px] [&_svg]:h-[17px] [&.is-shopping]:bg-[rgba(227,__162,__123,__0.28)] [&.is-shopping]:text-home-accent [&.is-inventory]:bg-[rgba(180,__199,__151,__0.35)] [&.is-inventory]:text-home-green [&.is-tasks]:bg-[rgba(147,__197,__253,__0.35)] [&.is-tasks]:text-[#2563eb] [html.dark_&.is-tasks]:text-[#60a5fa] min-[769px]:max-[1024.01px]:!w-7.5 min-[769px]:max-[1024.01px]:!h-7.5 min-[769px]:max-[1024.01px]:!rounded-[8px] min-[769px]:max-[1024.01px]:[&_svg]:!w-[15px] min-[769px]:max-[1024.01px]:[&_svg]:!h-[15px] max-[768.01px]:!w-5 max-[768.01px]:!h-5 max-[768.01px]:!rounded-[6px] max-[768.01px]:[&_svg]:!w-3 max-[768.01px]:[&_svg]:!h-3 max-[480.01px]:!w-4.5 max-[480.01px]:!h-4.5 max-[480.01px]:[&_svg]:!w-[11px] max-[480.01px]:[&_svg]:!h-[11px]">
              <ListChecks size={14} />
            </div>
            <span className="home-pulse-title text-[13px] text-home-text font-bold whitespace-nowrap min-[769px]:max-[1024.01px]:!text-[12px] max-[768.01px]:!text-[10.5px] max-[768.01px]:!font-bold max-[768.01px]:!text-home-muted max-[768.01px]:!whitespace-nowrap max-[768.01px]:!overflow-hidden max-[768.01px]:!text-ellipsis max-[480.01px]:!text-[9.5px]">أعمال اليوم</span>
          </div>
          <div className="home-pulse-value flex items-baseline shrink-0 max-[768.01px]:!w-full">
            {due.length ? (
              <span className="home-pulse-metric is-tasks inline-flex items-baseline gap-[3px] whitespace-nowrap [&_strong]:text-[18px] [&_strong]:font-extrabold [&_strong]:leading-[1] [&_small]:text-[12px] [&_small]:font-bold [&_small]:text-home-muted [&.is-shopping_strong]:text-home-accent [&.is-inventory_strong]:text-home-green [&.is-tasks_strong]:text-[#2563eb] [html.dark_&.is-tasks_strong]:text-[#60a5fa] [&.is-urgent_strong]:text-[#d97706] [html.dark_&.is-urgent_strong]:text-[#fbbf24] [&.is-done]:text-home-green [&.is-done]:text-[12px] [&.is-done]:font-bold [&.is-done]:inline-flex [&.is-done]:items-center [&.is-done]:gap-1 min-[769px]:max-[1024.01px]:[&_strong]:!text-[16px] min-[769px]:max-[1024.01px]:[&_small]:!text-[11px] max-[768.01px]:!inline-flex max-[768.01px]:!items-baseline max-[768.01px]:!gap-[3px] max-[768.01px]:!whitespace-nowrap max-[768.01px]:[&_strong]:!text-[15px] max-[768.01px]:[&_strong]:!font-extrabold max-[768.01px]:[&_strong]:!leading-[1] max-[768.01px]:[&_small]:!text-[10.5px] max-[768.01px]:[&_small]:!font-bold max-[768.01px]:[&.is-done]:!text-[11px] max-[480.01px]:[&_strong]:!text-[14px] max-[480.01px]:[&_small]:!text-[10px]">
                <strong>{due.length}</strong> <small>متبقية</small>
              </span>
            ) : (
              <span className="home-pulse-metric is-done inline-flex items-baseline gap-[3px] whitespace-nowrap [&_strong]:text-[18px] [&_strong]:font-extrabold [&_strong]:leading-[1] [&_small]:text-[12px] [&_small]:font-bold [&_small]:text-home-muted [&.is-shopping_strong]:text-home-accent [&.is-inventory_strong]:text-home-green [&.is-tasks_strong]:text-[#2563eb] [html.dark_&.is-tasks_strong]:text-[#60a5fa] [&.is-urgent_strong]:text-[#d97706] [html.dark_&.is-urgent_strong]:text-[#fbbf24] [&.is-done]:text-home-green [&.is-done]:text-[12px] [&.is-done]:font-bold [&.is-done]:inline-flex [&.is-done]:items-center [&.is-done]:gap-1 min-[769px]:max-[1024.01px]:[&_strong]:!text-[16px] min-[769px]:max-[1024.01px]:[&_small]:!text-[11px] max-[768.01px]:!inline-flex max-[768.01px]:!items-baseline max-[768.01px]:!gap-[3px] max-[768.01px]:!whitespace-nowrap max-[768.01px]:[&_strong]:!text-[15px] max-[768.01px]:[&_strong]:!font-extrabold max-[768.01px]:[&_strong]:!leading-[1] max-[768.01px]:[&_small]:!text-[10.5px] max-[768.01px]:[&_small]:!font-bold max-[768.01px]:[&.is-done]:!text-[11px] max-[480.01px]:[&_strong]:!text-[14px] max-[480.01px]:[&_small]:!text-[10px]">
                <Check size={13} /> <small>منجزة</small>
              </span>
            )}
          </div>
        </Link>
      </section>

      {/* 💡 Smart Pantry Alert (لو فيه أصناف أوشكت على الانتهاء) */}
      {urgentInventory.length > 0 && (
        <div className="home-pantry-alert flex items-center justify-between gap-2 bg-[rgba(227,__162,__123,__0.08)] border border-solid border-home-border rounded-[10px] p-[6px_12px] text-[11.5px] text-home-text min-h-8">
          <div className="home-pantry-alert-content flex items-center gap-1.5 flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap [&_p]:m-0 [&_p]:text-[11px] [&_p]:overflow-hidden [&_p]:text-ellipsis [&_p]:whitespace-nowrap">
            <Sparkles size={14} className="text-amber-500 shrink-0" />
            <p>
              يُفضل استهلاكها أولًا:{' '}
              <strong>{urgentInventory.slice(0, 3).map(i => i.name).join('، ')}</strong>
              {urgentInventory.length > 3 ? ` (+${urgentInventory.length - 3})` : ''}
            </p>
          </div>
          <Link to="/home/inventory?filter=first" className="home-pantry-alert-btn inline-flex items-center gap-1 p-[3px_8px] rounded-[6px] bg-home-panel border border-solid border-home-border text-home-accent text-[10.5px] font-bold no-underline whitespace-nowrap shrink-0 [transition:all_.15s_ease] hover:border-home-accent hover:bg-home-selection">
            <span>معاينة النواقص</span>
            <ArrowLeft size={12} />
          </Link>
        </div>
      )}

      {/* 🍲 قسم "ماذا نأكل اليوم؟" البطل التفاعلي */}
      <section className="home-kitchen-preview !bg-transparent ![border:0] !p-0 !shadow-none">
        <div className="home-panel-heading !flex !items-start !justify-between !gap-3.5 !mb-3 !w-full [&>div]:flex-1 [&>div]:min-w-0 [&_h2]:!text-[19px] [&_h2]:!font-extrabold [&_h2]:!m-[2px_0_0] [&_h2]:!leading-[1.4] [&_p]:!text-[12px] [&_p]:!text-home-muted [&_p]:!m-[3px_0_0] [&_p]:!leading-[1.5] max-[600.01px]:[&_h2]:text-[21px] [.home-space_&]:!bg-transparent [.home-space_&]:!shadow-none [.home-space_&_h2]:text-[20px]">
          <div>
            <span className="home-eyebrow text-[12px] text-home-green font-bold flex items-center gap-[7px] max-[600.01px]:[.home-header_&]:text-[10px] max-[600.01px]:[.home-welcome_p:not(&)]:text-[12px] max-[767.01px]:[.home-header_&]:hidden">
              <CookingPot size={15} /> المطبخ والوجبات
            </span>
            <h2>ماذا نأكل اليوم؟</h2>
          </div>
          <Link className="home-text-link home-all-recipes-link [.home-panel-heading_&]:!whitespace-nowrap [.home-panel-heading_&]:!inline-flex [.home-panel-heading_&]:!items-center [.home-panel-heading_&]:!gap-[5px] [.home-panel-heading_&]:!shrink-0 [.home-panel-heading_&]:!text-[11.5px] [.home-panel-heading_&]:!font-bold [.home-panel-heading_&]:!p-[5px_11px] [.home-panel-heading_&]:!rounded-[9px] [.home-panel-heading_&]:!bg-home-raised [.home-panel-heading_&]:!border [.home-panel-heading_&]:!border-solid [.home-panel-heading_&]:!border-home-border [.home-panel-heading_&]:!text-home-accent [.home-panel-heading_&]:!no-underline [.home-panel-heading_&]:!min-h-8 [.home-panel-heading_&]:mt-0.5 [.home-panel-heading_&]:![transition:all_.15s_ease] [.home-panel-heading_&:hover]:!bg-home-selection [.home-panel-heading_&:hover]:!border-home-accent max-[600.01px]:[.home-panel-heading_&]:text-[11px] max-[600.01px]:[.home-panel-heading_&]:gap-1 !whitespace-nowrap !inline-flex !items-center !gap-[5px] !shrink-0 !text-[11.5px] !font-bold !p-[5px_11px] !rounded-[9px] !bg-home-raised !border !border-solid !border-home-border !text-home-accent !no-underline !min-h-8 mt-0.5 ![transition:all_.15s_ease] hover:!bg-home-selection hover:!border-home-accent" to="/home/recipes">
            <span>كل الوصفات ({recipes.length})</span>
            <ArrowLeft size={15} />
          </Link>
        </div>

        {/* فلاتر المزاج ونوع الوجبة السريعة بشادو جانبي وبدون شريط تمرير */}
        <div
          className={`home-meal-filter-pills-wrap relative w-full mb-1 [&::before]:[content:''] [&::before]:absolute [&::before]:top-0 [&::before]:bottom-0 [&::before]:w-6 [&::before]:[pointer-events:none] [&::before]:z-[3] [&::before]:opacity-[0] [&::before]:[transition:opacity_.18s_ease] [&::before]:right-0 [&::before]:[background:linear-gradient(to_left,_rgba(0,_0,_0,_0.45)_0%,_rgba(0,_0,_0,_0.15)_60%,_transparent_100%)] [&::after]:[content:''] [&::after]:absolute [&::after]:top-0 [&::after]:bottom-0 [&::after]:w-6 [&::after]:[pointer-events:none] [&::after]:z-[3] [&::after]:opacity-[0] [&::after]:[transition:opacity_.18s_ease] [&::after]:left-0 [&::after]:[background:linear-gradient(to_right,_rgba(0,_0,_0,_0.45)_0%,_rgba(0,_0,_0,_0.15)_60%,_transparent_100%)] [html.light_&::before]:[background:linear-gradient(to_left,_rgba(70,_48,_25,_0.24)_0%,_rgba(70,_48,_25,_0.06)_60%,_transparent_100%)] [html.light_&::after]:[background:linear-gradient(to_right,_rgba(70,_48,_25,_0.24)_0%,_rgba(70,_48,_25,_0.06)_60%,_transparent_100%)] [&.has-shadow-start::before]:opacity-[1] [&.has-shadow-end::after]:opacity-[1] ${scrollShadows.start ? 'has-shadow-start' : ''} ${
            scrollShadows.end ? 'has-shadow-end' : ''
          }`}
        >
          <div
            ref={pillsRef}
            onScroll={updateScrollShadows}
            className="home-meal-filter-pills flex gap-1.5 overflow-x-auto p-[2px_0_6px] ![scrollbar-width:none] ![-ms-overflow-style:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:!hidden"
            aria-label="فلاتر اقتراح الوجبة"
          >
            <HomeButton
              type="button"
              className="home-meal-pill min-h-8 p-[4px_11px] border border-solid border-home-border rounded-[16px] bg-home-raised text-home-text text-[12px] font-semibold inline-flex items-center gap-[5px] cursor-pointer whitespace-nowrap [transition:all_.15s_ease] shrink-0 hover:border-home-accent aria-pressed:!bg-home-selection aria-pressed:!border-home-accent aria-pressed:!text-home-selection-text aria-pressed:font-bold [html.light_&[aria-pressed='true']]:!bg-[#f1e4d6] [html.light_&[aria-pressed='true']]:!border-[#9a4e2d] [html.light_&[aria-pressed='true']]:!text-[#9a4e2d]"
              aria-pressed={selectedMealFilter === 'all'}
              onClick={() => setSelectedMealFilter('all')}
            >
              🍽️ الكل
            </HomeButton>
            {MEAL_TYPES.map(type => (
              <HomeButton
                key={type.id}
                type="button"
                className="home-meal-pill min-h-8 p-[4px_11px] border border-solid border-home-border rounded-[16px] bg-home-raised text-home-text text-[12px] font-semibold inline-flex items-center gap-[5px] cursor-pointer whitespace-nowrap [transition:all_.15s_ease] shrink-0 hover:border-home-accent aria-pressed:!bg-home-selection aria-pressed:!border-home-accent aria-pressed:!text-home-selection-text aria-pressed:font-bold [html.light_&[aria-pressed='true']]:!bg-[#f1e4d6] [html.light_&[aria-pressed='true']]:!border-[#9a4e2d] [html.light_&[aria-pressed='true']]:!text-[#9a4e2d]"
                aria-pressed={selectedMealFilter === type.id}
                onClick={() => setSelectedMealFilter(type.id)}
              >
                <span aria-hidden="true">{type.icon}</span> {type.label}
              </HomeButton>
            ))}
            <HomeButton
              type="button"
              className="home-meal-pill min-h-8 p-[4px_11px] border border-solid border-home-border rounded-[16px] bg-home-raised text-home-text text-[12px] font-semibold inline-flex items-center gap-[5px] cursor-pointer whitespace-nowrap [transition:all_.15s_ease] shrink-0 hover:border-home-accent aria-pressed:!bg-home-selection aria-pressed:!border-home-accent aria-pressed:!text-home-selection-text aria-pressed:font-bold [html.light_&[aria-pressed='true']]:!bg-[#f1e4d6] [html.light_&[aria-pressed='true']]:!border-[#9a4e2d] [html.light_&[aria-pressed='true']]:!text-[#9a4e2d]"
              aria-pressed={selectedMealFilter === 'quick'}
              onClick={() => setSelectedMealFilter('quick')}
            >
              ⚡ سريعة (&lt;30د)
            </HomeButton>
            <HomeButton
              type="button"
              className="home-meal-pill min-h-8 p-[4px_11px] border border-solid border-home-border rounded-[16px] bg-home-raised text-home-text text-[12px] font-semibold inline-flex items-center gap-[5px] cursor-pointer whitespace-nowrap [transition:all_.15s_ease] shrink-0 hover:border-home-accent aria-pressed:!bg-home-selection aria-pressed:!border-home-accent aria-pressed:!text-home-selection-text aria-pressed:font-bold [html.light_&[aria-pressed='true']]:!bg-[#f1e4d6] [html.light_&[aria-pressed='true']]:!border-[#9a4e2d] [html.light_&[aria-pressed='true']]:!text-[#9a4e2d]"
              aria-pressed={selectedMealFilter === 'light'}
              onClick={() => setSelectedMealFilter('light')}
            >
              🌿 خفيفة
            </HomeButton>
          </div>
        </div>

        {loading ? (
          <p role="status" className="home-empty flex flex-col items-center gap-2.5 p-[28px_14px] text-home-muted text-[14px] text-center [&>svg]:text-home-green [&_h3]:text-[16px] [&_h3]:font-bold [&_h3]:text-home-text">
            جارٍ تحميل المقترحات…
          </p>
        ) : featuredRecipe ? (
          <div className={`home-meal-hero bg-home-raised border border-solid border-home-border rounded-[16px] p-3.5 mt-2.5 [&.has-cover]:grid [&.has-cover]:grid-cols-[150px_1fr] [&.has-cover]:gap-3.5 [&.has-cover]:items-center [&.no-cover]:flex [&.no-cover]:flex-col [&.no-cover]:gap-2 max-[768.01px]:[&.has-cover]:!flex max-[768.01px]:[&.has-cover]:!flex-col max-[768.01px]:[&.has-cover]:!gap-3 ${hasCoverImage ? 'has-cover' : 'no-cover'}`}>
            {hasCoverImage && (
              <div className="home-meal-hero-cover w-full h-30 rounded-home-control overflow-hidden bg-home-panel border border-solid border-home-border max-[768.01px]:!w-full max-[768.01px]:!h-35 max-[768.01px]:!rounded-home-control">
                <img
                  src={safeMediaUrl(featuredRecipe.imageUrl)}
                  alt={featuredRecipe.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="home-meal-hero-img w-full h-full object-cover"
                />
              </div>
            )}

            <div className="home-meal-hero-body flex flex-col gap-[7px] min-w-0 max-[768.01px]:!w-full">
              <div className="home-meal-hero-head flex items-center justify-between gap-2">
                <div className="home-meal-hero-tags flex items-center gap-1.5 flex-wrap">
                  <span className="home-hero-badge inline-flex items-center gap-1 text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-panel text-home-text border border-solid border-home-border whitespace-nowrap shrink-0">
                    <span aria-hidden="true">{featuredIcon}</span>
                    <span>مقترح {mealPeriodInfo.label}</span>
                  </span>
                  {featuredRecipe.durationMinutes && (
                    <span className="home-hero-tag inline-flex items-center gap-[3px] text-[10.5px] text-home-muted bg-home-panel p-[2px_6px] rounded-[6px] border border-solid border-home-border">
                      <Clock3 size={11} /> {featuredRecipe.durationMinutes} دقيقة
                    </span>
                  )}
                  {featuredRecipe.isLight && <span className="home-hero-tag inline-flex items-center gap-[3px] text-[10.5px] text-home-muted bg-home-panel p-[2px_6px] rounded-[6px] border border-solid border-home-border">🌿 خفيفة</span>}
                </div>

                <div className="home-meal-hero-corner-actions flex items-center gap-[5px] shrink-0">
                  <HomeButton icon={<Pin size={15} />}
                    type="button"
                    className={`home-hero-icon-btn w-7 h-7 rounded-[8px] grid place-items-center bg-home-panel border border-solid border-home-border text-home-muted cursor-pointer [transition:all_.15s_ease] hover:border-home-accent hover:text-home-text hover:[transform:scale(1.05)] [&.is-active-pin]:bg-[rgba(234,__179,__8,_!_0.16)] [&.is-active-pin]:!border-[#facc15] [&.is-active-pin]:!text-[#b45309] [html.dark_&.is-active-pin]:!text-[#facc15] [&.is-active-fav]:bg-[rgba(244,__63,__94,_!_0.14)] [&.is-active-fav]:!border-[#f43f5e] [&.is-active-fav]:!text-[#e11d48] [html.dark_&.is-active-fav]:!text-[#fb7185] ${pinnedMealId === featuredRecipe.id ? 'is-active-pin' : ''}`}
                    onClick={() => togglePinMeal(featuredRecipe.id)}
                    title={pinnedMealId === featuredRecipe.id ? 'إلغاء اعتماد وجبة اليوم' : 'تثبيت كوجبة اليوم 📌'}
                    aria-label="تثبيت وجبة اليوم"
                  >

                  </HomeButton>
                  <HomeButton icon={<Heart size={15} fill={featuredRecipe.isFavorite ? 'currentColor' : 'none'} />}
                    type="button"
                    className={`home-hero-icon-btn w-7 h-7 rounded-[8px] grid place-items-center bg-home-panel border border-solid border-home-border text-home-muted cursor-pointer [transition:all_.15s_ease] hover:border-home-accent hover:text-home-text hover:[transform:scale(1.05)] [&.is-active-pin]:bg-[rgba(234,__179,__8,_!_0.16)] [&.is-active-pin]:!border-[#facc15] [&.is-active-pin]:!text-[#b45309] [html.dark_&.is-active-pin]:!text-[#facc15] [&.is-active-fav]:bg-[rgba(244,__63,__94,_!_0.14)] [&.is-active-fav]:!border-[#f43f5e] [&.is-active-fav]:!text-[#e11d48] [html.dark_&.is-active-fav]:!text-[#fb7185] ${featuredRecipe.isFavorite ? 'is-active-fav' : ''}`}
                    onClick={() => void toggleFavorite(featuredRecipe)}
                    title={featuredRecipe.isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة ♥'}
                    aria-label="المفضلة"
                  >

                  </HomeButton>
                </div>
              </div>

              <h3 className="home-meal-hero-title text-[17px] font-extrabold m-0 leading-[1.35] [&_a]:text-home-text [&_a]:no-underline [&_a:hover]:text-home-accent">
                <Link to={`/home/recipes?recipe=${encodeURIComponent(featuredRecipe.id)}`}>
                  {featuredRecipe.title}
                </Link>
              </h3>

              <p className="home-meal-hero-desc text-[11.5px] text-home-muted leading-[1.5] m-0 overflow-hidden text-ellipsis whitespace-nowrap">
                {featuredRecipe.ingredients.length
                  ? `المكونات: ${featuredRecipe.ingredients.slice(0, 5).map(i => i.name).join(' • ')}`
                  : 'أكلة مسجلة في مفضلتك المنزلية.'}
              </p>

              {/* أزرار التفاعل الموحدة في نفس السطر تماماً */}
              <div className="home-meal-hero-actions !flex !items-center !gap-1.5 !mt-1 !w-full [&>*]:!flex-[1_1_0] [&>*]:!min-w-0 max-[768.01px]:!mt-1.5 max-[768.01px]:!w-full max-[768.01px]:!flex max-[768.01px]:!gap-1.5">
                <Link
                  to={`/home/recipes?recipe=${encodeURIComponent(featuredRecipe.id)}`}
                  className="home-primary-button home-hero-action-btn inline-flex items-center gap-2 font-bold no-underline bg-home-button border border-solid border-home-button text-home-button-text hover:bg-home-button-hover [.home-quick-add_&]:min-h-9 [.home-quick-add_&]:p-[6px_14px] [.home-quick-add_&]:rounded-[10px] [.home-quick-add_&]:text-[13px] max-[600.01px]:[.home-inline-empty_&]:w-full max-[600.01px]:[.home-quick-add_&]:p-[10px_12px] !text-[11.5px] !min-h-[33px] !p-[5px_8px] !rounded-[8px] !whitespace-nowrap !overflow-hidden !text-ellipsis !justify-center max-[768.01px]:!text-[11px] max-[768.01px]:!min-h-[33px] max-[768.01px]:!p-[5px_6px] max-[768.01px]:!flex-[1_1_0] max-[768.01px]:!min-w-0"
                >
                  <span>عرض الوصفة</span>
                  <ArrowLeft size={14} />
                </Link>

                <HomeButton variant="secondary"
                  type="button"
                  className="home-secondary-button home-hero-action-btn inline-flex items-center gap-2 font-bold no-underline bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px] !text-[11.5px] !min-h-[33px] !p-[5px_8px] !rounded-[8px] !whitespace-nowrap !overflow-hidden !text-ellipsis !justify-center max-[768.01px]:!text-[11px] max-[768.01px]:!min-h-[33px] max-[768.01px]:!p-[5px_6px] max-[768.01px]:!flex-[1_1_0] max-[768.01px]:!min-w-0"
                  onClick={randomizeMeal}
                  title="اقتراح أكلة بديلة عشوائية من المفضلة"
                >
                  <Dices size={14} />
                  <span>اقترح غيرها</span>
                </HomeButton>

                {featuredRecipe.ingredients.length > 0 && (
                  <HomeButton variant="secondary"
                    type="button"
                    className="home-secondary-button home-hero-action-btn inline-flex items-center gap-2 font-bold no-underline bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px] !text-[11.5px] !min-h-[33px] !p-[5px_8px] !rounded-[8px] !whitespace-nowrap !overflow-hidden !text-ellipsis !justify-center max-[768.01px]:!text-[11px] max-[768.01px]:!min-h-[33px] max-[768.01px]:!p-[5px_6px] max-[768.01px]:!flex-[1_1_0] max-[768.01px]:!min-w-0"
                    disabled={busy === 'ingredients'}
                    onClick={() => void sendIngredientsToShopping(featuredRecipe)}
                    title="نقل مقادير هذه الطبخة لقائمة المشتريات"
                  >
                    <ShoppingBasket size={14} />
                    <span>نقل للمشتريات</span>
                  </HomeButton>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="home-inline-empty max-[600.01px]:flex-wrap max-[600.01px]:gap-[11px] max-[600.01px]:[&>div]:min-w-45">
            <BookOpen size={28} />
            <div>
              <h3>لا توجد وصفات بعد</h3>
              <p>سجّل أكلاتك المفضلة لتظهر لك اقتراحات الوجبات يوميًا بضغطة زر.</p>
            </div>
            <Link to="/home/recipes?new=1" className="home-primary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-button border border-solid border-home-button text-home-button-text hover:bg-home-button-hover [.home-quick-add_&]:min-h-9 [.home-quick-add_&]:p-[6px_14px] [.home-quick-add_&]:rounded-[10px] [.home-quick-add_&]:text-[13px] max-[600.01px]:[.home-inline-empty_&]:w-full max-[600.01px]:[.home-quick-add_&]:p-[10px_12px]">
              إضافة أول وصفة
            </Link>
          </div>
        )}

        {/* شريط مصغر للأكلات المقترحة الأخرى */}
        {recipes.length > 1 && (
          <div className="home-other-recipes-row mt-3.5 border-t border-solid border-t-home-border pt-3">
            <span className="home-other-recipes-label text-[11.5px] font-bold text-home-muted flex items-center gap-[5px] mb-2">
              <UtensilsCrossed size={14} /> مقترحات أخرى تناسب اليوم:
            </span>
            <div className="home-other-recipes-list grid grid-cols-[repeat(auto-fill,__minmax(180px,__1fr))] gap-2">
              {recipes
                .filter(r => r.id !== featuredRecipe?.id)
                .slice(0, 4)
                .map(r => (
                  <Link
                    key={r.id}
                    to={`/home/recipes?recipe=${encodeURIComponent(r.id)}`}
                    className="home-mini-recipe-card flex items-center gap-2 p-[7px_10px] bg-home-raised border border-solid border-home-border rounded-[10px] no-underline text-home-text [transition:border-color_.15s] hover:border-home-accent [&_strong]:text-[12px] [&_strong]:font-bold [&_strong]:block [&_strong]:overflow-hidden [&_strong]:text-ellipsis [&_strong]:whitespace-nowrap [&_small]:text-[10.5px] [&_small]:text-home-muted"
                  >
                    <span className="home-mini-mark text-[20px] shrink-0">
                      {MEAL_TYPES.find(t => r.mealTypes.includes(t.id))?.icon ?? '🍽️'}
                    </span>
                    <div className="min-w-0">
                      <strong>{r.title}</strong>
                      <small>{r.durationMinutes ? `${r.durationMinutes} دقيقة` : 'سهلة'}</small>
                    </div>
                  </Link>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* العمودان السفليان: المشتريات + المطلوب اليوم */}
      <div className="home-overview-columns grid grid-cols-2 gap-4.5 items-stretch w-full max-[768.01px]:!grid-cols-1 max-[768.01px]:!w-full max-[768.01px]:!gap-3.5">
        {/* كارت المشتريات */}
        <section className="home-panel home-overview-col-panel max-[600.01px]:p-[17px_14px] max-[600.01px]:rounded-[16px] [.home-space_&]:rounded-home-panel [.home-space_&]:p-4.5 max-[600.01px]:[.home-space_&]:p-3.5 flex flex-col min-h-65">
          <div className="home-panel-heading !flex !items-start !justify-between !gap-3.5 !mb-3 !w-full [&>div]:flex-1 [&>div]:min-w-0 [&_h2]:!text-[19px] [&_h2]:!font-extrabold [&_h2]:!m-[2px_0_0] [&_h2]:!leading-[1.4] [&_p]:!text-[12px] [&_p]:!text-home-muted [&_p]:!m-[3px_0_0] [&_p]:!leading-[1.5] max-[600.01px]:[&_h2]:text-[21px] [.home-space_&]:!bg-transparent [.home-space_&]:!shadow-none [.home-space_&_h2]:text-[20px]">
            <div>
              <span className="home-eyebrow text-[12px] text-home-green font-bold flex items-center gap-[7px] max-[600.01px]:[.home-header_&]:text-[10px] max-[600.01px]:[.home-welcome_p:not(&)]:text-[12px] max-[767.01px]:[.home-header_&]:hidden">
                <ShoppingBasket size={16} /> المشتريات
              </span>
              <h2>احتياجات المنزل</h2>
            </div>
            <Link className="home-text-link home-all-recipes-link [.home-panel-heading_&]:!whitespace-nowrap [.home-panel-heading_&]:!inline-flex [.home-panel-heading_&]:!items-center [.home-panel-heading_&]:!gap-[5px] [.home-panel-heading_&]:!shrink-0 [.home-panel-heading_&]:!text-[11.5px] [.home-panel-heading_&]:!font-bold [.home-panel-heading_&]:!p-[5px_11px] [.home-panel-heading_&]:!rounded-[9px] [.home-panel-heading_&]:!bg-home-raised [.home-panel-heading_&]:!border [.home-panel-heading_&]:!border-solid [.home-panel-heading_&]:!border-home-border [.home-panel-heading_&]:!text-home-accent [.home-panel-heading_&]:!no-underline [.home-panel-heading_&]:!min-h-8 [.home-panel-heading_&]:mt-0.5 [.home-panel-heading_&]:![transition:all_.15s_ease] [.home-panel-heading_&:hover]:!bg-home-selection [.home-panel-heading_&:hover]:!border-home-accent max-[600.01px]:[.home-panel-heading_&]:text-[11px] max-[600.01px]:[.home-panel-heading_&]:gap-1 !whitespace-nowrap !inline-flex !items-center !gap-[5px] !shrink-0 !text-[11.5px] !font-bold !p-[5px_11px] !rounded-[9px] !bg-home-raised !border !border-solid !border-home-border !text-home-accent !no-underline !min-h-8 mt-0.5 ![transition:all_.15s_ease] hover:!bg-home-selection hover:!border-home-accent" to="/home/shopping">
              <span>فتح القائمة ({shopping.length})</span>
              <ArrowLeft size={16} />
            </Link>
          </div>

          {/* شريط الإضافة والفلترة في نفس الصف */}
          <div className="home-shopping-action-row flex items-center gap-2 w-full mb-3 max-[600.01px]:!gap-1.5">
            <HomeCompactSearch
              mode={shoppingFilter}
              onModeChange={setShoppingFilter}
              modeLabel="تصفية المشتريات"
              modeOptions={[
                { value: 'pending', label: `لم يُشترَ (${pendingShopping.length})` },
                { value: 'completed', label: `تم الشراء (${completedShopping.length})` },
                { value: 'all', label: `الكل (${allShoppingTasks.length})` }
              ]}
              value={shoppingDraft}
              onChange={setShoppingDraft}
              placeholder="أضف طلبًا سريعًا…"
              addButton
              shortcut=""
              selectWidth={145}
              maxLength={150}
              loading={!!busy}
              onAdd={addQuickShopItem}
              className="home-shopping-quick-add [.home-shopping-action-row_&]:flex-1 [.home-shopping-action-row_&]:min-w-0 [.home-shopping-action-row_&]:!mb-0 max-[600.01px]:!mb-0"
            />
          </div>

          {displayedShopping.length ? (
            <div
              className={`home-short-list-wrap relative w-full [&::before]:[content:''] [&::before]:absolute [&::before]:left-0 [&::before]:right-0 [&::before]:h-5 [&::before]:[pointer-events:none] [&::before]:z-[3] [&::before]:opacity-[0] [&::before]:[transition:opacity_.18s_ease] [&::before]:top-0 [&::before]:[background:linear-gradient(to_bottom,_var(--home-panel),_transparent)] [&::after]:[content:''] [&::after]:absolute [&::after]:left-0 [&::after]:right-0 [&::after]:h-5 [&::after]:[pointer-events:none] [&::after]:z-[3] [&::after]:opacity-[0] [&::after]:[transition:opacity_.18s_ease] [&::after]:bottom-0 [&::after]:[background:linear-gradient(to_top,_var(--home-panel),_transparent)] [&.has-shadow-top::before]:opacity-[1] [&.has-shadow-bottom::after]:opacity-[1] ${shoppingScroll.top ? 'has-shadow-top' : ''} ${
                shoppingScroll.bottom ? 'has-shadow-bottom' : ''
              }`}
            >
              <ul
                ref={shoppingListRef}
                onScroll={updateShoppingScroll}
                className="home-short-list-scrollable list-none p-0 m-0 max-h-[225px] overflow-y-auto ![scrollbar-width:none] ![-ms-overflow-style:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:!hidden"
              >
                {displayedShopping.map(item => {
                  const qtyBadge = formatShoppingQuantityBadge(item);
                  const state = deriveShoppingState(item);
                  const isDone = item.isBought || state === 'stocked';
                  return (
                    <li
                      key={item.id}
                      className={`home-short-list-item flex items-center p-[8px_2px] border-b border-solid border-b-home-border [transition:opacity_.15s_ease] [&:last-child]:[border-bottom:0] ${isDone ? 'is-task-done' : ''}`}
                    >
                      <HomeCompletion
                        checked={isDone}
                        aria-label={isDone ? `إلغاء شراء ${item.title}` : `شراء ${item.title}`}
                        disabled={!!busy}
                        onChange={() => void toggleShopItem(item)}
                        title={isDone ? 'انقر لإلغاء الشطب' : 'انقر للشطب عند الشراء'}
                      />
                      <div className="home-short-list-item-content flex items-center justify-between gap-2 flex-1 min-w-0">
                        <span className="home-short-item-title [.home-short-list-item.is-task-done_&]:line-through [.home-short-list-item.is-task-done_&]:opacity-[0.55] [.home-short-list-item.is-task-done_&]:text-home-muted text-[13px] font-semibold text-home-text overflow-hidden text-ellipsis whitespace-nowrap">{item.title}</span>
                        {qtyBadge && (
                          <span className="home-shopping-qty-badge ms-auto shrink-0 text-[11px] font-bold p-[2px_8px] rounded-[6px] bg-home-raised border border-solid border-home-border text-home-accent">{qtyBadge}</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div className="home-empty-card flex flex-col items-center justify-center text-center p-[24px_14px] flex-1 gap-1.5 text-home-muted [&_h4]:text-[14px] [&_h4]:font-bold [&_h4]:text-home-text [&_h4]:m-0 [&_p]:text-[11.5px] [&_p]:m-0 [&_p]:max-w-60 [&_p]:leading-[1.5]">
              <div className="home-empty-check-icon w-11 h-11 rounded-home-panel bg-[rgba(180,__199,__151,__0.16)] text-home-green grid place-items-center mb-1">
                <ShoppingBasket size={24} />
              </div>
              <h4>
                {shoppingFilter === 'completed'
                  ? 'لا توجد مشتريات مكتملة اليوم'
                  : 'قائمة المشتريات خالية'}
              </h4>
              <p>
                {shoppingFilter === 'completed'
                  ? 'الأغراض التي تشتريها وتشطبها تظهر هنا.'
                  : 'كل احتياجات البيت متوفرة ومسجلة.'}
              </p>
              {shoppingFilter !== 'completed' && (
                <Link to="/home/shopping" className="home-secondary-button home-empty-action-btn inline-flex items-center justify-center gap-2 rounded-home-control font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px] mt-2 !text-[11.5px] !min-h-8.5 !p-[5px_12px]">
                  <Plus size={14} /> إضافة احتياجات للمنزل
                </Link>
              )}
            </div>
          )}
        </section>

        {/* كارت إدارة أعمال المنزل */}
        <section className="home-panel home-overview-col-panel max-[600.01px]:p-[17px_14px] max-[600.01px]:rounded-[16px] [.home-space_&]:rounded-home-panel [.home-space_&]:p-4.5 max-[600.01px]:[.home-space_&]:p-3.5 flex flex-col min-h-65">
          <div className="home-panel-heading !flex !items-start !justify-between !gap-3.5 !mb-3 !w-full [&>div]:flex-1 [&>div]:min-w-0 [&_h2]:!text-[19px] [&_h2]:!font-extrabold [&_h2]:!m-[2px_0_0] [&_h2]:!leading-[1.4] [&_p]:!text-[12px] [&_p]:!text-home-muted [&_p]:!m-[3px_0_0] [&_p]:!leading-[1.5] max-[600.01px]:[&_h2]:text-[21px] [.home-space_&]:!bg-transparent [.home-space_&]:!shadow-none [.home-space_&_h2]:text-[20px]">
            <div>
              <span className="home-eyebrow text-[12px] text-home-green font-bold flex items-center gap-[7px] max-[600.01px]:[.home-header_&]:text-[10px] max-[600.01px]:[.home-welcome_p:not(&)]:text-[12px] max-[767.01px]:[.home-header_&]:hidden">
                <ListChecks size={16} /> إدارة المنزل
              </span>
              <h2>المطلوب اليوم</h2>
            </div>
            <Link className="home-text-link home-all-recipes-link [.home-panel-heading_&]:!whitespace-nowrap [.home-panel-heading_&]:!inline-flex [.home-panel-heading_&]:!items-center [.home-panel-heading_&]:!gap-[5px] [.home-panel-heading_&]:!shrink-0 [.home-panel-heading_&]:!text-[11.5px] [.home-panel-heading_&]:!font-bold [.home-panel-heading_&]:!p-[5px_11px] [.home-panel-heading_&]:!rounded-[9px] [.home-panel-heading_&]:!bg-home-raised [.home-panel-heading_&]:!border [.home-panel-heading_&]:!border-solid [.home-panel-heading_&]:!border-home-border [.home-panel-heading_&]:!text-home-accent [.home-panel-heading_&]:!no-underline [.home-panel-heading_&]:!min-h-8 [.home-panel-heading_&]:mt-0.5 [.home-panel-heading_&]:![transition:all_.15s_ease] [.home-panel-heading_&:hover]:!bg-home-selection [.home-panel-heading_&:hover]:!border-home-accent max-[600.01px]:[.home-panel-heading_&]:text-[11px] max-[600.01px]:[.home-panel-heading_&]:gap-1 !whitespace-nowrap !inline-flex !items-center !gap-[5px] !shrink-0 !text-[11.5px] !font-bold !p-[5px_11px] !rounded-[9px] !bg-home-raised !border !border-solid !border-home-border !text-home-accent !no-underline !min-h-8 mt-0.5 ![transition:all_.15s_ease] hover:!bg-home-selection hover:!border-home-accent" to="/home/tasks">
              <span>كل المهام</span>
              <ArrowLeft size={16} />
            </Link>
          </div>

          {due.length ? (
            <div
              className={`home-short-list-wrap relative w-full [&::before]:[content:''] [&::before]:absolute [&::before]:left-0 [&::before]:right-0 [&::before]:h-5 [&::before]:[pointer-events:none] [&::before]:z-[3] [&::before]:opacity-[0] [&::before]:[transition:opacity_.18s_ease] [&::before]:top-0 [&::before]:[background:linear-gradient(to_bottom,_var(--home-panel),_transparent)] [&::after]:[content:''] [&::after]:absolute [&::after]:left-0 [&::after]:right-0 [&::after]:h-5 [&::after]:[pointer-events:none] [&::after]:z-[3] [&::after]:opacity-[0] [&::after]:[transition:opacity_.18s_ease] [&::after]:bottom-0 [&::after]:[background:linear-gradient(to_top,_var(--home-panel),_transparent)] [&.has-shadow-top::before]:opacity-[1] [&.has-shadow-bottom::after]:opacity-[1] ${tasksScroll.top ? 'has-shadow-top' : ''} ${
                tasksScroll.bottom ? 'has-shadow-bottom' : ''
              }`}
            >
              <ul
                ref={tasksListRef}
                onScroll={updateTasksScroll}
                className="home-short-list-scrollable list-none p-0 m-0 max-h-[225px] overflow-y-auto ![scrollbar-width:none] ![-ms-overflow-style:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:!hidden"
              >
                {due.map(task => (
                  <li key={task.id} className="home-short-list-item flex items-center p-[8px_2px] border-b border-solid border-b-home-border [transition:opacity_.15s_ease] [&:last-child]:[border-bottom:0]">
                    <HomeCompletion
                      checked={false}
                      disabled={!!busy}
                      aria-label={`إكمال ${task.title}`}
                      onChange={() => void toggleTask(task)}
                      title="انقر لإكمال المهمة"
                    />
                    <div className="home-short-list-item-content flex items-center justify-between gap-2 flex-1 min-w-0">
                      <span className="home-short-item-title [.home-short-list-item.is-task-done_&]:line-through [.home-short-list-item.is-task-done_&]:opacity-[0.55] [.home-short-list-item.is-task-done_&]:text-home-muted text-[13px] font-semibold text-home-text overflow-hidden text-ellipsis whitespace-nowrap">{task.title}</span>
                      <span className="home-task-due-badge text-[10.5px] text-home-muted inline-flex items-center gap-[3px] bg-home-raised border border-solid border-home-border p-[1.5px_7px] rounded-[5px] ms-auto shrink-0">
                        <Clock3 size={11} />
                        {task.dueDate && task.dueDate < today
                          ? 'متأخرة'
                          : task.isRecurring
                          ? 'روتين اليوم'
                          : 'اليوم'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="home-empty-card flex flex-col items-center justify-center text-center p-[24px_14px] flex-1 gap-1.5 text-home-muted [&_h4]:text-[14px] [&_h4]:font-bold [&_h4]:text-home-text [&_h4]:m-0 [&_p]:text-[11.5px] [&_p]:m-0 [&_p]:max-w-60 [&_p]:leading-[1.5]">
              <div className="home-empty-check-icon w-11 h-11 rounded-home-panel bg-[rgba(180,__199,__151,__0.16)] text-home-green grid place-items-center mb-1">
                <Check size={24} />
              </div>
              <h4>جميع أعمال اليوم منجزة! ✨</h4>
              <p>لا توجد مهام مستحقة في البيت اليوم، استمتع بوقتك مع الأسرة.</p>
              <Link to="/home/tasks" className="home-secondary-button home-empty-action-btn inline-flex items-center justify-center gap-2 rounded-home-control font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px] mt-2 !text-[11.5px] !min-h-8.5 !p-[5px_12px]">
                <Plus size={14} /> إضافة مهمة منزلية
              </Link>
            </div>
          )}
        </section>
      </div>
    </HomeStack>
  );
}
``````

---

## File: `src/features/home/components/KitchenHeader.tsx`

```tsx
import { forwardRef, type ComponentRef, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { CookingPot } from 'lucide-react';
import { HomeButton, type HomeButtonProps } from './HomeButton';

export const KitchenActionButton = forwardRef<ComponentRef<typeof HomeButton>, HomeButtonProps>(({ className = '', variant = 'secondary', ...props }, ref) => {
  return <HomeButton ref={ref} {...props} variant={variant}
    className={'inline-flex min-h-home-control shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm font-bold whitespace-nowrap max-[600px]:px-2 max-[600px]:text-xs max-[359px]:px-1.5 ' + (variant === 'primary' ? 'max-[359px]:[&_svg]:hidden ' : '') + className} />;
});
KitchenActionButton.displayName = 'KitchenActionButton';

/** Recipe and inventory actions share one responsive kitchen header. */
export function KitchenHeader({ children }: { children: ReactNode }) {
  return <header className="flex w-full items-center justify-between gap-3 !bg-transparent pb-3.5 !shadow-none !backdrop-filter-none max-[600px]:gap-1.5">
    <div className="flex min-w-0 items-center gap-2 max-[600px]:flex-1">
      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-home-text max-[600px]:hidden"><CookingPot size={15} className="text-home-accent" /> المطبخ</span>
      <nav className="inline-flex items-center gap-1 rounded-full border border-home-border bg-home-panel p-1 max-[600px]:w-full max-[359px]:min-w-[120px]" aria-label="أقسام المطبخ">
        {[{ to: '/home/recipes', full: '🍲 أكلات البيت', short: '🍲 أكلات' }, { to: '/home/inventory', full: '🧊 خزين البيت', short: '🧊 خزين' }].map(item => <NavLink key={item.to} to={item.to}
          className={({ isActive }) => 'inline-flex items-center justify-center rounded-full px-3.5 py-1.5 text-sm font-bold whitespace-nowrap no-underline transition-colors max-[600px]:flex-1 max-[600px]:px-1.5 max-[600px]:text-xs ' + (isActive ? 'bg-home-selection text-home-selection-text' : 'text-home-muted hover:text-home-text')}>
          <span className="max-[600px]:hidden">{item.full}</span><span className="hidden max-[600px]:inline">{item.short}</span>
        </NavLink>)}
      </nav>
    </div>
    <div className="flex shrink-0 items-center gap-2 max-[600px]:gap-1">{children}</div>
  </header>;
}
``````

---

## File: `src/features/home/HomeUIProvider.tsx`

```tsx
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { App, ConfigProvider } from 'antd';
import { StyleProvider } from '@ant-design/cssinjs';
import arEG from 'antd/locale/ar_EG';
import { createHomeTheme } from './homeTheme';

export function HomeUIProvider({ children }: { children: ReactNode }) {
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light'));
  useEffect(() => {
    const observer = new MutationObserver(() => setLight(document.documentElement.classList.contains('light')));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  const homeTheme = useMemo(() => createHomeTheme(light), [light]);
  return <StyleProvider layer><ConfigProvider direction="rtl" locale={arEG} theme={homeTheme}>
    <App className="home-theme font-home text-home-text">{children}</App>
  </ConfigProvider></StyleProvider>;
}
``````

---

## File: `src/features/home/homeTheme.ts`

```ts
import { theme, type ThemeConfig } from 'antd';

/** Ant's color algorithms need resolved colors; Tailwind reads the same palette
 * directly. Namespaced root variables also reach dialogs rendered in body. */
export function createHomeTheme(light: boolean): ThemeConfig {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(`--home-${name}`).trim();
  const size = (name: string) => Number.parseFloat(token(name));
  return {
    algorithm: light ? theme.defaultAlgorithm : theme.darkAlgorithm,
    token: {
      colorPrimary: token('button'), colorSuccess: token('green'),
      colorBgContainer: token('input'), colorBgElevated: token('panel'), colorBgLayout: token('bg'),
      colorText: token('text'), colorTextSecondary: token('muted'), colorTextPlaceholder: token('muted'),
      colorBorder: token('border'), colorBorderSecondary: token('border'),
      borderRadius: size('radius-control'), controlHeight: size('control-height'),
      fontSize: size('font-size'), fontFamily: token('font-family'), zIndexPopupBase: 1300,
    },
    components: {
      Checkbox: { controlInteractiveSize: 22 },
      Button: { primaryColor: token('button-text'), primaryShadow: 'none', defaultBg: token('raised'), defaultColor: token('text'), defaultBorderColor: token('border'), fontWeight: 700 },
      Input: { activeShadow: `0 0 0 2px ${token('selection')}` },
      InputNumber: { activeShadow: `0 0 0 2px ${token('selection')}` },
      Select: { optionSelectedColor: token('selection-text'), optionSelectedBg: token('selection'), optionSelectedFontWeight: 700 },
      Table: { headerBg: token('raised'), cellPaddingBlock: 10 },
      Card: { colorBgContainer: token('panel') },
      Modal: { contentBg: token('panel'), headerBg: token('panel') },
      Drawer: { colorBgElevated: token('panel') },
    },
  };
}
``````

---

## File: `src/features/home/home.tokens.css`

```css
/* Single household palette, shared by Tailwind and Ant Design (including portals).
   Prefixed variables do not change the appearance of other spaces. */
:root {
  --home-bg: #211d19;
  --home-panel: #2d2722;
  --home-raised: #362e27;
  --home-border: #514438;
  --home-text: #f5eee5;
  --home-muted: #c2b3a3;
  --home-accent: #e3a27b;
  --home-green: #b4c797;
  --home-page: #191714;
  --home-input: #25201b;
  --home-selection: #443124;
  --home-selection-text: #f0b58e;
  --home-green-bg: #37412c;
  --home-green-border: #84946a;
  --home-green-text: #d5e4c0;
  --home-button: #e3a27b;
  --home-button-text: #291c13;
  --home-button-hover: #efb994;
  --home-error-bg: #452c26;
  --home-error-text: #ffd0bd;
  --home-radius-control: 12px;
  --home-radius-panel: 14px;
  --home-control-height: 44px;
  --home-font-size: 16px;
  --home-font-family: 'Tajawal', sans-serif;
}

html.light {
  --home-bg: #faf6ee;
  --home-panel: #fffdf8;
  --home-raised: #f1e8da;
  --home-border: #d7c8b6;
  --home-text: #352a20;
  --home-muted: #71604f;
  --home-accent: #9a4e2d;
  --home-green: #536c37;
  --home-page: #f0e8dc;
  --home-input: #f5efe5;
  --home-selection: #f2dfce;
  --home-selection-text: #834124;
  --home-green-bg: #e9efdd;
  --home-green-border: #9aaa80;
  --home-green-text: #40592c;
  --home-button: #a65332;
  --home-button-text: #fffaf4;
  --home-button-hover: #874024;
  --home-error-bg: #fbe7df;
  --home-error-text: #8b3424;
}

/* Tailwind 4 configuration. Values resolve at runtime for light/dark mode. */
@theme inline {
  --color-home-bg: var(--home-bg);
  --color-home-panel: var(--home-panel);
  --color-home-raised: var(--home-raised);
  --color-home-border: var(--home-border);
  --color-home-text: var(--home-text);
  --color-home-muted: var(--home-muted);
  --color-home-accent: var(--home-accent);
  --color-home-green: var(--home-green);
  --color-home-page: var(--home-page);
  --color-home-input: var(--home-input);
  --color-home-selection: var(--home-selection);
  --color-home-selection-text: var(--home-selection-text);
  --color-home-green-bg: var(--home-green-bg);
  --color-home-green-border: var(--home-green-border);
  --color-home-green-text: var(--home-green-text);
  --color-home-button: var(--home-button);
  --color-home-button-text: var(--home-button-text);
  --color-home-button-hover: var(--home-button-hover);
  --color-home-error-bg: var(--home-error-bg);
  --color-home-error-text: var(--home-error-text);
  --radius-home-control: var(--home-radius-control);
  --radius-home-panel: var(--home-radius-panel);
  --font-home: var(--home-font-family);
  --spacing-home-control: var(--home-control-height);
}
``````

---

## File: `src/features/home/home.css`

```css
/* Compatibility only: Ant internal elements and the legacy app shell.
   Household layout and component styles live in JSX className attributes. */
/*! tailwindcss v4.3.3 | MIT License | https://tailwindcss.com */
@layer properties;
.home-theme {
  color: var(--home-text);
  color-scheme: dark;
  font-family: var(--home-font-family);
}
.home-button.ant-btn>.ant-btn-content {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: inherit;
}
.home-theme {
  color-scheme: dark;
}
html.light .home-theme {
  color-scheme: light;
}
html.light .home-theme input.ant-input, html.light .home-theme textarea.ant-input {
  border-color: var(--home-border) !important;
  background-color: var(--home-input) !important;
  color: var(--home-text) !important;
}
html.light .home-theme input.ant-input::placeholder, html.light .home-theme textarea.ant-input::placeholder {
  color: var(--home-muted) !important;
}
html .home-theme .ant-input-affix-wrapper input.ant-input, html .home-theme .ant-select input {
  border-style: var(--tw-border-style) !important;
  border-width: 0px !important;
  background-color: transparent !important;
  padding: 0px !important;
  --tw-shadow: 0 0 #0000 !important;
  box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow) !important;
}
.home-theme .ant-input-affix-wrapper input.ant-input:focus-visible, .home-theme .ant-select input:focus-visible {
  outline: none !important;
}
html .home-theme :focus-visible {
  outline: 2px solid var(--home-accent) !important;
  outline-offset: 2px !important;
}
html .home-theme .ant-input-affix-wrapper input.ant-input:focus-visible, html .home-theme .ant-select input:focus-visible {
  outline: none !important;
}
.home-theme :is(.ant-input, .ant-input-affix-wrapper, .ant-select, .ant-picker) {
  min-width: 0px;
}
@media (max-width: 639px) {
  .home-theme .ant-modal-wrap:has(.home-modal) {
    display: flex;
    align-items: flex-end;
  }
  .home-modal.ant-modal {
    margin: 0px;
    max-width: 100% !important;
    padding-bottom: 0px;
  }
  .home-modal .ant-modal-container {
    border-bottom-right-radius: 0;
    border-bottom-left-radius: 0;
  }
}
.home-app {
  background-color: var(--home-page) !important;
}
.home-app>header {
  border-color: var(--home-border);
  background-color: var(--home-bg) !important;
}
.home-app>div[aria-hidden='true'] {
  opacity: .12;
}
.home-theme button {
  cursor: pointer;
  touch-action: manipulation;
}
.home-theme button:disabled {
  cursor: wait;
  opacity: .55;
}
.home-theme :focus-visible {
  outline: 3px solid var(--home-accent);
  outline-offset: 3px;
}
.home-shopping-select .ant-select-selector {
  display: flex !important;
  height: calc(var(--spacing, 0.25rem) * 9.5) !important;
  align-items: center !important;
  border-radius: var(--home-radius-control) !important;
  border-color: var(--home-border) !important;
  background-color: var(--home-input) !important;
  font-size: 12px !important;
  --tw-font-weight: var(--font-weight-semibold, 600) !important;
  font-weight: var(--font-weight-semibold, 600) !important;
  color: var(--home-text) !important;
  --tw-shadow: 0 0 #0000 !important;
  box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow) !important;
}
.home-shopping-select:hover .ant-select-selector {
  border-color: var(--home-accent) !important;
}
.home-shopping-select.ant-select-focused .ant-select-selector {
  border-color: var(--home-accent) !important;
  --tw-shadow: 0 0 #0000 !important;
  box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow) !important;
}
.home-theme input::placeholder, .home-theme textarea::placeholder {
  color: var(--home-muted);
  opacity: 1;
}
.home-theme select option {
  background-color: var(--home-panel);
  color: var(--home-text);
}
@media (max-width:600px) {
  .home-shopping-select .ant-select-selector {
    height: calc(var(--spacing, 0.25rem) * 9) !important;
    border-radius: 10px !important;
    padding: 0 4px !important;
    font-size: 10.5px !important;
  }
  .home-shopping-select .ant-select-selection-item {
    padding-inline-end: calc(var(--spacing, 0.25rem) * 3.5) !important;
    font-size: 10.5px !important;
  }
  .home-shopping-select .ant-select-arrow {
    inset-inline-end: calc(var(--spacing, 0.25rem) * 1) !important;
    font-size: 9px !important;
  }
}
@media (prefers-reduced-motion:reduce) {
  .home-theme * {
    scroll-behavior: auto !important;
    transition: none !important;
    animation: none !important;
  }
}
html.light .home-app, html.light .home-theme {
  color-scheme: light;
}
html.light .home-theme .liquid-glass-card {
  border-color: var(--home-border) !important;
  background-color: var(--home-panel) !important;
  --tw-shadow: 0 0 #0000 !important;
  box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow) !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
  transform: none !important;
}
html.light .home-theme .text-white, html.light .home-theme .text-slate-100, html.light .home-theme .text-slate-200, html.light .home-theme .text-slate-300 {
  color: var(--home-text) !important;
}
html.light .home-theme .text-slate-400, html.light .home-theme .text-slate-500 {
  color: var(--home-muted) !important;
}
html.light .home-theme .text-amber-300, html.light .home-theme .text-amber-400 {
  color: var(--home-accent) !important;
}
.home-navbar {
  border-color: var(--home-border) !important;
  background-color: var(--home-bg) !important;
  color: var(--home-text);
}
.home-navbar .liquid-glass-dock, .home-navbar .liquid-glass-pill, .home-mobile-dock .liquid-glass-dock {
  border-style: var(--tw-border-style) !important;
  border-width: 1px !important;
  --tw-border-style: solid !important;
  border-style: solid !important;
  border-color: var(--home-border) !important;
  background-color: var(--home-panel) !important;
  --tw-shadow: 0 0 #0000 !important;
  box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow) !important;
}
.home-navbar .liquid-glass-dock::before, .home-navbar .liquid-glass-dock::after, .home-mobile-dock .liquid-glass-dock::before, .home-mobile-dock .liquid-glass-dock::after {
  display: none !important;
}
.home-navbar .nav-active-indicator, .home-mobile-dock .dock-indicator {
  border-color: var(--home-border) !important;
  background-color: var(--home-selection) !important;
  --tw-shadow: 0 0 #0000 !important;
  box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow) !important;
}
.home-navbar nav button, .home-mobile-dock button {
  color: var(--home-muted) !important;
}
.home-navbar nav button[aria-current=page], .home-mobile-dock button[aria-current=page] {
  color: var(--home-accent) !important;
}
.home-navbar .text-white, .home-navbar .text-slate-200 {
  color: var(--home-text) !important;
}
.home-navbar .text-slate-400 {
  color: var(--home-muted) !important;
}
@media (max-width:767px) {
  .home-navbar>div {
    height: calc(var(--spacing, 0.25rem) * 13) !important;
    padding-inline: calc(var(--spacing, 0.25rem) * 3) !important;
  }
}
.home-theme .ant-input, .home-theme .ant-select, .home-theme .ant-picker {
  font-family: inherit;
}
.home-theme .ant-btn-primary {
  color: var(--home-button-text);
}
.home-theme .ant-input:focus-visible {
  outline: none;
}
html.light .home-app {
  background-color: var(--home-page) !important;
}
html.light .home-navbar {
  border-color: var(--home-border) !important;
  background-color: var(--home-bg) !important;
}
html.light .home-navbar .liquid-glass-dock, html.light .home-navbar .liquid-glass-pill, html.light .home-mobile-dock .liquid-glass-dock {
  border-color: var(--home-border) !important;
  background-color: var(--home-panel) !important;
  --tw-shadow: 0 0 #0000 !important;
  box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow) !important;
}
html.light .home-navbar nav button[aria-current=page], html.light .home-mobile-dock button[aria-current=page] {
  color: var(--home-accent) !important;
}
@property --tw-border-style {
  syntax: "*";
  inherits: false;
  initial-value: solid;
}
@property --tw-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-shadow-color {
  syntax: "*";
  inherits: false;
}
@property --tw-shadow-alpha {
  syntax: "<percentage>";
  inherits: false;
  initial-value: 100%;
}
@property --tw-inset-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-inset-shadow-color {
  syntax: "*";
  inherits: false;
}
@property --tw-inset-shadow-alpha {
  syntax: "<percentage>";
  inherits: false;
  initial-value: 100%;
}
@property --tw-ring-color {
  syntax: "*";
  inherits: false;
}
@property --tw-ring-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-inset-ring-color {
  syntax: "*";
  inherits: false;
}
@property --tw-inset-ring-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-ring-inset {
  syntax: "*";
  inherits: false;
}
@property --tw-ring-offset-width {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}
@property --tw-ring-offset-color {
  syntax: "*";
  inherits: false;
  initial-value: #fff;
}
@property --tw-ring-offset-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-font-weight {
  syntax: "*";
  inherits: false;
}
@layer properties {
  @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))) {
    *, ::before, ::after, ::backdrop {
      --tw-border-style: solid;
      --tw-shadow: 0 0 #0000;
      --tw-shadow-color: initial;
      --tw-shadow-alpha: 100%;
      --tw-inset-shadow: 0 0 #0000;
      --tw-inset-shadow-color: initial;
      --tw-inset-shadow-alpha: 100%;
      --tw-ring-color: initial;
      --tw-ring-shadow: 0 0 #0000;
      --tw-inset-ring-color: initial;
      --tw-inset-ring-shadow: 0 0 #0000;
      --tw-ring-inset: initial;
      --tw-ring-offset-width: 0px;
      --tw-ring-offset-color: #fff;
      --tw-ring-offset-shadow: 0 0 #0000;
      --tw-font-weight: initial;
    }
  }
}
``````

---

## File: `src/features/home/components/HomeButton.tsx`

```tsx
import { forwardRef, type ComponentRef } from 'react';
import { Button, type ButtonProps } from 'antd';

export type HomeButtonProps = Omit<ButtonProps, 'type' | 'variant'> & {
  type?: 'button' | 'submit' | 'reset';
  variant?: 'primary' | 'secondary' | 'text' | 'danger';
};

/** Household sizing for controls that use Ant's native button API. */
export const HomeAntButton = forwardRef<ComponentRef<typeof Button>, ButtonProps>(
  ({ className = '', children, icon, ...props }, ref) => {
    const iconOnly = Boolean(icon) && !children;
    return (
    <Button ref={ref}
      icon={icon}
      className={`home-button min-h-home-control h-auto whitespace-normal [&_svg]:shrink-0 max-[600px]:!h-auto max-[600px]:!min-h-[33px] max-[600px]:!rounded-lg max-[600px]:!px-2 max-[600px]:!py-[5px] max-[600px]:!text-[11px] max-[600px]:!leading-5 max-[600px]:!gap-1.5 max-[600px]:[&_svg]:!size-3.5 ${iconOnly ? 'home-icon-action !h-home-control !w-home-control !min-w-home-control shrink-0 !p-0 max-[600px]:!h-[33px] max-[600px]:!w-[33px] max-[600px]:!min-w-[33px] max-[600px]:!p-0' : 'max-[600px]:min-w-0 max-[600px]:max-w-full'} ${className}`.trim()} {...props}
    >{children}</Button>
    );
  },
);
HomeAntButton.displayName = 'HomeAntButton';

/** Preserve HTML form submission behavior while sharing Ant button sizing. */
export const HomeButton = forwardRef<ComponentRef<typeof Button>, HomeButtonProps>(
  ({ type = 'button', variant = 'text', ...props }, ref) => (
    <HomeAntButton ref={ref} htmlType={type}
      type={variant === 'primary' ? 'primary' : variant === 'text' ? 'text' : 'default'}
      danger={variant === 'danger'} {...props} />
  ),
);
HomeButton.displayName = 'HomeButton';
``````

---

## File: `src/features/home/components/HomeInputs.tsx`

```tsx
import { HomeAntButton as Button } from './HomeButton';
import React, { forwardRef } from 'react';
import { Input, Select, type InputProps, type InputRef, type SelectProps } from 'antd';
import type { TextAreaProps } from 'antd/es/input';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { Plus, Search } from 'lucide-react';

/* =========================================================================
   1. HomeInput: Base unified text input with Ant Design & Tailwind styling
   ========================================================================= */

export type HomeInputProps = InputProps;

export const HomeInput = forwardRef<InputRef, HomeInputProps>(
  ({ className = '', ...props }, ref) => {
    return (
      <Input
        ref={ref}
        className={`home-unified-input min-w-0 ${className}`.trim()}
        {...props}
      />
    );
  }
);
HomeInput.displayName = 'HomeInput';

/* =========================================================================
   2. HomeSearchInput: Specialized search input with search icon & clear button
   ========================================================================= */

export interface HomeSearchInputProps extends HomeInputProps {
  shortcut?: string;
}

export const HomeSearchInput = forwardRef<InputRef, HomeSearchInputProps>(
  ({ prefix, placeholder, shortcut = '/', className = '', ...props }, ref) => {
    const defaultPlaceholder = shortcut ? `${placeholder ?? 'بحث…'} (${shortcut})` : placeholder ?? 'بحث…';

    return (
      <HomeInput
        ref={ref}
        type="search"
        allowClear
        prefix={prefix ?? <Search size={15} className="text-home-muted shrink-0 me-1" />}
        placeholder={defaultPlaceholder}
        aria-keyshortcuts={shortcut}
        className={`home-search-input [.inventory-library_.inventory-filters_&_input]:!bg-transparent ${className}`.trim()}
        {...props}
      />
    );
  }
);
HomeSearchInput.displayName = 'HomeSearchInput';

/* =========================================================================
   3. HomeCompactSearch: responsive input + select + optional add action
   ========================================================================= */

export interface HomeCompactSearchProps<T extends string = string> {
  mode: T;
  onModeChange: (mode: T) => void;
  modeOptions: { value: T; label: React.ReactNode }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  inputRef?: React.Ref<InputRef>;
  className?: string;
  selectWidth?: number | string;
  shortcut?: string;
  addButton?: boolean | React.ReactNode;
  onAdd?: (value: string) => void;
  loading?: boolean;
  maxLength?: number;
  modeLabel?: string;
  mobileCompact?: boolean;
}

export const HomeCompactSearch = <T extends string,>({
  mode,
  onModeChange,
  modeOptions,
  value,
  onChange,
  placeholder,
  inputRef,
  className = '',
  selectWidth = 120,
  shortcut = '/',
  addButton = false,
  onAdd,
  loading = false,
  maxLength,
  modeLabel,
  mobileCompact = false
}: HomeCompactSearchProps<T>) => {
  const submit = () => {
    if (value.trim() && !loading) onAdd?.(value.trim());
  };
  return (
    <div className={`home-compact-search w-full min-w-0 items-center gap-2 [.pantry-search-row_&]:flex-1 ${mobileCompact ? 'max-sm:gap-1.5' : ''} ${addButton ? 'grid grid-cols-[minmax(0,1fr)_auto] sm:flex' : 'flex'} ${className}`.trim()}>
      <Select<T>
        aria-label={modeLabel}
        value={mode}
        onChange={onModeChange}
        options={modeOptions}
        popupMatchSelectWidth={false}
        style={{ width: selectWidth }}
        className={`home-compact-select shrink-0 ${mobileCompact ? 'max-sm:!w-[104px] max-sm:min-h-11 max-sm:text-sm' : ''} ${addButton ? 'max-sm:col-span-full max-sm:w-full!' : ''}`}
      />
      <Input
        ref={inputRef}
        type={addButton ? 'text' : 'search'}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={shortcut ? `${placeholder ?? ''} (${shortcut})` : placeholder}
        prefix={!addButton && <Search size={15} className="text-home-muted shrink-0 me-1" />}
        aria-label={placeholder}
        disabled={loading}
        maxLength={maxLength}
        onPressEnter={e => {
          if (addButton && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        allowClear
        aria-keyshortcuts={shortcut}
        className={`home-compact-input min-w-0 flex-1 ${mobileCompact ? 'max-sm:min-h-11 max-sm:px-2 max-sm:[&_input]:text-base' : ''}`}
      />
      {addButton && (
          <Button
            type="primary"
            className="home-compact-add-button"
            icon={<Plus size={14} />}
            loading={loading}
            disabled={!value.trim() || loading || !onAdd}
            onClick={submit}
          >
            {addButton === true ? 'إضافة' : addButton}
          </Button>
      )}
    </div>
  );
};

/* =========================================================================
   4. HomeSelect: Unified dropdown styled with Ant Design & Tailwind
   ========================================================================= */

export type HomeSelectProps<T = string> = SelectProps<T>;

export const HomeSelect = <T,>({ className = '', style, ...props }: HomeSelectProps<T>) => {
  return (
    <Select<T>
      className={`home-unified-select min-w-0 ${className}`.trim()}
      style={style}
      popupMatchSelectWidth={false}
      {...props}
    />
  );
};

/* =========================================================================
   5. HomeTextArea: Multiline unified input
   ========================================================================= */

export const HomeTextArea = forwardRef<TextAreaRef, TextAreaProps>(
  ({ className = '', ...props }, ref) => {
    return (
      <Input.TextArea
        ref={ref}
        className={`home-unified-textarea min-w-0 ${className}`.trim()}
        {...props}
      />
    );
  }
);
HomeTextArea.displayName = 'HomeTextArea';
``````

---

## File: `src/features/home/components/HomeLayouts.tsx`

```tsx
import type { HTMLAttributes } from 'react';

/** Shared layout patterns; page-specific layout stays with its page. */
export function HomeFieldGrid({ children, className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 ${className}`} {...props}>{children}</div>;
}

export function HomeStack({ children, className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`flex min-w-0 flex-col gap-4 ${className}`} {...props}>{children}</div>;
}

export function HomePanel({ children, className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-home-panel border border-home-border bg-home-panel ${className}`} {...props}>{children}</div>;
}
``````

---

## File: `src/features/home/HomeSection.tsx`

```tsx
import type { ReactNode } from 'react';
export function HomeSection({ title, subtitle, actions, children, className = '' }: { icon?: ReactNode; title: string; subtitle?: string; badge?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={'min-w-0 ' + className}>
    <header className="mb-4 flex items-center justify-between gap-4 !rounded-home-control border border-home-border !bg-home-panel p-4 !shadow-none !backdrop-filter-none max-[600px]:p-3">
      <div><h2 className="m-0 text-[22px] leading-normal font-extrabold">{title}</h2>{subtitle && <p className="mt-1 text-sm leading-relaxed text-home-muted">{subtitle}</p>}</div>
      {actions}
    </header>
    <div>{children}</div>
  </section>;
}
``````

---

## File: `src/features/home/components/HomeModal.tsx`

```tsx
import { useRef, type KeyboardEventHandler, type ReactNode } from 'react';
import { Modal } from 'antd';

/** Common focus management, RTL portal theme and responsive dialog surface. */
export function HomeModal({ open, onClose, title, children, width = 540, className = '', onKeyDown, keyboard = true }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode;
  width?: number; className?: string; onKeyDown?: KeyboardEventHandler<HTMLDivElement>; keyboard?: boolean;
}) {
  const content = useRef<HTMLDivElement>(null);
  return <Modal open={open} onCancel={onClose} footer={null} closable={false}
    title={<span className="sr-only">{title}</span>}
    className="home-modal" rootClassName="home-theme" width={width}
    centered mask={{ closable: false }} keyboard={keyboard}
    classNames={{ header: 'sr-only', body: 'flex min-h-0 flex-col', container: 'overflow-hidden' }}
    styles={{ container: { padding: 0 } }}
    afterOpenChange={visible => {
      if (visible) {
        const field = content.current?.querySelector<HTMLElement>('input:not([type="checkbox"]):not(:disabled), textarea:not(:disabled)');
        (field ?? content.current?.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
      }
    }}
  ><div ref={content} dir="rtl" className={`home-modal-content flex min-h-0 max-h-[calc(100dvh_-_48px)] flex-col [&>header]:shrink-0 [&>footer]:shrink-0 [&>form]:min-h-0 max-[639.01px]:max-h-[92dvh] ${className}`} onKeyDown={onKeyDown}>{children}</div></Modal>;
}
``````

---

## File: `src/features/home/HomeConfirm.tsx`

```tsx
import { HomeAntButton as Button } from './components/HomeButton';
import { Modal, Space, Typography } from 'antd';

export function HomeConfirm({ open, title, description, confirmText, onConfirm, onCancel, busy = false }: {
  open: boolean; title: string; description: string; confirmText: string;
  onConfirm: () => void | Promise<void>; onCancel: () => void; busy?: boolean;
}) {
  return <Modal open={open} centered width={440} zIndex={1800} className="home-theme home-confirm-dialog" title={title} closable={false} maskClosable={false} onCancel={() => { if (!busy) onCancel(); }} footer={<Space wrap><Button danger loading={busy} onClick={() => void onConfirm()}>{confirmText}</Button><Button autoFocus type="primary" disabled={busy} onClick={onCancel}>متابعة الإدخال</Button></Space>}><Typography.Paragraph style={{ marginTop: 18, fontSize: 15 }}>{description}</Typography.Paragraph></Modal>;
}
``````

---

## File: `src/features/home/HomeWorkflowDialog.tsx`

```tsx
import type { ReactNode } from 'react';
import { HomeModal } from './components/HomeModal';

export function HomeWorkflowDialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return <HomeModal open={open} onClose={onClose} title={title} className="overflow-y-auto">{children}</HomeModal>;
}
``````

---

## File: `src/features/home/HomeSelect.tsx`

```tsx
import { Children, isValidElement, type ReactNode } from 'react';
import { Select } from 'antd';

/** Keep existing home form values while using the same themed library dropdown. */
export function HomeSelect({ value, children, disabled, onChange, className }: {
  value?: string | number; children: ReactNode; disabled?: boolean; className?: string;
  onChange?: (event: { target: { value: string } }) => void;
}) {
  const options = Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>(child)) return [];
    return [{ value: String(child.props.value ?? child.props.children ?? ''), label: child.props.children, disabled: child.props.disabled }];
  });
  return <Select className={`w-full ${className ?? ''}`} value={value === undefined ? undefined : String(value)} disabled={disabled} options={options} onChange={next => onChange?.({ target: { value: next } })} />;
}
``````

---

## File: `src/features/home/components/HomeCompletion.tsx`

```tsx
import { Checkbox, type CheckboxProps } from 'antd';

/** One accessible completion control for household tasks and shopping. */
export function HomeCompletion({ className = '', ...props }: Omit<CheckboxProps, 'children'>) {
  return <Checkbox className={`home-task-checkbox !flex min-h-home-control min-w-home-control items-center justify-center ${className}`.trim()} {...props} />;
}
``````

---

## File: `src/features/home/components/QuickInlineAdd.tsx`

```tsx
import { HomeButton } from './HomeButton';
import { HomeInput as HomeTextField } from './HomeInputs';
import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';

export interface QuickInlineAddProps {
  placeholder?: string;
  buttonText?: string;
  maxLength?: number;
  loading?: boolean;
  onAdd: (value: string) => Promise<void> | void;
  className?: string;
  autoFocus?: boolean;
}

export function QuickInlineAdd({
  placeholder = 'أضف عنصراً سريعاً…',
  buttonText = 'إضافة',
  maxLength = 150,
  loading = false,
  onAdd,
  className = '',
  autoFocus = false
}: QuickInlineAddProps) {
  const [value, setValue] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || loading) return;
    setValue('');
    await onAdd(trimmed);
  };

  return (
    <form
      className={`home-quick-inline-form flex items-center gap-1.5 mb-3 bg-home-input border border-solid border-home-border rounded-home-control p-[3px_5px] min-h-9.5 [box-sizing:border-box] overflow-hidden ![outline:none] !shadow-none [transition:border-color_.15s_ease] focus-within:border-home-accent focus-within:![outline:none] focus-within:!shadow-none max-[600.01px]:!min-h-9 max-[600.01px]:!p-[2px_4px] max-[600.01px]:!rounded-[10px] ${className}`.trim()}
      onSubmit={handleSubmit}
    >
      <HomeTextField
        type="text"
        value={value}
        onChange={e => setValue(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={loading}
        autoFocus={autoFocus}
        className="w-full"
        aria-label={placeholder}
      />
      <HomeButton variant="primary"
        type="submit"
        className="home-quick-inline-btn inline-flex items-center justify-center gap-1 p-[6px_14px] rounded-[8px] bg-home-button text-home-button-text [border:0] text-[12px] font-bold cursor-pointer shrink-0 ![outline:none] !shadow-none [transition:all_.15s_ease] [&:focus]:![outline:none] [&:focus]:!shadow-none focus-visible:![outline:none] focus-visible:!shadow-none [&:hover:not(:disabled)]:bg-home-button-hover disabled:opacity-[0.5] disabled:cursor-not-allowed"
        disabled={!value.trim() || loading}
      >
        <Plus size={14} />
        <span>{buttonText}</span>
      </HomeButton>
    </form>
  );
}
``````

---

## File: `src/features/home/components/KeyboardShortcutsModal.tsx`

```tsx
import { HomeButton } from './HomeButton';
import { X, Keyboard } from 'lucide-react';
import { HomeModal } from './HomeModal';

export interface ShortcutItem {
  keys: string[];
  description: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  shortcuts?: ShortcutItem[];
}

const DEFAULT_SHORTCUTS: ShortcutItem[] = [
  { keys: ['/'], description: 'البحث السريع' },
  { keys: ['N'], description: 'إضافة أكلة / صنف جديد' },
  { keys: ['[', ']'], description: 'التبديل بين أكلات البيت وخزين البيت' },
  { keys: ['F'], description: 'تفعيل / إلغاء فلتر المفضلة' },
  { keys: ['R'], description: 'اقتراح أكلة عشوائية 🎲' },
  { keys: ['Ctrl', 'Enter'], description: 'حفظ النموذج فوراً' },
  { keys: ['Esc'], description: 'إغلاق أي نافذة مفتوحة' },
  { keys: ['?'], description: 'عرض دليل الاختصارات' }
];

export function KeyboardShortcutsModal({ isOpen, onClose, shortcuts = DEFAULT_SHORTCUTS }: Props) {
  if (!isOpen) return null;

  return (



        <HomeModal open={isOpen} onClose={onClose} title={'اختصارات لوحة المفاتيح'} width={540} className="home-shortcuts-dialog bg-home-panel border border-solid border-home-border [box-shadow:0_20px_60px_rgba(0,_0,_0,_0.3)] flex flex-col overflow-hidden">
          <header className="home-shortcuts-header flex items-center justify-between p-[14px_18px] border-b border-solid border-b-home-border">
            <div className="home-shortcuts-title-wrap flex items-center gap-2 text-[15px] font-extrabold text-home-text">
              <Keyboard size={18} className="text-amber-500" />
              <h2>اختصارات لوحة المفاتيح</h2>
            </div>
            <HomeButton icon={<X size={18} />}
              type="button"
              onClick={onClose}
              className="home-icon-button w-11 h-11 grid place-items-center bg-transparent border border-solid border-transparent rounded-home-control text-home-muted hover:bg-home-raised hover:text-home-text"
              aria-label="إغلاق"
            >

            </HomeButton>
          </header>

          <div className="home-shortcuts-body p-[14px_18px] max-h-[60vh] overflow-y-auto">
            <ul className="home-shortcuts-list list-none p-0 m-0 flex flex-col gap-2">
              {shortcuts.map((sc, i) => (
                <li key={i} className="home-shortcuts-row flex items-center justify-between gap-3 p-[6px_0] border-b border-dashed border-b-home-border [&:last-child]:[border-bottom:0]">
                  <span className="home-shortcuts-desc text-[13px] text-home-text font-semibold">{sc.description}</span>
                  <div className="home-shortcuts-keys flex items-center gap-1">
                    {sc.keys.map((k, ki) => (
                      <kbd key={ki} className="home-shortcuts-kbd inline-flex items-center justify-center p-[2px_7px] min-w-6 h-6 font-[inherit] text-[11px] font-bold rounded-[6px] bg-home-raised border border-solid border-home-border [box-shadow:0_1px_0_var(--home-border)] text-home-accent">{k}</kbd>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <footer className="home-shortcuts-footer p-[10px_18px] border-t border-solid border-t-home-border bg-home-raised text-center text-[11.5px] text-home-muted">
            <small>يمكنك الضغط على <strong>Esc</strong> للإغلاق في أي وقت.</small>
          </footer>
        </HomeModal>


  );
}
``````

---

## File: `src/features/home/recipes/RecipeLibrary.tsx`

```tsx
import { KitchenHeader, KitchenActionButton } from '../components/KitchenHeader';
import { HomeButton } from '../components/HomeButton';
import { Card } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, Clock3, Heart, Plus, Search, Sparkles } from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { MEAL_TYPES, defaultRecipeFilters, filterRecipes, safeMediaUrl, type Recipe, type RecipeFilters } from './recipeModel';
import { toggleRecipeFavorite } from './recipeRepository';
import { RecipeDialog } from './RecipeDialog';
import { KeyboardShortcutsModal } from '../components/KeyboardShortcutsModal';
import { HomeCompactSearch, HomeSelect } from '../components/HomeInputs';
import './recipes.css';

function RecipeCard({ recipe, open, favorite }: { recipe: Recipe; open: () => void; favorite: () => void }) {
  const [failed, setFailed] = useState(false);
  let image = '';
  try { image = safeMediaUrl(recipe.imageUrl); } catch { /* Hide unsafe imported links. */ }
  useEffect(() => setFailed(false), [recipe.imageUrl]);

  const hasImage = Boolean(image && !failed);

  return (
    <Card className="recipe-card relative !border !border-solid !border-home-border !rounded-[16px] !bg-home-panel overflow-hidden [transition:all_.2s_ease] [box-shadow:0_1px_3px_rgba(0,0,0,0.03)] hover:[transform:translateY(-2px)] hover:[box-shadow:0_8px_24px_rgba(0,0,0,0.06)] hover:!border-home-accent [&_h2]:text-[15px] [&_h2]:font-extrabold [&_h2]:leading-[1.35] [&_h2]:m-[0_0_6px] [&_h2]:text-home-text [&_h2]:wrap-anywhere [&_p]:text-[12px] [&_p]:text-[var(--recipe-muted)] [&_p]:m-[0_0_10px] [&_p]:[display:-webkit-box] [&_p]:[-webkit-line-clamp:2] [&_p]:[-webkit-box-orient:vertical] [&_p]:overflow-hidden [&_p]:leading-[1.45] max-[600.01px]:[&_h2]:text-[14px] max-[600.01px]:[&_h2]:m-[0_0_4px]" styles={{ body: { padding: 0 } }}>
      <button type="button" className="recipe-card-open flex flex-col w-full h-full text-start [border:0] [background:none] [color:inherit] p-0 max-[600.01px]:grid max-[600.01px]:grid-cols-[110px_1fr]" onClick={open} aria-label={'عرض وصفة ' + recipe.title}>
        <div className={`recipe-card-cover relative w-full h-[155px] overflow-hidden bg-home-raised [&.has-img_img]:w-full [&.has-img_img]:h-full [&.has-img_img]:object-cover [&.has-img_img]:[transition:transform_.3s_ease] [&.has-img_img]:block [.recipe-card:hover_&.has-img_img]:[transform:scale(1.04)] max-[768.01px]:h-35 max-[600.01px]:h-full max-[600.01px]:min-h-30 ${hasImage ? 'has-img' : 'no-img'}`}>
          {hasImage ? (
            <img
              src={image}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
            />
          ) : (
            <div className="recipe-card-placeholder w-full h-full flex items-center justify-center [background:linear-gradient(135deg,_rgba(227,_162,_123,_0.16)_0%,_rgba(180,_199,_151,_0.14)_100%)]">
              <span className="recipe-placeholder-icon text-[46px] [filter:drop-shadow(0_2px_8px_rgba(0,0,0,0.08))]" aria-hidden="true">
                {MEAL_TYPES.find(type => recipe.mealTypes.includes(type.id))?.icon ?? '🍽️'}
              </span>
            </div>
          )}

        </div>
        <div className="recipe-card-content p-[12px_14px_14px] flex flex-col flex-1 max-[600.01px]:p-[10px_12px]">
          <div className="recipe-chips flex items-center gap-[5px] flex-wrap mb-1.5">
            {MEAL_TYPES.filter(type => recipe.mealTypes.includes(type.id)).map(type => (
              <span className="recipe-tag text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-green-bg text-home-green-text border border-solid border-home-green-border" key={type.id}>
                {type.icon} {type.label}
              </span>
            ))}
            {!recipe.mealTypes.length && <span className="recipe-tag text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-green-bg text-home-green-text border border-solid border-home-green-border">لأي وقت</span>}
          </div>
          <h2>{recipe.title}</h2>
          <p>
            {recipe.ingredients.length
              ? recipe.ingredients.slice(0, 4).map(item => item.name).join(' • ')
              : 'أضف المكونات وطريقة التحضير لاحقًا'}
          </p>
          <div className="recipe-meta flex items-center gap-3 text-[var(--recipe-muted)] text-[11px] font-semibold mt-auto border-t border-solid border-t-home-border pt-2 [&_span]:inline-flex [&_span]:items-center [&_span]:gap-1">
            {recipe.durationMinutes !== null && (
              <span>
                <Clock3 size={12} /> {recipe.durationMinutes} دقيقة
              </span>
            )}
            {recipe.isLight && <span>🌿 خفيفة</span>}
          </div>
        </div>
      </button>
          <HomeButton icon={<Heart size={16} fill={recipe.isFavorite ? 'currentColor' : 'none'} />}
            type="button"
            className={`recipe-card-favorite absolute top-2.5 left-2.5 z-[2] bg-[rgba(255,_255,_255,_0.88)] [backdrop-filter:blur(8px)] [border:1px_solid_rgba(0,_0,_0,_0.08)] w-8 h-8 flex items-center justify-center rounded-full text-home-muted [transition:all_.15s_ease] [html.dark_&]:bg-[rgba(33,_29,_25,_0.82)] [html.dark_&]:border-[rgba(255,_255,_255,_0.12)] [html.dark_&]:text-home-muted hover:[transform:scale(1.1)] hover:text-[#f43f5e] [&.is-fav]:!text-[#f43f5e] [&.is-fav]:!bg-[rgba(244,_63,_94,_0.14)] [&.is-fav]:!border-[rgba(244,_63,_94,_0.3)] ${recipe.isFavorite ? 'is-fav' : ''}`}
            aria-label={(recipe.isFavorite ? 'إزالة من المفضلة: ' : 'إضافة للمفضلة: ') + recipe.title}
            aria-pressed={recipe.isFavorite}
            onClick={e => {
              e.stopPropagation();
              favorite();
            }}
          >

          </HomeButton>
    </Card>
  );
}

const PAGE_SIZE = 12;

export function RecipeLibrary() {
  const navigate = useNavigate();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<RecipeFilters>(() => ({ ...defaultRecipeFilters, meal: MEAL_TYPES.find(type => type.id === params.get('meal'))?.id ?? 'all' }));
  const [searchMode, setSearchMode] = useState<'title' | 'ingredients'>('title');
  const [selection, setSelection] = useState<Recipe | 'new' | null>(null);
  const linkedOpened = useRef(false);
  useEffect(()=>{if(linkedOpened.current||loading)return;const id=params.get('recipe');if(params.get('new')==='1'){linkedOpened.current=true;setSelection('new');}else if(id){linkedOpened.current=true;const found=recipes.find(r=>r.id===id);if(found)setSelection(found);else setError('الوصفة المرتبطة لم تعد متاحة.');}},[params,recipes,loading]);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const search = useRef<import('antd').InputRef>(null);
  const add = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const subscription = liveQuery(() => db.recipes.toArray()).subscribe({ next: rows => { setRecipes(rows); setLoading(false); }, error: () => { setError('تعذر تحميل الوصفات. أعد فتح الصفحة.'); setLoading(false); } });
    return () => subscription.unsubscribe();
  }, []);

  const visible = useMemo(() => filterRecipes(recipes, filters), [recipes, filters]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters]);

  const displayed = useMemo(() => visible.slice(0, visibleCount), [visible, visibleCount]);
  const hasMore = visible.length > visibleCount;

  useEffect(() => {
    if (selection) return;
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || target.closest('input,textarea,select,[contenteditable="true"],[role="dialog"]')) return;
      if (event.key === '/') {
        event.preventDefault();
        search.current?.focus();
      } else if (event.key.toLowerCase() === 'n') {
        event.preventDefault();
        setSelection('new');
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setFilters(prev => ({ ...prev, favorites: !prev.favorites }));
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        if (visible.length > 0) {
          const randomRecipe = visible[Math.floor(Math.random() * visible.length)];
          setSelection(randomRecipe);
        }
      } else if (event.key === '[' || event.key === ']') {
        event.preventDefault();
        navigate('/home/inventory');
      } else if (event.key === '?') {
        event.preventDefault();
        setShowShortcuts(prev => !prev);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [selection, visible, navigate]);

  const favorite = async (id: string) => { try { await toggleRecipeFavorite(id); } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر تعديل المفضلة.'); } };
  const close = () => { if(params.get('returnTo')==='nutrition'){navigate('/health/nutrition');return;} setSelection(null); requestAnimationFrame(() => add.current?.focus()); };

  useEffect(() => {
    if (loading) return;
    const requested = params.get('recipe');
    if (params.get('new') === '1') setSelection('new');
    else if (requested) { const found = recipes.find(recipe => recipe.id === requested); if (found) setSelection(found); else setMessage('هذه الوصفة لم تعد موجودة.'); }
    if (requested || params.has('new')) { const next = new URLSearchParams(params); next.delete('recipe'); next.delete('new'); setParams(next, { replace: true }); }
  }, [loading, params, recipes, setParams]);

  return (
    <section className="recipe-library [--recipe-ink:var(--home-text)] [--recipe-muted:var(--home-muted)] [--recipe-border:var(--home-border)] [--recipe-accent:var(--home-accent)] text-[var(--recipe-ink)] font-[inherit] text-[14px] leading-[1.6] [color-scheme:inherit] bg-transparent p-0 min-h-[55vh] max-w-320 m-auto flex flex-col gap-4 [&_button]:cursor-pointer [&_button]:touch-manipulation [&_button]:font-[inherit] [&_button:disabled]:opacity-[.55] [&_button:disabled]:cursor-wait [&_:focus-visible]:[outline:2px_solid_var(--home-accent)] [&_:focus-visible]:[outline-offset:2px]" dir="rtl">
      <KitchenHeader>
          {visible.length > 0 && (
            <KitchenActionButton variant="secondary"
              type="button"

              onClick={() => {
                const randomRecipe = visible[Math.floor(Math.random() * visible.length)];
                setSelection(randomRecipe);
              }}
              title="اقتراح أكلة عشوائية (R)"
              aria-label="اقتراح أكلة عشوائية"
            >
              <Sparkles size={15} />
              <span className="hidden-sm max-[600.01px]:!hidden">اقترح لي <span className="kitchen-kbd-cue max-[600.01px]:!hidden">(R)</span></span>
            </KitchenActionButton>
          )}
          <KitchenActionButton variant="primary"
            ref={add}
            type="button"

            onClick={() => setSelection('new')}
            title="إضافة أكلة جديدة (N)"
            aria-keyshortcuts="N"
          >
            <Plus size={16} />
            <span>إضافة أكلة</span>
          </KitchenActionButton>
          <KitchenActionButton variant="secondary"
            type="button"
            className="max-[600px]:hidden"
            onClick={() => setShowShortcuts(true)}
            title="اختصارات لوحة المفاتيح (?)"
            aria-label="اختصارات لوحة المفاتيح"
          >
            <kbd style={{ fontSize: 11, padding: '2px 5px', borderRadius: 4, background: 'var(--home-kbd-bg, rgba(0,0,0,0.06))' }}>?</kbd>
          </KitchenActionButton>
        </KitchenHeader>

      {/* تبويبات نوع الوجبة بتمرير سلس */}
      <div className="recipe-meal-tabs-wrap flex items-center overflow-x-auto [-webkit-overflow-scrolling:touch] [scrollbar-width:none] m-[-4px_0_0] p-[2px_0] [&::-webkit-scrollbar]:hidden">
        <nav className="recipe-meal-tabs inline-flex items-center gap-2 min-w-[max-content] [&_button]:inline-flex [&_button]:items-center [&_button]:gap-1.5 [&_button]:p-[6px_14px] [&_button]:rounded-full [&_button]:bg-home-panel [&_button]:border [&_button]:border-solid [&_button]:border-home-border [&_button]:text-home-muted [&_button]:text-[13px] [&_button]:font-semibold [&_button]:cursor-pointer [&_button]:whitespace-nowrap [&_button]:[transition:all_.15s_ease] [&_button:hover]:border-home-accent [&_button:hover]:text-home-text [&_button[aria-pressed='true']]:bg-home-button [&_button[aria-pressed='true']]:border-home-button [&_button[aria-pressed='true']]:text-home-button-text [&_button[aria-pressed='true']]:font-bold [&_button[aria-pressed='true']]:[box-shadow:0_1px_3px_rgba(0,_0,_0,_0.08)]" aria-label="نوع الوجبة">
          <HomeButton
            type="button"
            aria-pressed={filters.meal === 'all'}
            onClick={() => setFilters({ ...filters, meal: 'all' })}
          >
            🍽️ الكل ({recipes.length})
          </HomeButton>
          {MEAL_TYPES.map(type => {
            const count = recipes.filter(r => r.mealTypes.includes(type.id)).length;
            return (
              <HomeButton
                key={type.id}
                type="button"
                aria-pressed={filters.meal === type.id}
                onClick={() => setFilters({ ...filters, meal: type.id })}
              >
                {type.icon} {type.label} {count > 0 ? `(${count})` : ''}
              </HomeButton>
            );
          })}
        </nav>
      </div>

      <section className="recipe-search-panel bg-home-panel border border-solid border-home-border rounded-[16px] p-[8px_10px]" aria-label="البحث والفلترة">
        <div className="recipe-search-toolbar flex items-center justify-between gap-2.5 w-full max-[860.01px]:!flex-col max-[860.01px]:!items-stretch max-[860.01px]:!gap-2">
          <div className="recipe-search-toolbar-main flex-[1_1_260px] min-w-50 max-[860.01px]:!w-full max-[860.01px]:!flex-[none] max-[860.01px]:!min-w-0">
            <HomeCompactSearch
              mode={searchMode}
              onModeChange={(mode: 'title' | 'ingredients') => {
                setSearchMode(mode);
                if (mode === 'title') {
                  setFilters(f => ({ ...f, query: f.ingredients || f.query, ingredients: '' }));
                } else {
                  setFilters(f => ({ ...f, ingredients: f.query || f.ingredients, query: '' }));
                }
              }}
              modeOptions={[
                { value: 'title', label: '🍲 بالاسم' },
                { value: 'ingredients', label: '🥕 بالمكونات' }
              ]}
              value={searchMode === 'title' ? filters.query : filters.ingredients}
              onChange={val => {
                if (searchMode === 'title') {
                  setFilters(f => ({ ...f, query: val }));
                } else {
                  setFilters(f => ({ ...f, ingredients: val }));
                }
              }}
              placeholder={
                searchMode === 'title'
                  ? 'ابحث عن أكلة…'
                  : 'مكونات مفصولة بفاصلة (فراخ، جبن…)'
              }
              inputRef={search}
              selectWidth={120}
            />
          </div>

          <div className="recipe-search-toolbar-side inline-flex items-center gap-2 shrink-0 flex-nowrap max-[860.01px]:!w-full max-[860.01px]:!flex max-[860.01px]:!flex-row max-[860.01px]:!items-center max-[860.01px]:!justify-start max-[860.01px]:!overflow-x-auto max-[860.01px]:[-webkit-overflow-scrolling:touch] max-[860.01px]:[scrollbar-width:none] max-[860.01px]:pb-0.5 max-[860.01px]:!gap-1.5 max-[860.01px]:[&::-webkit-scrollbar]:hidden">
            <HomeSelect
              aria-label="ترتيب الأكلات"
              value={filters.sort}
              onChange={value => setFilters(f => ({ ...f, sort: value }))}
              options={[
                { value: 'recent', label: '⇅ آخر تعديل' },
                { value: 'title', label: '⇅ الاسم أبجديًا' },
                { value: 'duration', label: '⇅ الأسرع تحضيرًا' }
              ]}
              className="w-full"
            />

            <div className="recipe-toggle-flags inline-flex items-center gap-1.5 shrink-0 flex-nowrap" role="toolbar" aria-label="فلاتر سريعة">
              <HomeButton
                type="button"
                className={`recipe-toggle-chip inline-flex items-center gap-[5px] p-[6px_11px] h-10 rounded-[10px] bg-home-input border border-solid border-home-border text-home-muted text-[12px] font-bold cursor-pointer !whitespace-nowrap !shrink-0 [transition:all_.15s_ease] hover:border-home-accent hover:text-home-text [&.is-active]:!bg-home-selection [&.is-active]:!border-home-accent [&.is-active]:!text-home-selection-text [&.is-active]:font-bold [html.light_&.is-active]:!bg-[#f1e4d6] [html.light_&.is-active]:!text-[#9a4e2d] [html.light_&.is-active]:!border-[#9a4e2d] max-[860.01px]:!h-9.5 max-[860.01px]:!p-[0_9px] max-[860.01px]:!text-[11.5px] max-[600.01px]:!h-9 max-[600.01px]:!p-[0_8px] max-[600.01px]:!text-[11px] ${filters.favorites ? 'is-active' : ''}`}
                onClick={() => setFilters(f => ({ ...f, favorites: !f.favorites }))}
                aria-pressed={filters.favorites}
                title="تصفية بالمفضلة (F)"
              >
                <Heart size={13} fill={filters.favorites ? 'currentColor' : 'none'} />
                <span>المفضلة ({recipes.filter(r => r.isFavorite).length})</span>
              </HomeButton>
              <HomeButton
                type="button"
                className={`recipe-toggle-chip inline-flex items-center gap-[5px] p-[6px_11px] h-10 rounded-[10px] bg-home-input border border-solid border-home-border text-home-muted text-[12px] font-bold cursor-pointer !whitespace-nowrap !shrink-0 [transition:all_.15s_ease] hover:border-home-accent hover:text-home-text [&.is-active]:!bg-home-selection [&.is-active]:!border-home-accent [&.is-active]:!text-home-selection-text [&.is-active]:font-bold [html.light_&.is-active]:!bg-[#f1e4d6] [html.light_&.is-active]:!text-[#9a4e2d] [html.light_&.is-active]:!border-[#9a4e2d] max-[860.01px]:!h-9.5 max-[860.01px]:!p-[0_9px] max-[860.01px]:!text-[11.5px] max-[600.01px]:!h-9 max-[600.01px]:!p-[0_8px] max-[600.01px]:!text-[11px] ${filters.quick ? 'is-active' : ''}`}
                onClick={() => setFilters(f => ({ ...f, quick: !f.quick }))}
                aria-pressed={filters.quick}
                title="سريعة التحضير في 30 دقيقة أو أقل"
              >
                <Clock3 size={13} />
                <span>≤٣٠د ({recipes.filter(r => r.durationMinutes !== null && r.durationMinutes <= 30).length})</span>
              </HomeButton>
              <HomeButton
                type="button"
                className={`recipe-toggle-chip inline-flex items-center gap-[5px] p-[6px_11px] h-10 rounded-[10px] bg-home-input border border-solid border-home-border text-home-muted text-[12px] font-bold cursor-pointer !whitespace-nowrap !shrink-0 [transition:all_.15s_ease] hover:border-home-accent hover:text-home-text [&.is-active]:!bg-home-selection [&.is-active]:!border-home-accent [&.is-active]:!text-home-selection-text [&.is-active]:font-bold [html.light_&.is-active]:!bg-[#f1e4d6] [html.light_&.is-active]:!text-[#9a4e2d] [html.light_&.is-active]:!border-[#9a4e2d] max-[860.01px]:!h-9.5 max-[860.01px]:!p-[0_9px] max-[860.01px]:!text-[11.5px] max-[600.01px]:!h-9 max-[600.01px]:!p-[0_8px] max-[600.01px]:!text-[11px] ${filters.light ? 'is-active' : ''}`}
                onClick={() => setFilters(f => ({ ...f, light: !f.light }))}
                aria-pressed={filters.light}
                title="أكلات خفيفة وصحية"
              >
                <span>🌿</span>
                <span>خفيفة ({recipes.filter(r => r.isLight).length})</span>
              </HomeButton>
            </div>
          </div>
        </div>
      </section>

      <div className="recipe-result-heading flex justify-between items-center gap-2.5 text-[12.5px] text-[var(--recipe-muted)] font-semibold mt-[-4px]">
        <p aria-live="polite">
          {loading
            ? 'جارٍ تحميل الأكلات…'
            : hasMore
            ? `عرض ${displayed.length} من أصل ${visible.length} أكلة${filters.meal === 'all' ? ' لكل الأوقات' : ' مناسبة للوجبة'}`
            : `${visible.length} أكلة${filters.meal === 'all' ? ' لكل الأوقات' : ' مناسبة للوجبة'}`}
        </p>
        {(JSON.stringify(filters) !== JSON.stringify(defaultRecipeFilters) || searchMode !== 'title') && (
          <HomeButton
            type="button"
            className="recipe-text-button inline-flex items-center gap-1 text-[12px] font-bold text-[var(--recipe-accent)] [background:none] [border:0] p-[4px_6px] rounded-[6px] hover:bg-home-raised"
            onClick={() => {
              setFilters(defaultRecipeFilters);
              setSearchMode('title');
            }}
          >
            مسح البحث والفلاتر
          </HomeButton>
        )}
      </div>

      {message && <p role="status" className="recipe-success text-home-green-text bg-home-green-bg rounded-[8px] p-[8px_12px] text-[13px] mb-2">{message}</p>}
      {error && <p role="alert" className="recipe-error text-home-error-text bg-home-error-bg rounded-[8px] p-[8px_12px] text-[13px] mb-2">{error}</p>}

      {!loading && !error && !recipes.length ? (
        <section className="recipe-empty p-[40px_14px] text-center flex items-center flex-col gap-2.5 bg-home-panel border border-solid border-home-border rounded-[18px] [&_>_span]:text-[48px] [&_h2]:text-[18px] [&_h2]:font-extrabold [&_h2]:m-0 [&_p]:max-w-90 [&_p]:text-[var(--recipe-muted)] [&_p]:text-[13px] [&_p]:m-0">
          <span aria-hidden="true">🥘</span>
          <h2>أكلاتك المفضلة تبدأ من هنا</h2>
          <p>أضف اسم أكلة تحبها، وأكمل المكونات والتفاصيل متى شئت.</p>
          <HomeButton variant="primary" type="button" className="recipe-primary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid border-transparent whitespace-nowrap [transition:all_.15s_ease] bg-home-button text-home-button-text [box-shadow:0_1px_3px_rgba(0,0,0,0.06)] [&:hover:not(:disabled)]:bg-home-button-hover [&:hover:not(:disabled)]:[transform:translateY(-1px)] max-[600.01px]:p-[7px_12px] max-[600.01px]:text-[12px] max-[600.01px]:min-h-9" onClick={() => setSelection('new')}>
            <Plus size={18} /> إضافة أول أكلة
          </HomeButton>
        </section>
      ) : !loading && !visible.length && !error ? (
        <section className="recipe-empty p-[40px_14px] text-center flex items-center flex-col gap-2.5 bg-home-panel border border-solid border-home-border rounded-[18px] [&_>_span]:text-[48px] [&_h2]:text-[18px] [&_h2]:font-extrabold [&_h2]:m-0 [&_p]:max-w-90 [&_p]:text-[var(--recipe-muted)] [&_p]:text-[13px] [&_p]:m-0">
          <Search size={36} />
          <h2>لا توجد أكلات مطابقة</h2>
          <p>جرّب مكونات أقل أو أزل بعض الفلاتر.</p>
          <HomeButton variant="secondary"
            type="button"
            className="recipe-secondary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid whitespace-nowrap [transition:all_.15s_ease] border-[var(--recipe-border)] bg-home-panel text-[var(--recipe-ink)] [&:hover:not(:disabled)]:bg-home-raised [&:hover:not(:disabled)]:border-home-accent [&.is-active-filter]:bg-home-raised [&.is-active-filter]:border-home-accent"
            onClick={() => {
              setFilters(defaultRecipeFilters);
              setSearchMode('title');
            }}
          >
            عرض كل الأكلات
          </HomeButton>
        </section>
      ) : (
        <>
          <div className="recipe-grid grid grid-cols-[repeat(auto-fill,_minmax(260px,_1fr))] gap-4 max-[768.01px]:grid-cols-[repeat(auto-fill,_minmax(220px,_1fr))] max-[768.01px]:gap-3 max-[600.01px]:grid-cols-1 max-[600.01px]:gap-3">
            {displayed.map(recipe => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                open={() => setSelection(recipe)}
                favorite={() => void favorite(recipe.id)}
              />
            ))}
          </div>

          {hasMore && (
            <div className="recipe-show-more-wrap flex justify-center p-[16px_0_6px]">
              <HomeButton
                type="button"
                className="recipe-show-more-btn inline-flex items-center justify-center gap-2 min-h-10.5 p-[9px_24px] rounded-home-control bg-home-panel border border-solid border-home-border text-home-text text-[13.5px] font-bold cursor-pointer [transition:all_.15s_ease] [box-shadow:0_1px_3px_rgba(0,0,0,0.03)] hover:bg-home-raised hover:border-home-accent hover:text-home-accent hover:[transform:translateY(-1px)]"
                onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
              >
                <span>عرض المزيد من الأكلات (متبقي {visible.length - visibleCount})</span>
                <ChevronDown size={16} />
              </HomeButton>
            </div>
          )}
        </>
      )}

      {params.get('returnTo')==='nutrition'&&<HomeButton onClick={()=>navigate('/health/nutrition')}>العودة إلى نظامي الغذائي</HomeButton>}
      <footer className="recipe-library-footer border-t border-solid border-t-home-border pt-3.5 mt-5 text-[12px] text-[var(--recipe-muted)] flex flex-col gap-1">
        <p>
          {CURRENT_WORKSPACE === 'guest'
            ? 'الأكلات محفوظة على هذا الجهاز. يمكنك تضمينها في نسخة احتياطية من الإعدادات.'
            : 'أكلاتك متاحة دون اتصال، وتتزامن مع حسابك عند توفر الإنترنت.'}
        </p>
      </footer>

      {selection && (
        <RecipeDialog
          key={selection === 'new' ? 'new' : selection.id}
          creating={selection === 'new'}
          recipe={selection === 'new' ? undefined : selection}
          onClose={close}
          onSaved={text => {
            setMessage(text);
            setError('');
          }}
        />
      )}

      <KeyboardShortcutsModal
        isOpen={showShortcuts}
        onClose={() => setShowShortcuts(false)}
      />
    </section>
  );
}
``````

---

## File: `src/features/home/recipes/RecipeDialog.tsx`

```tsx
import { HomeFieldGrid } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { Checkbox as HomeCheckbox } from 'antd';
import { HomeInput as HomeTextField, HomeTextArea } from '../components/HomeInputs';
import { useState } from 'react';
import { HomeModal } from '../components/HomeModal';
import { Clock3, ExternalLink, Plus, Trash2, Users, X } from 'lucide-react';
import { MEAL_TYPES, emptyRecipe, safeMediaUrl, type Recipe, type RecipeDraft } from './recipeModel';
import { deleteRecipe, saveRecipe } from './recipeRepository';

export function RecipeDialog({ recipe, creating, onClose, onSaved }: { recipe?: Recipe; creating: boolean; onClose: () => void; onSaved: (message: string) => void }) {
  const [editing, setEditing] = useState(creating);
  const [draft, setDraft] = useState<RecipeDraft>(() => recipe ? { ...recipe, ingredients: recipe.ingredients.map(item => ({ ...item })), steps: [...recipe.steps] } : emptyRecipe());
  const [stepsText, setStepsText] = useState(recipe?.steps.join('\n') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<'discard' | 'delete' | null>(null);
  const [failedImage, setFailedImage] = useState(false);
  const initial = recipe ?? emptyRecipe();
  const dirty = editing && (JSON.stringify({ ...draft, steps: stepsText.split('\n') }) !== JSON.stringify({ ...initial, steps: initial.steps.length ? initial.steps : [''] }));
  const close = () => { if (busy) return; if (dirty) setConfirm('discard'); else onClose(); };
  const update = <K extends keyof RecipeDraft>(key: K, value: RecipeDraft[K]) => setDraft(current => ({ ...current, [key]: value }));
  const submit = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { await saveRecipe({ ...draft, steps: stepsText.split('\n') }, recipe); onSaved(recipe ? 'تم حفظ تغييرات الوصفة.' : 'تمت إضافة الوصفة.'); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحفظ. حاول تاني.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!recipe || busy) return;
    setBusy(true); setError('');
    try { await deleteRecipe(recipe); onSaved('تم حذف الوصفة.'); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحذف.'); setConfirm(null); }
    finally { setBusy(false); }
  };
  let image = '', video = '', draftImage = '';
  try { image = safeMediaUrl(recipe?.imageUrl ?? ''); } catch { /* Invalid legacy links are never rendered. */ }
  try { video = safeMediaUrl(recipe?.videoUrl ?? '', true); } catch { /* Invalid legacy links are never rendered. */ }
  try { draftImage = safeMediaUrl(draft.imageUrl); } catch { draftImage = ''; }
  return <>
      <HomeModal open={true} onClose={close} title={creating ? 'إضافة وصفة' : editing ? 'تعديل الوصفة' : recipe?.title ?? 'الوصفة'} width={760} className="recipe-dialog [--recipe-ink:var(--home-text)] [--recipe-muted:var(--home-muted)] [--recipe-border:var(--home-border)] [--recipe-accent:var(--home-accent)] text-[var(--recipe-ink)] font-[inherit] text-[14px] leading-[1.6] [color-scheme:inherit] bg-home-panel border border-solid border-home-border [box-shadow:0_24px_60px_rgba(0,_0,_0,_0.25)] flex flex-col overflow-hidden [&_button]:cursor-pointer [&_button]:touch-manipulation [&_button]:font-[inherit] [&_button:disabled]:opacity-[.55] [&_button:disabled]:cursor-wait [&_:focus-visible]:[outline:2px_solid_var(--home-accent)] [&_:focus-visible]:[outline-offset:2px] [&_fieldset]:[border:0] [&_fieldset]:p-0 [&_fieldset]:m-0 [&_legend]:font-bold [&_legend]:text-[13px] [&_legend]:mb-1.5 [&_legend]:w-full" onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && editing) { event.preventDefault(); void submit(); } }}>
        <header className="recipe-dialog-header [.home-theme_&]:!bg-home-panel [.home-theme_&]:!shadow-none flex justify-between items-start gap-3 p-[16px_20px] border-b border-solid border-b-home-border shrink-0 [&_h2]:text-[18px] [&_h2]:font-extrabold [&_h2]:m-0 [&_p]:text-[12px] [&_p]:text-[var(--recipe-muted)] [&_p]:m-[2px_0_0]">
          <div><h2>{creating ? 'إضافة وصفة' : editing ? 'تعديل الوصفة' : recipe?.title}</h2><p>{editing ? 'الاسم يكفي للحفظ. باقي التفاصيل اختيارية.' : 'المكونات وطريقة التحضير والتفاصيل المحفوظة.'}</p></div>
          <HomeButton icon={<X size={20} />} type="button" onClick={close} disabled={busy} className="recipe-icon-button w-8.5 h-8.5 inline-flex items-center justify-center border border-solid border-home-border rounded-[10px] bg-home-input text-[var(--recipe-ink)] [transition:all_.15s_ease] hover:border-home-accent hover:text-home-accent [.recipe-ingredient-row_&]:w-8.5 [.recipe-ingredient-row_&]:h-8.5 [.recipe-ingredient-row_&]:text-[#ef4444]" aria-label="إغلاق"></HomeButton>
        </header>
        {editing ? <form id="recipe-form" className="recipe-dialog-body min-h-0 overflow-y-auto overscroll-contain p-[18px_20px] flex flex-col gap-4 [&_h3]:text-[15px] [&_h3]:font-extrabold [&_h3]:m-[0_0_8px] [&_h3]:text-[var(--recipe-ink)]" onSubmit={event => { event.preventDefault(); void submit(); }}>
          <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]">اسم الوصفة <span aria-hidden="true">*</span><HomeTextField autoFocus required maxLength={160} value={draft.title} onChange={event => update('title', event.target.value)} placeholder="مثلاً: سندوتش فراخ بالفلفل" /></label>
          <fieldset><legend>نوع الوجبة <small>يمكن اختيار أكثر من وجبة أو تركها دون تصنيف</small></legend><div className="recipe-chips flex items-center gap-[5px] flex-wrap mb-1.5">{MEAL_TYPES.map(type => <HomeButton key={type.id} type="button" className="recipe-chip" aria-pressed={draft.mealTypes.includes(type.id)} onClick={() => update('mealTypes', draft.mealTypes.includes(type.id) ? draft.mealTypes.filter(item => item !== type.id) : [...draft.mealTypes, type.id])}>{type.icon} {type.label}</HomeButton>)}</div></fieldset>
          <fieldset><legend>المكونات <small>الكمية اختيارية — Enter يضيف سطر جديد</small></legend>
            <div className="recipe-ingredient-labels grid grid-cols-[minmax(0,_1.3fr)_minmax(0,_1fr)_34px] gap-2 text-[11.5px] font-bold text-[var(--recipe-muted)] mb-1"><span>المكون</span><span>الكمية / الوحدة</span></div>
            {draft.ingredients.map((ingredient, index) => <div key={index} className="recipe-ingredient-row grid grid-cols-[minmax(0,_1.3fr)_minmax(0,_1fr)_44px] gap-2 mt-1.5 items-center" onKeyDown={event => {
              if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && draft.ingredients.length < 100) { event.preventDefault(); update('ingredients', [...draft.ingredients, { name: '', quantity: '' }]); requestAnimationFrame(() => document.getElementById('ingredient-' + draft.ingredients.length)?.focus()); }
            }}>
              <HomeTextField id={'ingredient-' + index} aria-label={'المكون ' + (index + 1)} maxLength={160} value={ingredient.name} placeholder="بانيه" onChange={event => update('ingredients', draft.ingredients.map((item, i) => i === index ? { ...item, name: event.target.value } : item))} />
              <HomeTextField aria-label={'كمية المكون ' + (index + 1)} maxLength={120} value={ingredient.quantity} placeholder="نصف كيلو" onChange={event => update('ingredients', draft.ingredients.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} />
              <HomeButton icon={<X size={16} />} type="button" className="recipe-icon-button w-8.5 h-8.5 inline-flex items-center justify-center border border-solid border-home-border rounded-[10px] bg-home-input text-[var(--recipe-ink)] [transition:all_.15s_ease] hover:border-home-accent hover:text-home-accent [.recipe-ingredient-row_&]:w-8.5 [.recipe-ingredient-row_&]:h-8.5 [.recipe-ingredient-row_&]:text-[#ef4444]" aria-label={'حذف المكون ' + (index + 1)} onClick={() => update('ingredients', draft.ingredients.filter((_, i) => i !== index))}></HomeButton>
            </div>)}
            <HomeButton type="button" className="recipe-text-button inline-flex items-center gap-1 text-[12px] font-bold text-[var(--recipe-accent)] [background:none] [border:0] p-[4px_6px] rounded-[6px] hover:bg-home-raised" disabled={draft.ingredients.length >= 100} onClick={() => { update('ingredients', [...draft.ingredients, { name: '', quantity: '' }]); requestAnimationFrame(() => document.getElementById('ingredient-' + draft.ingredients.length)?.focus()); }}><Plus size={16} /> إضافة مكون</HomeButton>
          </fieldset>
          <details className="recipe-extra border border-solid border-home-border rounded-home-control p-[10px_14px] bg-home-raised [&_summary]:cursor-pointer [&_summary]:font-bold [&_summary]:text-[13px] [&_summary]:text-[var(--recipe-accent)]" open={!!recipe}><summary>طريقة التحضير وتفاصيل إضافية</summary><div className="recipe-extra-body flex flex-col gap-3.5 pt-3">
          <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]">طريقة التحضير <small>كل خطوة في سطر منفصل</small><HomeTextArea rows={4} maxLength={400000} value={stepsText} onChange={event => setStepsText(event.target.value)} placeholder={'نتبل الفراخ.\nنشوح الفلفل ونضيف الفراخ.\nنجهز السندوتشات.'} /></label>
          <HomeFieldGrid className="recipe-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1"><label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]">المدة بالدقائق<HomeTextField inputMode="numeric" type="number" min={1} max={1440} step={1} value={draft.durationMinutes ?? ''} onChange={event => update('durationMinutes', event.target.value === '' ? null : Number(event.target.value))} placeholder="اختياري" /></label><label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]">عدد الأفراد<HomeTextField inputMode="numeric" type="number" min={1} max={100} step={1} value={draft.servings ?? ''} onChange={event => update('servings', event.target.value === '' ? null : Number(event.target.value))} placeholder="اختياري" /></label></HomeFieldGrid>
          <HomeFieldGrid className="recipe-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1">
            <div className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]">
              <span>رابط الصورة</span>
              <HomeTextField
                dir="ltr"
                type="url"
                inputMode="url"
                maxLength={2048}
                value={draft.imageUrl}
                onChange={event => update('imageUrl', event.target.value)}
                placeholder="https://…"
              />
              {draftImage && (
                <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <img
                    src={draftImage}
                    alt="معاينة"
                    style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--home-border)' }}
                    onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                  />
                  <small style={{ color: 'var(--home-green-text)', fontSize: 11 }}>معاينة الرابط ✓</small>
                </div>
              )}
            </div>
            <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]">
              <span>رابط فيديو YouTube</span>
              <HomeTextField
                dir="ltr"
                type="url"
                inputMode="url"
                maxLength={2048}
                value={draft.videoUrl}
                onChange={event => update('videoUrl', event.target.value)}
                placeholder="https://youtu.be/…"
              />
            </label>
          </HomeFieldGrid>
          <label className="recipe-field flex flex-col gap-[5px] font-bold text-[13px] [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[var(--recipe-muted)]">ملاحظات<HomeTextArea rows={2} maxLength={8000} value={draft.notes} onChange={event => update('notes', event.target.value)} placeholder="بدائل، تجهيز من بليل، أو تعديل جربتوه…" /></label>
          </div></details>
          <div className="recipe-checks flex flex-wrap gap-4 text-[13px] font-semibold [&_label]:inline-flex [&_label]:items-center [&_label]:gap-1.5 [&_label]:cursor-pointer"><label><HomeCheckbox  checked={draft.isFavorite} onChange={event => update('isFavorite', event.target.checked)} /> إضافة إلى المفضلة</label><label><HomeCheckbox  checked={draft.isLight} onChange={event => update('isLight', event.target.checked)} /> وصفة خفيفة حسب اختيارك</label></div>
        </form> : <div className="recipe-dialog-body min-h-0 overflow-y-auto overscroll-contain p-[18px_20px] flex flex-col gap-4 [&_h3]:text-[15px] [&_h3]:font-extrabold [&_h3]:m-[0_0_8px] [&_h3]:text-[var(--recipe-ink)]">
          {image && !failedImage && <img className="recipe-detail-image w-full h-50 object-cover rounded-home-panel" src={image} alt={recipe?.title} referrerPolicy="no-referrer" onError={() => setFailedImage(true)} />}
          <div className="recipe-chips flex items-center gap-[5px] flex-wrap mb-1.5">{MEAL_TYPES.filter(type => recipe?.mealTypes.includes(type.id)).map(type => <span className="recipe-tag text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-green-bg text-home-green-text border border-solid border-home-green-border" key={type.id}>{type.icon} {type.label}</span>)}{recipe?.isLight && <span className="recipe-tag text-[10.5px] font-bold p-[2px_7px] rounded-[6px] bg-home-green-bg text-home-green-text border border-solid border-home-green-border">🌿 خفيفة</span>}</div>
          <div className="recipe-meta flex items-center gap-3 text-[var(--recipe-muted)] text-[11px] font-semibold mt-auto border-t border-solid border-t-home-border pt-2 [&_span]:inline-flex [&_span]:items-center [&_span]:gap-1">{recipe?.durationMinutes && <span><Clock3 size={16} /> {recipe.durationMinutes} دقيقة</span>}{recipe?.servings && <span><Users size={16} /> {recipe.servings} أفراد</span>}</div>
          <section><h3>المكونات</h3>{recipe?.ingredients.length ? <ul className="recipe-detail-ingredients list-none p-0 m-0 grid grid-cols-[repeat(auto-fill,_minmax(200px,_1fr))] gap-1.5 [&_li]:flex [&_li]:justify-between [&_li]:gap-2 [&_li]:p-[6px_10px] [&_li]:bg-home-input [&_li]:border [&_li]:border-solid [&_li]:border-home-border [&_li]:rounded-[8px] [&_li]:text-[12.5px] [&_strong]:text-[var(--recipe-accent)] [&_strong]:font-bold">{recipe.ingredients.map((item, i) => <li key={i}><span>{item.name}</span><strong>{item.quantity || 'حسب الحاجة'}</strong></li>)}</ul> : <p className="recipe-muted text-[var(--recipe-muted)] text-[13px]">لم تُضف المكونات بعد.</p>}</section>
          <section><h3>طريقة التحضير</h3>{recipe?.steps.length ? <ol className="recipe-steps list-none p-0 m-0 flex flex-col gap-2.5 [&_li]:flex [&_li]:gap-2.5 [&_li]:items-start [&_li_>_span]:w-6 [&_li_>_span]:h-6 [&_li_>_span]:shrink-0 [&_li_>_span]:rounded-full [&_li_>_span]:bg-home-green-bg [&_li_>_span]:text-home-green-text [&_li_>_span]:border [&_li_>_span]:border-solid [&_li_>_span]:border-home-green-border [&_li_>_span]:grid [&_li_>_span]:place-items-center [&_li_>_span]:text-[11.5px] [&_li_>_span]:font-extrabold [&_p]:m-[2px_0_0] [&_p]:text-[13px] [&_p]:leading-[1.5]">{recipe.steps.map((step, i) => <li key={i}><span>{i + 1}</span><p>{step}</p></li>)}</ol> : <p className="recipe-muted text-[var(--recipe-muted)] text-[13px]">ممكن تضيف الطريقة من تعديل الوصفة.</p>}</section>
          {recipe?.notes && <section className="recipe-note bg-home-raised rounded-home-control p-[12px_14px] text-[12.5px]"><h3>ملاحظات</h3><p className="whitespace-pre-wrap">{recipe.notes}</p></section>}
          {video && <a href={video} target="_blank" rel="noopener noreferrer" className="recipe-secondary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid whitespace-nowrap [transition:all_.15s_ease] border-[var(--recipe-border)] bg-home-panel text-[var(--recipe-ink)] [&:hover:not(:disabled)]:bg-home-raised [&:hover:not(:disabled)]:border-home-accent [&.is-active-filter]:bg-home-raised [&.is-active-filter]:border-home-accent"><ExternalLink size={16} /> مشاهدة الفيديو على YouTube</a>}
        </div>}
        <footer className="recipe-dialog-footer border-t border-solid border-t-home-border p-[12px_20px] bg-home-panel shrink-0">
          {error && <p className="recipe-error text-home-error-text bg-home-error-bg rounded-[8px] p-[8px_12px] text-[13px] mb-2" role="alert">{error}</p>}
          {confirm ? <div className="recipe-confirm flex items-center justify-between gap-3 bg-[rgba(239,_68,_68,_0.1)] [border:1px_solid_rgba(239,_68,_68,_0.3)] p-[8px_12px] rounded-[10px] [&_p]:m-0 [&_p]:text-[12.5px] [&_p]:font-bold" role="alert"><p>{confirm === 'delete' ? 'هل تريد حذف هذه الوصفة؟' : 'لديك تغييرات غير محفوظة. هل تريد تجاهلها؟'}</p><div className="recipe-chips flex items-center gap-[5px] flex-wrap mb-1.5"><HomeButton variant="danger" disabled={busy} type="button" className="recipe-danger rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid border-transparent whitespace-nowrap [transition:all_.15s_ease] bg-[#a63a2e] text-white [&:hover:not(:disabled)]:bg-[#8e2b20]" onClick={() => confirm === 'delete' ? void remove() : onClose()}>{confirm === 'delete' ? 'تأكيد الحذف' : 'تجاهل التعديلات'}</HomeButton><HomeButton variant="secondary" type="button" disabled={busy} className="recipe-secondary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid whitespace-nowrap [transition:all_.15s_ease] border-[var(--recipe-border)] bg-home-panel text-[var(--recipe-ink)] [&:hover:not(:disabled)]:bg-home-raised [&:hover:not(:disabled)]:border-home-accent [&.is-active-filter]:bg-home-raised [&.is-active-filter]:border-home-accent" onClick={() => setConfirm(null)}>رجوع</HomeButton></div></div> : <div className="recipe-footer-actions flex gap-2.5 items-center">
            {editing ? <><HomeButton variant="primary" key="save-recipe" type="submit" form="recipe-form" disabled={busy} className="recipe-primary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid border-transparent whitespace-nowrap [transition:all_.15s_ease] bg-home-button text-home-button-text [box-shadow:0_1px_3px_rgba(0,0,0,0.06)] [&:hover:not(:disabled)]:bg-home-button-hover [&:hover:not(:disabled)]:[transform:translateY(-1px)] max-[600.01px]:p-[7px_12px] max-[600.01px]:text-[12px] max-[600.01px]:min-h-9">{busy ? 'جاري الحفظ…' : 'حفظ الوصفة'}</HomeButton><span className="recipe-shortcut text-[11px] opacity-[.8]">Ctrl + Enter للحفظ</span><HomeButton variant="secondary" type="button" disabled={busy} className="recipe-secondary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid whitespace-nowrap [transition:all_.15s_ease] border-[var(--recipe-border)] bg-home-panel text-[var(--recipe-ink)] [&:hover:not(:disabled)]:bg-home-raised [&:hover:not(:disabled)]:border-home-accent [&.is-active-filter]:bg-home-raised [&.is-active-filter]:border-home-accent" onClick={close}>إلغاء</HomeButton></> : <><HomeButton variant="primary" key="edit-recipe" autoFocus type="button" className="recipe-primary rounded-home-control p-[8px_16px] min-h-10 inline-flex items-center justify-center gap-2 font-bold text-[13px] no-underline border border-solid border-transparent whitespace-nowrap [transition:all_.15s_ease] bg-home-button text-home-button-text [box-shadow:0_1px_3px_rgba(0,0,0,0.06)] [&:hover:not(:disabled)]:bg-home-button-hover [&:hover:not(:disabled)]:[transform:translateY(-1px)] max-[600.01px]:p-[7px_12px] max-[600.01px]:text-[12px] max-[600.01px]:min-h-9" onClick={event => { event.preventDefault(); setEditing(true); }}>تعديل الوصفة</HomeButton><HomeButton icon={<Trash2 size={19} />} type="button" className="recipe-icon-button recipe-delete w-8.5 h-8.5 inline-flex items-center justify-center border border-solid border-home-border rounded-[10px] bg-home-input text-[var(--recipe-ink)] [transition:all_.15s_ease] hover:border-home-accent hover:text-home-accent [.recipe-ingredient-row_&]:w-8.5 [.recipe-ingredient-row_&]:h-8.5 [.recipe-ingredient-row_&]:text-[#ef4444] [.recipe-footer-actions_&]:ms-auto [.recipe-footer-actions_&]:text-[#ef4444]" aria-label="حذف الوصفة" onClick={() => setConfirm('delete')}></HomeButton></>}
          </div>}
        </footer>
      </HomeModal></>;
}
``````

---

## File: `src/features/home/recipes/recipes.css`

```css
/* Compatibility only: Ant internal elements and the legacy app shell.
   Household layout and component styles live in JSX className attributes. */
/*! tailwindcss v4.3.3 | MIT License | https://tailwindcss.com */
@layer properties;
.recipe-library .ant-input, .recipe-library .ant-input-affix-wrapper, .recipe-library .ant-input-affix-wrapper input, .recipe-library .ant-select-selector, .recipe-library input:focus, .recipe-library input:focus-visible, .recipe-library .ant-input:focus, .recipe-library .ant-input:focus-visible, .recipe-library .ant-input-affix-wrapper input:focus, .recipe-library .ant-input-affix-wrapper input:focus-visible, .recipe-library .ant-select-selector:focus, .recipe-library .ant-select-selector:focus-visible, html.light .recipe-library input:focus-visible, html.light .recipe-library .ant-input:focus-visible, html.light .recipe-library .ant-input-affix-wrapper input:focus-visible {
  outline: none !important;
  outline-offset: 0 !important;
  --tw-shadow: 0 0 #0000 !important;
  box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow) !important;
}
.recipe-sort-select .ant-select-selector {
  display: flex !important;
  height: calc(var(--spacing, 0.25rem) * 10) !important;
  align-items: center !important;
  border-radius: 10px !important;
  border-style: var(--tw-border-style) !important;
  border-width: 1px !important;
  --tw-border-style: solid !important;
  border-style: solid !important;
  border-color: var(--home-border) !important;
  background-color: var(--home-input) !important;
  font-size: 12.5px !important;
  --tw-font-weight: var(--font-weight-bold, 700) !important;
  font-weight: var(--font-weight-bold, 700) !important;
  color: var(--home-text) !important;
  transition: border-color .15s ease !important;
}
.recipe-sort-select:hover .ant-select-selector {
  border-color: var(--home-accent) !important;
}
@media (max-width: 860px) {
  .recipe-sort-select .ant-select-selector {
    height: calc(var(--spacing, 0.25rem) * 9.5) !important;
    font-size: 11.5px !important;
  }
}
@media (max-width: 600px) {
  .recipe-sort-select .ant-select-selector {
    height: calc(var(--spacing, 0.25rem) * 9) !important;
    font-size: 11px !important;
  }
}
@property --tw-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-shadow-color {
  syntax: "*";
  inherits: false;
}
@property --tw-shadow-alpha {
  syntax: "<percentage>";
  inherits: false;
  initial-value: 100%;
}
@property --tw-inset-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-inset-shadow-color {
  syntax: "*";
  inherits: false;
}
@property --tw-inset-shadow-alpha {
  syntax: "<percentage>";
  inherits: false;
  initial-value: 100%;
}
@property --tw-ring-color {
  syntax: "*";
  inherits: false;
}
@property --tw-ring-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-inset-ring-color {
  syntax: "*";
  inherits: false;
}
@property --tw-inset-ring-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-ring-inset {
  syntax: "*";
  inherits: false;
}
@property --tw-ring-offset-width {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}
@property --tw-ring-offset-color {
  syntax: "*";
  inherits: false;
  initial-value: #fff;
}
@property --tw-ring-offset-shadow {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
@property --tw-border-style {
  syntax: "*";
  inherits: false;
  initial-value: solid;
}
@property --tw-font-weight {
  syntax: "*";
  inherits: false;
}
@layer properties {
  @supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b)))) {
    *, ::before, ::after, ::backdrop {
      --tw-shadow: 0 0 #0000;
      --tw-shadow-color: initial;
      --tw-shadow-alpha: 100%;
      --tw-inset-shadow: 0 0 #0000;
      --tw-inset-shadow-color: initial;
      --tw-inset-shadow-alpha: 100%;
      --tw-ring-color: initial;
      --tw-ring-shadow: 0 0 #0000;
      --tw-inset-ring-color: initial;
      --tw-inset-ring-shadow: 0 0 #0000;
      --tw-ring-inset: initial;
      --tw-ring-offset-width: 0px;
      --tw-ring-offset-color: #fff;
      --tw-ring-offset-shadow: 0 0 #0000;
      --tw-border-style: solid;
      --tw-font-weight: initial;
    }
  }
}
``````

---

## File: `src/features/home/recipes/recipeModel.ts`

```ts
export const MEAL_TYPES = [
  { id: 'breakfast', label: 'الإفطار', icon: '🍳' },
  { id: 'lunch', label: 'الغداء', icon: '🍲' },
  { id: 'dinner', label: 'العشاء', icon: '🥗' },
  { id: 'snack', label: 'الوجبات الخفيفة', icon: '🍿' },
  { id: 'sandwich', label: 'السندويشات', icon: '🥪' },
] as const;
export type MealType = typeof MEAL_TYPES[number]['id'];
export interface RecipeIngredient { name: string; quantity: string }
export interface Recipe {
  id: string;
  title: string;
  mealTypes: MealType[];
  ingredients: RecipeIngredient[];
  steps: string[];
  notes: string;
  imageUrl: string;
  videoUrl: string;
  durationMinutes: number | null;
  servings: number | null;
  isFavorite: boolean;
  isLight: boolean;
  createdAt: string;
  updatedAt: string;
}
export type RecipeDraft = Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'>;
export const emptyRecipe = (): RecipeDraft => ({ title: '', mealTypes: [], ingredients: [], steps: [], notes: '', imageUrl: '', videoUrl: '', durationMinutes: null, servings: null, isFavorite: false, isLight: false });

export function normalizeFoodText(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
}
export function safeMediaUrl(value: string, video = false): string {
  if (!value.trim()) return '';
  try {
    const url = new URL(value.trim());
    if (value.trim().length > 2048 || url.protocol !== 'https:' || url.username || url.password) throw new Error();
    if (video && !['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname.toLowerCase())) throw new Error();
    return url.href;
  } catch { throw new Error(video ? 'اكتب رابط فيديو YouTube صحيح يبدأ بـ https://' : 'اكتب رابط صورة صحيح يبدأ بـ https://'); }
}
export function cleanRecipeDraft(draft: RecipeDraft): RecipeDraft {
  const title = draft.title.trim();
  if (!title || title.length > 160) throw new Error('اسم الأكلة مطلوب، بحد أقصى ١٦٠ حرف.');
  if (draft.mealTypes.some(type => !MEAL_TYPES.some(item => item.id === type))) throw new Error('تصنيف الوجبة غير صحيح.');
  if (draft.ingredients.length > 100 || draft.steps.length > 100) throw new Error('الحد الأقصى ١٠٠ مكون و١٠٠ خطوة.');
  if (draft.ingredients.some(item => !item.name.trim() && item.quantity.trim())) throw new Error('اكتب اسم المكون بجانب كميته.');
  if (draft.ingredients.some(item => item.name.length > 160 || item.quantity.length > 120) || draft.steps.some(step => step.length > 4000) || draft.notes.length > 8000) throw new Error('التفاصيل أطول من الحد المسموح.');
  for (const [value, max] of [[draft.durationMinutes, 1440], [draft.servings, 100]] as const) if (value !== null && (!Number.isInteger(value) || value < 1 || value > max)) throw new Error('راجع المدة وعدد الأفراد؛ استخدم أرقامًا صحيحة موجبة.');
  return { ...draft, title, mealTypes: [...new Set(draft.mealTypes)], ingredients: draft.ingredients.filter(item => item.name.trim()).map(item => ({ name: item.name.trim(), quantity: item.quantity.trim() })), steps: draft.steps.map(step => step.trim()).filter(Boolean), notes: draft.notes.trim(), imageUrl: safeMediaUrl(draft.imageUrl), videoUrl: safeMediaUrl(draft.videoUrl, true) };
}
export function validateRecipeRecord(value: unknown): asserts value is Recipe {
  if (!value || typeof value !== 'object') throw new Error('بيانات الأكلة غير صحيحة.');
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !row.id.trim() || row.id.length > 512 || typeof row.title !== 'string' || !Array.isArray(row.mealTypes) || row.mealTypes.some(v => typeof v !== 'string') || !Array.isArray(row.ingredients) || row.ingredients.some(v => !v || typeof v !== 'object' || typeof v.name !== 'string' || typeof v.quantity !== 'string') || !Array.isArray(row.steps) || row.steps.some(v => typeof v !== 'string') || typeof row.notes !== 'string' || typeof row.imageUrl !== 'string' || typeof row.videoUrl !== 'string' || typeof row.isFavorite !== 'boolean' || typeof row.isLight !== 'boolean' || !['createdAt', 'updatedAt'].every(key => typeof row[key] === 'string' && Number.isFinite(Date.parse(row[key] as string)))) throw new Error('بيانات الأكلة غير مكتملة أو غير صحيحة.');
  cleanRecipeDraft(value as Recipe);
}
export interface RecipeFilters { meal: MealType | 'all'; query: string; ingredients: string; favorites: boolean; light: boolean; quick: boolean; sort: 'recent' | 'title' | 'duration' }
export const defaultRecipeFilters: RecipeFilters = { meal: 'all', query: '', ingredients: '', favorites: false, light: false, quick: false, sort: 'recent' };
export function filterRecipes(recipes: Recipe[], filter: RecipeFilters): Recipe[] {
  const query = normalizeFoodText(filter.query);
  const wanted = filter.ingredients.split(/[,،\n]+/).map(normalizeFoodText).filter(Boolean);
  return recipes.filter(recipe => (filter.meal === 'all' || recipe.mealTypes.includes(filter.meal))
    && (!filter.favorites || recipe.isFavorite) && (!filter.light || recipe.isLight)
    && (!filter.quick || recipe.durationMinutes !== null && recipe.durationMinutes <= 30)
    && (!query || normalizeFoodText([recipe.title, recipe.notes, ...recipe.ingredients.map(item => item.name)].join(' ')).includes(query))
    && wanted.every(term => recipe.ingredients.some(item => normalizeFoodText(item.name).includes(term))))
    .sort((a, b) => filter.sort === 'title' ? a.title.localeCompare(b.title, 'ar') : filter.sort === 'duration' ? (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity) || a.title.localeCompare(b.title, 'ar') : b.updatedAt.localeCompare(a.updatedAt) || a.title.localeCompare(b.title, 'ar'));
}
``````

---

## File: `src/features/home/recipes/recipeRepository.ts`

```ts
import { db, type RoutineDatabase } from '../../../db/database';
import { CURRENT_WORKSPACE, workspaceGuard } from '../../../db/workspaceScope';
import { SYNC_ENTITIES, entityKey, syncFingerprint } from '../../../db/syncEntities';
import { cleanRecipeDraft, type Recipe, type RecipeDraft } from './recipeModel';

function assertCurrent(database: RoutineDatabase) {
  if (database === db && CURRENT_WORKSPACE !== 'guest') workspaceGuard.assertAccount(CURRENT_WORKSPACE.slice(5));
}
async function queue(database: RoutineDatabase, row: Recipe, action: 'upsert' | 'delete', owner: string | null) {
  if (!owner) return;
  const payload = SYNC_ENTITIES.find(entity => entity.cloud === 'recipes')!.toCloud(owner, row as unknown as Record<string, unknown>);
  const key = entityKey('recipes', row.id);
  if (!await database.syncBaselines.get(key)) await database.syncBaselines.put({ key, table: 'recipes', entityId: row.id, localKey: row.id, revision: 0, deleted: false, fingerprint: syncFingerprint(payload) });
  await database.pendingSync.where('[userId+table+entityId]').equals([owner, 'recipes', row.id]).delete();
  await database.pendingSync.add({ table: 'recipes', entityId: row.id, userId: owner, action, data: action === 'upsert' ? payload : null, timestamp: new Date().toISOString(), retryCount: 0, status: 'pending' });
}
const ownerId = () => CURRENT_WORKSPACE === 'guest' ? null : CURRENT_WORKSPACE.slice(5);
export async function saveRecipe(draft: RecipeDraft, original?: Recipe, database = db, owner = ownerId()): Promise<Recipe> {
  const cleaned = cleanRecipeDraft(draft);
  const now = new Date().toISOString();
  const row: Recipe = { ...cleaned, id: original?.id ?? crypto.randomUUID(), createdAt: original?.createdAt ?? now, updatedAt: now };
  await database.transaction('rw', [database.recipes, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    if (original && syncFingerprint(await database.recipes.get(original.id)) !== syncFingerprint(original)) throw new Error('الأكلة اتعدلت أو اتحذفت أثناء فتحها. احتفظ بتعديلاتك وافتح أحدث نسخة قبل الحفظ.');
    await database.recipes.put(row);
    await queue(database, row, 'upsert', owner);
  });
  return row;
}
export async function deleteRecipe(original: Recipe, database = db, owner = ownerId()) {
  await database.transaction('rw', [database.recipes, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    if (syncFingerprint(await database.recipes.get(original.id)) !== syncFingerprint(original)) throw new Error('الأكلة اتغيرت. افتح أحدث نسخة قبل الحذف.');
    await queue(database, original, 'delete', owner);
    await database.recipes.delete(original.id);
  });
}
export async function toggleRecipeFavorite(id: string, database = db, owner = ownerId()) {
  await database.transaction('rw', [database.recipes, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const original = await database.recipes.get(id);
    if (!original) throw new Error('الأكلة لم تعد موجودة.');
    const row = { ...original, isFavorite: !original.isFavorite, updatedAt: new Date().toISOString() };
    await database.recipes.put(row);
    await queue(database, row, 'upsert', owner);
  });
}

export async function listNutritionRecipes() {
  assertCurrent(db);
  return (await db.recipes.toArray()).map(({id,title,isFavorite,isLight})=>({id,title,isFavorite,isLight}));
}
``````

---

## File: `src/features/home/inventory/InventoryLibrary.tsx`

```tsx
import { KitchenHeader, KitchenActionButton } from '../components/KitchenHeader';
import { InventoryActions, InventoryStatus } from './InventoryItemUI';
import { formatInventoryQuantity, inventoryNeedsAttention, matchesInventorySearch, sortInventory, type InventorySearchMode, type InventorySort, type InventorySortDirection } from './inventoryPresentation';
import { HomeButton } from '../components/HomeButton';
import { Segmented, Grid, Dropdown, Pagination, Tag } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ClipboardList, Ellipsis, ArrowDownUp, Plus, ShoppingBasket, LayoutGrid, List, Table2, X } from 'lucide-react';
import { db } from '../../../db/database';
import { getLocalDateString } from '../../../utils/dateUtils';
import { inventoryFlags, type InventoryItem } from './inventoryModel';
import { saveInventoryBatch } from './inventoryRepository';
import {
  deriveShoppingState,
  emptyShoppingDraft,
  normalizeShoppingKey,
} from '../shopping/shoppingModel';
import {
  addShortagesFromInventoryToShopping,
  saveShoppingItem,
} from '../shopping/shoppingRepository';
import { InventoryDialog } from './InventoryDialog';
import { InventoryBulkDialog } from './InventoryBulkDialog';
import { KeyboardShortcutsModal } from '../components/KeyboardShortcutsModal';
import { HomeCompactSearch, HomeSelect } from '../components/HomeInputs';
import './inventory.css';
import { PantryReview } from './PantryReview';
import { InventoryTable } from './InventoryTable';

type StockFilter = 'all' | 'first' | 'expiring' | 'low' | 'out';

export function InventoryLibrary() {
  const navigate = useNavigate();
  const screens = Grid.useBreakpoint();
  const [preferredView, setView] = useState<'list' | 'cards' | 'table' | null>(null);
  const view = preferredView ?? (screens.md ? 'table' : 'list');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const compact = !screens.md;
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<InventorySearchMode>('all');
  const [sort, setSort] = useState<InventorySort>('attention');
  const [sortDirection, setSortDirection] = useState<InventorySortDirection>('asc');
  const changeSort = (next: InventorySort, direction: InventorySortDirection = 'asc') => { setSort(next); setSortDirection(direction); };
  const [page, setPage] = useState(1);
  const [place, setPlace] = useState('all');
  const [category, setCategory] = useState('all');
  const [params, setParams] = useSearchParams();
  const requested = params.get('filter');
  const filter: StockFilter = requested === 'first' || requested === 'expiring' || requested === 'low' || requested === 'out' ? requested : 'all';
  const setFilter = (next: StockFilter) => setParams(current => {
    const updated = new URLSearchParams(current);
    if (next === 'all') updated.delete('filter'); else updated.set('filter', next);
    return updated;
  }, { replace: true });
  const [review, setReview] = useState(false);
  const [selection, setSelection] = useState<InventoryItem | 'new' | null>(null);
  const [bulk, setBulk] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const search = useRef<import('antd').InputRef>(null);
  const today = getLocalDateString();

  useEffect(() => {
    const subscription = liveQuery(() => db.inventoryItems.toArray()).subscribe({
      next: rows => {
        setItems(rows);
        setLoading(false);
      },
      error: () => {
        setError('تعذر تحميل خزين البيت. أعد فتح الصفحة.');
        setLoading(false);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (selection || bulk || review || showShortcuts) return;
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        target.closest('input,textarea,select,[role="dialog"],[contenteditable=true]')
      )
        return;
      if (event.key === '/') {
        event.preventDefault();
        search.current?.focus();
      } else if (event.key.toLowerCase() === 'n') {
        event.preventDefault();
        setSelection('new');
      } else if (event.key === '[' || event.key === ']') {
        event.preventDefault();
        navigate('/home/recipes');
      } else if (event.key === '?') {
        event.preventDefault();
        setShowShortcuts(prev => !prev);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [selection, bulk, review, showShortcuts, navigate]);

  const scopedItems = useMemo(() => {
    return items.filter(item =>
      (place === 'all' || item.location === place) &&
      (category === 'all' || item.category === category) &&
      matchesInventorySearch(item, query, searchMode)
    );
  }, [items, place, category, query, searchMode]);
  const filterCounts = useMemo(() => {
    let first = 0;
    let expiring = 0;
    let low = 0;
    let out = 0;
    for (const item of scopedItems) {
      const flags = inventoryFlags(item, today);
      if (inventoryNeedsAttention(flags)) first++;
      if (flags.expiring || flags.expired) expiring++;
      if (flags.low) low++;
      if (flags.out) out++;
    }
    return { all: scopedItems.length, first, expiring, low, out };
  }, [scopedItems, today]);

  const visible = useMemo(
    () =>
      sortInventory(scopedItems
        .filter(item => {
          const flags = inventoryFlags(item, today);
          return (
            (filter === 'all' ||
              (filter === 'first' && inventoryNeedsAttention(flags)) ||
              (filter === 'expiring' && (flags.expiring || flags.expired)) ||
              (filter === 'low' && flags.low) ||
              (filter === 'out' && flags.out))
          );
        }), sort, today, sortDirection),
    [scopedItems, filter, today, sort, sortDirection]
  );
  useEffect(() => { setPage(1); }, [query, searchMode, place, category, filter, sort, sortDirection, view]);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / 12)));
  const pagedItems = visible.slice((currentPage - 1) * 12, currentPage * 12);
  const resetFilters = () => { setQuery(''); setPlace('all'); setCategory('all'); setFilter('all'); };

  const run = async (callback: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await callback();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر حفظ التغيير.');
    } finally {
      setBusy(false);
    }
  };

  const shopping = (item: InventoryItem) =>
    run(async () => {
      const activeShopping = (await db.shoppingItems.toArray()).filter(
        row => !row.archivedAt && deriveShoppingState(row) !== 'stocked'
      );
      const exists = activeShopping.some(
        row =>
          row.sourceInventoryItemId === item.id ||
          normalizeShoppingKey(row.title) === normalizeShoppingKey(item.name)
      );
      if (!exists) {
        let quantityNeeded: number | null = null;
        if (item.lowThreshold !== null && item.lowThreshold > 0) {
          const currentQty = item.quantity ?? 0;
          const deficit = Math.round((item.lowThreshold - currentQty) * 1000) / 1000;
          quantityNeeded = deficit > 0 ? deficit : item.lowThreshold;
        }
        await saveShoppingItem({
          ...emptyShoppingDraft(),
          title: item.name,
          category: item.category || 'pantry',
          storeContext: 'supermarket',
          quantityNeeded,
          unit: item.unit || '',
          quantityText:
            quantityNeeded === null && item.packageSize && item.packageUnit
              ? `عبوة ${item.packageSize} ${item.packageUnit}`
              : '',
          priority: item.state === 'out' || item.quantity === 0 ? 'high' : 'medium',
          sourceType: 'inventory_low',
          sourceInventoryItemId: item.id,
          notes: `من الخزين (${item.location})`,
        });
      }
      setMessage(exists ? 'الصنف موجود بالفعل في المشتريات.' : `أُضيف «${item.name}» إلى قائمة المشتريات.`);
    });

  const markOut = (item: InventoryItem) => run(async () => {
    await saveInventoryBatch([{ original: item, mode: 'count', draft: { ...item, quantity: 0, state: 'out' } }]);
    setMessage('تم تسجيل نفاد «' + item.name + '» مع الحفاظ على سجله.');
  });

  const saved = (text: string) => {
    setMessage(text);
    setError('');
  };

  const addAllShortagesToShopping = () =>
    run(async () => {
      const shortages = scopedItems.filter(item => {
        const flags = inventoryFlags(item, today);
        return flags.out || flags.low;
      });
      if (shortages.length === 0) {
        setMessage('لا توجد أصناف ناقصة أو منتهية حاليًا.');
        return;
      }
      const { added } = await addShortagesFromInventoryToShopping(shortages, today);
      setMessage(
        added > 0
          ? `تمت إضافة ${added} أصناف ناقصة إلى قائمة المشتريات بنجاح.`
          : 'جميع الأصناف الناقصة موجودة بالفعل في قائمة المشتريات.'
      );
    });

  return (
    <section className="inventory-library min-w-0 text-home-text" dir="rtl">
      <KitchenHeader>
        <KitchenActionButton variant="primary"  onClick={() => setSelection('new')} aria-keyshortcuts="N" title="إضافة صنف (N)">
          <Plus size={16} /><span>إضافة صنف</span>
        </KitchenActionButton>
        <Dropdown trigger={['click']} menu={{ items: [
          { key: 'review', icon: <ClipboardList size={16} />, label: 'جرد مكان', disabled: !items.length, onClick: () => setReview(true) },
          { key: 'bulk', label: 'إدخال جماعي / Excel', onClick: () => setBulk(true) },
          { key: 'shopping', icon: <ShoppingBasket size={16} />, label: 'النواقص للمشتريات', disabled: busy || filterCounts.low + filterCounts.out === 0, onClick: () => void addAllShortagesToShopping() },
          { type: 'divider' },
          { key: 'shortcuts', label: 'اختصارات لوحة المفاتيح', onClick: () => setShowShortcuts(true) },
        ] }}>
          <KitchenActionButton variant="secondary"  aria-label="إجراءات الخزين" icon={<Ellipsis size={18} />} />
        </Dropdown>
      </KitchenHeader>

      {items.length > 0 && <section className="pantry-search-panel mb-3 flex min-w-0 flex-col gap-3 rounded-home-panel border border-home-border bg-home-panel p-3" aria-label="البحث والفلترة">
        <div className="pantry-search-row grid min-w-0 grid-cols-1 items-end gap-3 lg:grid-cols-[minmax(280px,1.5fr)_minmax(0,1fr)]">
          <HomeCompactSearch
            mobileCompact
            inputRef={search} mode={searchMode} onModeChange={setSearchMode}
            modeLabel="البحث في المخزون حسب"
            modeOptions={[
              { value: 'all', label: 'الكل' }, { value: 'name', label: 'بالاسم' },
              { value: 'location', label: 'بالمكان' }, { value: 'category', label: 'بالتصنيف' },
            ]}
            value={query} onChange={setQuery} placeholder="ابحث في الخزين…" selectWidth={115}
          />
        <div className="pantry-visible-filters grid min-w-0 grid-cols-2 gap-2 sm:gap-3">
          <label className="flex min-w-0 flex-col gap-1.5 text-sm text-home-muted max-sm:gap-1 max-sm:text-xs">مكان التخزين
            <HomeSelect aria-label="مكان التخزين" value={place} onChange={setPlace} showSearch optionFilterProp="label" className="w-full max-sm:min-h-11 max-sm:text-sm max-sm:[&_input]:text-base"
              options={[{ value: 'all', label: 'كل الأماكن' }, ...[...new Set(items.map(item => item.location).filter(Boolean))].map(value => ({ value, label: value }))]} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm text-home-muted max-sm:gap-1 max-sm:text-xs">التصنيف
            <HomeSelect aria-label="التصنيف" value={category} onChange={setCategory} showSearch optionFilterProp="label" className="w-full max-sm:min-h-11 max-sm:text-sm max-sm:[&_input]:text-base"
              options={[{ value: 'all', label: 'كل التصنيفات' }, ...[...new Set(items.map(item => item.category).filter(Boolean))].map(value => ({ value, label: value }))]} />
          </label>
        </div>
        </div>
        <div className="flex min-w-0 items-center gap-2">
        <div className="pantry-status-filters flex-1 flex min-w-0 items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="فلاتر حالة المخزون">
          {([
            { id: 'all', label: 'الكل', count: filterCounts.all },
            { id: 'first', label: 'يحتاج انتباه', count: filterCounts.first },
            { id: 'expiring', label: 'الصلاحية', count: filterCounts.expiring },
            { id: 'low', label: 'قليل', count: filterCounts.low },
            { id: 'out', label: 'نفد', count: filterCounts.out },
          ] as const).map(item => <HomeButton key={item.id} className="pantry-status-pill shrink-0 whitespace-nowrap rounded-full border border-home-border bg-home-input px-3 text-sm text-home-muted aria-pressed:border-home-accent aria-pressed:bg-home-selection aria-pressed:text-home-selection-text" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
            <span>{item.label}</span><span className="pantry-filter-count text-xs opacity-80">{item.count}</span>
          </HomeButton>)}
        </div>
        </div>
        {(place !== 'all' || category !== 'all' || query || filter !== 'all') && <div className="pantry-active-filters flex flex-wrap items-center gap-1.5 border-t border-home-border pt-2">
          {place !== 'all' && <Tag closable onClose={() => setPlace('all')}>المكان: {place}</Tag>}
          {category !== 'all' && <Tag closable onClose={() => setCategory('all')}>التصنيف: {category}</Tag>}
          <HomeButton onClick={resetFilters} icon={<X size={14} />}>مسح الفلاتر</HomeButton>
        </div>}
      </section>}
      {items.length > 0 && <div className="pantry-results-toolbar mb-3 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="m-0 text-sm text-home-muted"><strong className="text-home-text">{visible.length}</strong> من {items.length} صنف</p>
        <div className="pantry-display-controls grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 sm:flex sm:w-auto">
          <HomeSelect aria-label="ترتيب المخزون" value={sort} onChange={value => changeSort(value)} className="pantry-sort-select min-w-0 sm:w-48" options={[
            { value: 'attention', label: 'الأكثر احتياجًا للانتباه' }, { value: 'name', label: 'الاسم أبجديًا' },
            { value: 'expiry', label: 'الأقرب صلاحية' }, { value: 'recent', label: 'آخر تعديل' },
            { value: 'quantity', label: 'الكمية' }, { value: 'location', label: 'المكان' },
          ]} />
          <HomeButton icon={<ArrowDownUp size={17} />} aria-label={sortDirection === 'asc' ? 'عكس الترتيب إلى تنازلي' : 'عكس الترتيب إلى تصاعدي'} title={sortDirection === 'asc' ? 'عكس الترتيب إلى تنازلي' : 'عكس الترتيب إلى تصاعدي'} onClick={() => setSortDirection(value => value === 'asc' ? 'desc' : 'asc')} />
          <Segmented aria-label="طريقة عرض المخزون" value={view} onChange={value => setView(value as typeof view)} options={[
            { value: 'table', label: <span aria-label="جدول" title="جدول"><Table2 size={17} /></span> },
            { value: 'list', label: <span aria-label="قائمة" title="قائمة"><List size={17} /></span> },
            { value: 'cards', label: <span aria-label="بطاقات" title="بطاقات"><LayoutGrid size={17} /></span> },
          ]} />
        </div>
      </div>}

      {message && <p role="status" className="inventory-success p-[12px_16px] border border-solid border-home-green-border rounded-home-control bg-home-green-bg text-home-green-text mb-3.5">{message}</p>}
      {error && <p role="alert" className="home-error p-[12px_16px] border border-solid border-home-border rounded-home-control bg-home-error-bg text-home-error-text text-[14px]">{error}</p>}

      {loading ? (
        <p className="home-empty flex flex-col items-center gap-2.5 p-[28px_14px] text-home-muted text-[14px] text-center [&>svg]:text-home-green [&_h3]:text-[16px] [&_h3]:font-bold [&_h3]:text-home-text" role="status">
          جارٍ تحميل المخزون…
        </p>
      ) : items.length === 0 ? (
        <div className="home-panel pantry-start max-[600.01px]:p-[17px_14px] max-[600.01px]:rounded-[16px] [.home-space_&]:rounded-home-panel [.home-space_&]:p-4.5 max-[600.01px]:[.home-space_&]:p-3.5 grid justify-items-center text-center gap-3 mt-4 !py-[clamp(32px,5vw,64px)] [&>svg]:text-home-accent [&_h2]:text-[22px] [&_h2]:font-[750] [&_p]:text-home-muted [&>div]:flex [&>div]:gap-2.5 [&>div]:flex-wrap [&>div]:justify-center">
          <Archive size={30} /><h2>ابدأ خزين البيت</h2>
          <p>سجّل صنف بالاسم والمكان، أو انسخ الجرد من Excel مرة واحدة.</p>
          <div><HomeButton variant="primary" className="home-primary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-button border border-solid border-home-button text-home-button-text hover:bg-home-button-hover [.home-quick-add_&]:min-h-9 [.home-quick-add_&]:p-[6px_14px] [.home-quick-add_&]:rounded-[10px] [.home-quick-add_&]:text-[13px] max-[600.01px]:[.home-inline-empty_&]:w-full max-[600.01px]:[.home-quick-add_&]:p-[10px_12px]" onClick={() => setSelection('new')}>إضافة صنف</HomeButton>
          <HomeButton variant="secondary" className="home-secondary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px]" onClick={() => setBulk(true)}>لصق من Excel</HomeButton></div>
        </div>
      ) : visible.length === 0 ? (
        <div className="home-empty flex flex-col items-center gap-2.5 p-[28px_14px] text-home-muted text-[14px] text-center [&>svg]:text-home-green [&_h3]:text-[16px] [&_h3]:font-bold [&_h3]:text-home-text"><h3>لا توجد أصناف تطابق البحث</h3>
          <HomeButton variant="secondary" className="home-secondary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px]" onClick={() => { setQuery(''); setPlace('all'); setCategory('all'); setFilter('all'); }}>مسح الفلاتر</HomeButton>
        </div>
      ) : view === 'table' ? (
        <InventoryTable items={visible} today={today} sort={sort} sortDirection={sortDirection} onSortChange={changeSort} onOpen={setSelection} onSaved={saved} onShopping={item => void shopping(item)} onMarkOut={item => void markOut(item)} busy={busy} />
      ) : (
        <div>
          <ul className={"pantry-items pantry-items- m-0 grid min-w-0 list-none p-0 [&.pantry-items-list]:overflow-hidden [&.pantry-items-list]:rounded-home-panel [&.pantry-items-list]:border [&.pantry-items-list]:border-home-border [&.pantry-items-list]:bg-home-panel [&.pantry-items-cards]:gap-3 [&.pantry-items-cards]:sm:grid-cols-2 [&.pantry-items-cards]:xl:grid-cols-3" + view}>
            {pagedItems.map(item => <li key={item.id} className="pantry-item grid min-w-0 gap-2 p-4 [.pantry-items-list_&]:border-b [.pantry-items-list_&]:border-home-border [.pantry-items-list_&]:last:border-b-0 [.pantry-items-cards_&]:rounded-home-panel [.pantry-items-cards_&]:border [.pantry-items-cards_&]:border-home-border [.pantry-items-cards_&]:bg-home-panel min-[900px]:[.pantry-items-list_&]:grid-cols-[minmax(0,1fr)_minmax(100px,.4fr)_minmax(180px,.7fr)] min-[900px]:[.pantry-items-list_&]:items-center min-[900px]:[.pantry-items-list_&]:gap-x-5">
              <div className="pantry-item-heading flex min-w-0 items-start gap-2">
                <div className="min-w-0 flex-1">
                  <HomeButton className="pantry-item-title h-auto max-w-full whitespace-normal px-0 text-start font-bold text-home-text" onClick={() => setSelection(item)}>{item.name}</HomeButton>
                  <p className="m-0 text-sm text-home-muted">{item.location || 'غير محدد'}{item.category ? ' · ' + item.category : ''}</p>
                </div>
                <InventoryActions item={item} onOpen={setSelection} onShopping={item => void shopping(item)} onMarkOut={item => void markOut(item)} busy={busy} />
              </div>
              <strong className="pantry-item-quantity text-xl font-extrabold text-home-accent">{formatInventoryQuantity(item)}</strong>
              <InventoryStatus item={item} today={today} />
              <div className="pantry-item-footnote flex flex-wrap gap-x-4 gap-y-1 text-xs text-home-muted min-[900px]:[.pantry-items-list_&]:col-span-full">
                <span>آخر جرد: {item.lastCountedAt ? new Date(item.lastCountedAt).toLocaleDateString('ar-EG') : 'لم يُسجل'}</span>
                {item.expiresOn && <span>الصلاحية: {new Date(item.expiresOn + 'T12:00:00').toLocaleDateString('ar-EG')}</span>}
                {view === 'cards' && item.packageSize !== null && <span>العبوة: {item.packageSize} {item.packageUnit}</span>}
              </div>
            </li>)}
          </ul>
          {visible.length > 12 && <Pagination className="mt-4" current={currentPage} pageSize={12} total={visible.length} onChange={setPage} showSizeChanger={false} simple={compact} />}
        </div>
      )}

      {selection && (
        <InventoryDialog
          key={selection === 'new' ? 'new' : selection.id}
          original={selection === 'new' ? undefined : selection}
          onClose={() => setSelection(null)}
          onSaved={saved}
        />
      )}
      {review && <PantryReview items={items} initialPlace={place} onClose={() => setReview(false)} onSaved={saved} />}
      {bulk && <InventoryBulkDialog initialTab={items.length ? 'grid' : 'paste'} items={items} onClose={() => setBulk(false)} onSaved={saved} />}

      <KeyboardShortcutsModal
        isOpen={showShortcuts}
        onClose={() => setShowShortcuts(false)}
      />
    </section>
  );
}
``````

---

## File: `src/features/home/inventory/InventoryTable.tsx`

```tsx
import { HomeAntButton as Button } from '../components/HomeButton';
import { InventoryActions, InventoryStatus } from './InventoryItemUI';
import { formatInventoryQuantity, type InventorySort, type InventorySortDirection } from './inventoryPresentation';
import { HomeButton } from '../components/HomeButton';
import { Checkbox as HomeCheckbox } from 'antd';
import { useRef, useState, useMemo } from 'react';
import { Alert, AutoComplete, Input, Select, Collapse, Tooltip, Grid } from 'antd';
import { DataTable } from '../../../shared/ui';
import type { InputRef } from 'antd';
import { Check, X, Pencil, Plus, Trash2, Calendar, Tag as TagIcon, Sparkles } from 'lucide-react';
import { emptyInventory, INVENTORY_LOCATIONS, numericInput, inventoryFlags, type InventoryItem } from './inventoryModel';
import { saveInventoryBatch } from './inventoryRepository';

function QuantityCell({ item, onSaved }: { item: InventoryItem; onSaved: (text: string) => void }) {
  const [original, setOriginal] = useState<InventoryItem | null>(null);
  const [value, setValue] = useState('');
  const [unitVal, setUnitVal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  const save = async () => {
    if (!original || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const quantity = numericInput(value);
      const cleanUnit = unitVal.trim() || original.unit;
      await saveInventoryBatch([{
        original,
        mode: 'count',
        draft: {
          ...original,
          quantity,
          unit: cleanUnit,
          state: quantity === null ? 'unknown' : quantity === 0 ? 'out' : 'available'
        }
      }]);
      setOriginal(null);
      onSaved(`تم تحديث كمية «${original.name}».`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر الحفظ.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (!original) {
    const formatted = formatInventoryQuantity(item);

    return (
      <Tooltip title="انقر لتعديل الكمية والوحدة سريعًا" mouseEnterDelay={0.5}>
        <HomeButton
          type="button"
          className="inventory-cell-button inline-flex items-center gap-[7px] bg-transparent border border-solid border-transparent rounded-[7px] p-[4px_8px] text-home-text text-[13px] cursor-pointer [transition:all_.15s] hover:bg-home-raised hover:border-home-border"
          aria-label={`تعديل كمية ${item.name}`}
          onClick={() => {
            setOriginal(item);
            setValue(item.quantity?.toString() ?? '');
            setUnitVal(item.unit || '');
            setError('');
          }}
        >
          <span className="inventory-cell-val">{formatted}</span>
          <Pencil size={12} className="inventory-cell-pencil opacity-[.4] text-home-muted [.inventory-cell-button:hover_&]:opacity-[1] [.inventory-cell-button:hover_&]:text-home-accent" />
        </HomeButton>
      </Tooltip>
    );
  }

  return (
    <div className="inventory-cell-editor flex flex-col gap-1 p-[2px_0]" dir="rtl">
      <div className="inventory-cell-inputs flex items-center gap-[5px]">
        <Input
          autoFocus
          size="small"
          aria-label={`الكمية الحالية لـ ${item.name}`}
          inputMode="decimal"
          value={value}
          disabled={busy}
          placeholder="الكمية"
          className="inventory-inline-qty !w-[75px] !text-[13px]"
          onChange={event => setValue(event.target.value)}
          onPressEnter={() => void save()}
          onKeyDown={event => {
            if (event.key === 'Escape' && !busy) setOriginal(null);
          }}
        />
        <Input
          size="small"
          aria-label="الوحدة"
          value={unitVal}
          disabled={busy}
          placeholder="الوحدة"
          className="inventory-inline-unit !w-[65px] !text-[13px]"
          onChange={event => setUnitVal(event.target.value)}
          onPressEnter={() => void save()}
          onKeyDown={event => {
            if (event.key === 'Escape' && !busy) setOriginal(null);
          }}
        />
        <Button
          size="small"
          type="primary"
          className="inventory-cell-btn-save !bg-home-button !text-home-button-text !border-home-button"
          loading={busy}
          icon={<Check size={13} />}
          onClick={() => void save()}
          aria-label="حفظ الكمية"
        />
        <Button
          size="small"
          type="text"
          className="inventory-cell-btn-cancel !text-home-muted"
          disabled={busy}
          icon={<X size={13} />}
          onClick={() => setOriginal(null)}
          aria-label="إلغاء"
        />
      </div>
      {error && <span role="alert" className="home-error-inline text-[11px] text-home-error-text">{error}</span>}
    </div>
  );
}

export function InventoryTable({
  items,
  today,
  onOpen,
  onSaved, onShopping, onMarkOut, busy: actionBusy, sort, sortDirection, onSortChange
}: {
  items: InventoryItem[];
  today: string;
  onOpen: (item: InventoryItem) => void;
  onShopping: (item: InventoryItem) => void;
  onMarkOut: (item: InventoryItem) => void;
  busy?: boolean;
  sort: InventorySort;
  sortDirection: InventorySortDirection;
  onSortChange: (sort: InventorySort, direction?: InventorySortDirection) => void;
  onSaved: (text: string) => void;
}) {
  const screens = Grid.useBreakpoint();
  const sortable = (key: InventorySort) => ({
    sorter: true,
    sortOrder: sort === key ? (sortDirection === 'asc' ? 'ascend' as const : 'descend' as const) : null,
  });
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [location, setLocation] = useState<string>('الثلاجة');
  const [category, setCategory] = useState<string>('');
  const [expiresOn, setExpiresOn] = useState<string>('');
  const [useFirst, setUseFirst] = useState(false);
  const [showDetailedAdd, setShowDetailedAdd] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const input = useRef<InputRef>(null);

  // Dynamic distinct lists from existing items + defaults
  const locationOptions = useMemo(() => {
    const set = new Set<string>([...INVENTORY_LOCATIONS, ...items.map(i => i.location).filter(Boolean)]);
    return Array.from(set).map(value => ({ value, label: value }));
  }, [items]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(['ألبان', 'لحوم ودواجن', 'خضروات وفواكه', 'بقالة ومؤن', 'توابل ومشروبات', 'مجمدات', ...items.map(i => i.category).filter(Boolean)]);
    return Array.from(set).map(value => ({ value, label: value }));
  }, [items]);

  const unitOptions = useMemo(() => {
    const set = new Set<string>(['كيلو', 'جرام', 'لتر', 'كيس', 'علبة', 'قطعة', 'برطمان', ...items.map(i => i.unit).filter(Boolean)]);
    return Array.from(set).map(value => ({ value, label: value }));
  }, [items]);

  const clearForm = () => {
    setName('');
    setQuantity('');
    setUnit('');
    setCategory('');
    setExpiresOn('');
    setUseFirst(false);
    setError('');
  };

  const add = async () => {
    if (lock.current) return;
    if (!name.trim()) {
      setError('اسم الصنف مطلوب.');
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const amount = numericInput(quantity);
      await saveInventoryBatch([{
        mode: 'count',
        draft: {
          ...emptyInventory(),
          name: name.trim(),
          quantity: amount,
          unit: unit.trim(),
          location: location.trim() || 'غير محدد',
          category: category.trim(),
          expiresOn: expiresOn || null,
          useFirst,
          state: amount === null ? 'unknown' : amount === 0 ? 'out' : 'available'
        }
      }]);
      clearForm();
      onSaved('تم حفظ الصنف بنجاح. يمكنك إضافة الصنف التالي مباشرة.');
      requestAnimationFrame(() => input.current?.focus());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر الحفظ. بياناتك ما زالت موجودة.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="inventory-table-workspace border border-solid border-home-border rounded-home-control overflow-hidden bg-home-panel shadow-none" dir="rtl">
      <DataTable<InventoryItem>
        rowKey="id" dataSource={items}
        pagination={{ defaultPageSize: 12, showSizeChanger: true, pageSizeOptions: [12, 24, 48], hideOnSinglePage: true }}
        scroll={screens.lg ? undefined : { x: 1060 }}
        onChange={(_, __, sorter, extra) => {
          if (extra.action !== 'sort') return;
          const selected = Array.isArray(sorter) ? sorter[0] : sorter;
          if (!selected.order) { onSortChange('attention', 'asc'); return; }
          const key = selected.columnKey;
          if (key === 'name' || key === 'quantity' || key === 'location' || key === 'expiry' || key === 'attention') onSortChange(key, selected.order === 'ascend' ? 'asc' : 'desc');
        }}
        rowClassName={item => inventoryFlags(item, today).expired ? '[&>td]:bg-[var(--home-error-bg)] supports-[background:color-mix(in_oklab,red,red)]:[&>td]:bg-[color-mix(in_oklab,var(--home-error-bg)_25%,transparent)]' : ''}
        columns={[
          { title: 'الصنف', key: 'name', ...sortable('name'), width: 215, fixed: screens.md && !screens.lg ? 'right' : undefined, render: (_, item) => <div className="min-w-0">
            <Button type="text" className="pantry-table-name h-auto max-w-full whitespace-normal px-0 text-start font-bold text-home-text" onClick={() => onOpen(item)}>{item.name}</Button>
            {item.category && <p className="m-0 text-xs text-home-muted">{item.category}</p>}
          </div> },
          { title: 'الموجود الآن', key: 'quantity', ...sortable('quantity'), width: 200, render: (_, item) => <QuantityCell item={item} onSaved={onSaved} /> },
          { title: 'المكان', key: 'location', ...sortable('location'), width: 145, render: (_, item) => <div className="flex flex-col gap-1">
            <span>{item.location || 'غير محدد'}</span>
            <small className="text-home-muted">{item.lastCountedAt ? 'جرد ' + new Date(item.lastCountedAt).toLocaleDateString('ar-EG') : 'لم يُجرد بعد'}</small>
          </div> },
          { title: 'الصلاحية', key: 'expiry', ...sortable('expiry'), width: 135, render: (_, item) => item.expiresOn
            ? <span className={inventoryFlags(item, today).expired ? 'text-home-error-text' : ''}>{new Date(item.expiresOn + 'T12:00:00').toLocaleDateString('ar-EG')}</span>
            : <span className="text-home-muted">غير محددة</span> },
          { title: 'الحالة', key: 'attention', ...sortable('attention'), width: 200, render: (_, item) => <InventoryStatus item={item} today={today} /> },
          { title: 'الإجراءات', key: 'actions', width: 160, fixed: screens.md && !screens.lg ? 'left' : undefined, render: (_, item) =>
            <InventoryActions inline item={item} onOpen={onOpen} onShopping={onShopping} onMarkOut={onMarkOut} busy={actionBusy} /> },
        ]}
      />

      <div className="inventory-table-add-container border-t border-solid border-t-home-border bg-home-raised"><Collapse ghost items={[{ key: 'quick-add', label: 'إضافة سريعة داخل الجدول', children: <>
        <form
          className="inventory-inline-add flex flex-col gap-2.5 p-[14px_16px]"
          onSubmit={event => {
            event.preventDefault();
            void add();
          }}
          onKeyDown={event => {
            if (event.key === 'Escape' || (event.ctrlKey && event.key === 'Delete')) {
              event.preventDefault();
              clearForm();
            }
          }}
        >
          <div className="inventory-inline-primary-row grid grid-cols-[2fr_1fr_1fr_1.3fr_auto] gap-2.5 [align-items:end] max-[850.01px]:grid-cols-2 max-[850.01px]:gap-2 max-[600.01px]:grid-cols-1">
            <label className="inventory-inline-field flex flex-col gap-[5px] min-w-0 text-[12px] text-home-muted">
              <span>الصنف *</span>
              <Input
                ref={input}
                value={name}
                maxLength={160}
                disabled={busy}
                onChange={event => setName(event.target.value)}
                placeholder="اسم الصنف (مثل: حليب، أرز)…"
                required
              />
            </label>

            <label className="inventory-inline-field flex flex-col gap-[5px] min-w-0 text-[12px] text-home-muted">
              <span>الكمية</span>
              <Input
                value={quantity}
                inputMode="decimal"
                disabled={busy}
                onChange={event => setQuantity(event.target.value)}
                placeholder="رقم أو فارغة"
              />
            </label>

            <label className="inventory-inline-field flex flex-col gap-[5px] min-w-0 text-[12px] text-home-muted">
              <span>الوحدة</span>
              <AutoComplete
                value={unit}
                disabled={busy}
                onChange={setUnit}
                options={unitOptions}
                filterOption={(inputValue, option) =>
                  (option?.value?.toString() ?? '').toLowerCase().includes(inputValue.toLowerCase())
                }
                placeholder="كيلو، لتر، كيس…"
              />
            </label>

            <label className="inventory-inline-field flex flex-col gap-[5px] min-w-0 text-[12px] text-home-muted">
              <span>المكان</span>
              <Select
                showSearch
                value={location}
                disabled={busy}
                onChange={setLocation}
                options={locationOptions}
                optionFilterProp="label"
                filterOption={(inputVal, option) =>
                  (option?.label?.toString() ?? '').toLowerCase().includes(inputVal.toLowerCase())
                }
                placeholder="اختر أو ابحث عن المكان"
              />
            </label>

            <div className="inventory-inline-actions flex items-center gap-1.5 max-[850.01px]:col-span-full max-[850.01px]:flex max-[850.01px]:justify-between">
              <Button type="primary" htmlType="submit" loading={busy} icon={<Plus size={16} />}>
                حفظ
              </Button>
              <Button
                type="text"
                size="small"
                onClick={() => setShowDetailedAdd(!showDetailedAdd)}
                className="inventory-toggle-details-btn !text-[12px] !text-home-accent !p-[4px_8px]"
              >
                {showDetailedAdd ? 'إخفاء التفاصيل' : '+ تفاصيل (صلاحية/تصنيف)'}
              </Button>
            </div>
          </div>

          {showDetailedAdd && (
            <div className="inventory-inline-secondary-row flex items-center gap-3 flex-wrap pt-2.5 border-t border-dashed border-t-home-border">
              <label className="inventory-inline-field flex flex-col gap-[5px] min-w-0 text-[12px] text-home-muted">
                <span className="flex items-center gap-1"><TagIcon size={12} /> التصنيف</span>
                <AutoComplete
                  value={category}
                  disabled={busy}
                  onChange={setCategory}
                  options={categoryOptions}
                  filterOption={(inputValue, option) =>
                    (option?.value?.toString() ?? '').toLowerCase().includes(inputValue.toLowerCase())
                  }
                  placeholder="ألبان، خضروات، بقالة…"
                />
              </label>

              <label className="inventory-inline-field flex flex-col gap-[5px] min-w-0 text-[12px] text-home-muted">
                <span className="flex items-center gap-1"><Calendar size={12} /> الصلاحية</span>
                <Input
                  type="date"
                  value={expiresOn}
                  disabled={busy}
                  onChange={event => setExpiresOn(event.target.value)}
                />
              </label>

              <label className="inventory-inline-checkbox flex items-center gap-1.5 text-[12px] text-home-text cursor-pointer pt-3.5">
                <HomeCheckbox

                  checked={useFirst}
                  disabled={busy}
                  onChange={event => setUseFirst(event.target.checked)}
                />
                <span className="flex items-center gap-1"><Sparkles size={12} /> استخدم أولًا</span>
              </label>

              {(name || quantity || unit || category || expiresOn) && (
                <Button
                  type="text"
                  danger
                  size="small"
                  icon={<Trash2 size={13} />}
                  onClick={clearForm}
                  title="مسح الحقول (Esc)"
                >
                  مسح
                </Button>
              )}
            </div>
          )}
        </form>

        {error && <Alert showIcon type="error" title={error} className="inventory-table-alert m-[8px_16px]" />}
        <p className="inventory-table-hint text-[11px] text-home-muted p-[8px_16px_12px] leading-[1.7] m-0">
          الكمية هي الموجود الآن. اضغط اسم الصنف للتفاصيل الكاملة أو أيقونة القلم لتعديل الكمية سريعًا. Esc لمسح الحقول.
        </p>
      </> }]} />
      </div>
    </div>
  );
}
``````

---

## File: `src/features/home/inventory/InventoryItemUI.tsx`

```tsx
import { Dropdown, Tag, Tooltip } from 'antd';
import { Ellipsis, Pencil, ShoppingBasket, PackageX } from 'lucide-react';
import { HomeButton } from '../components/HomeButton';
import { inventoryFlags, type InventoryItem } from './inventoryModel';

export function InventoryStatus({ item, today }: { item: InventoryItem; today: string }) {
  const flags = inventoryFlags(item, today);
  const normal = !flags.out && !flags.low && !flags.expired && !flags.expiring && !flags.useFirst;
  return <div className="flex flex-wrap items-center gap-1" aria-label="حالة الصنف">
    {flags.out && <Tag color="default">نفد</Tag>}
    {flags.low && <Tag color="warning">كمية قليلة</Tag>}
    {flags.expired && <Tag color="error">تجاوز الصلاحية</Tag>}
    {flags.expiring && <Tag color="warning">{flags.days === 0 ? 'تنتهي اليوم' : `الصلاحية خلال ${flags.days} أيام`}</Tag>}
    {flags.useFirst && <Tag color="gold">استخدم أولًا</Tag>}
    {normal && <Tag color={item.quantity === null && item.state === 'unknown' ? 'default' : 'success'}>
      {item.quantity === null && item.state === 'unknown' ? 'الكمية غير معروفة' : 'متاح'}
    </Tag>}
  </div>;
}

export interface InventoryActionProps {
  item: InventoryItem;
  onOpen: (item: InventoryItem) => void;
  onShopping: (item: InventoryItem) => void;
  onMarkOut: (item: InventoryItem) => void;
  busy?: boolean;
  inline?: boolean;
}

export function InventoryActions({ item, onOpen, onShopping, onMarkOut, busy, inline = false }: InventoryActionProps) {
  if (inline) return <div className="flex items-center gap-1" role="group" aria-label={'إجراءات ' + item.name}>
    <Tooltip title="التفاصيل وسجل الجرد">
      <HomeButton aria-label={'تفاصيل ' + item.name} icon={<Pencil size={17} />} onClick={() => onOpen(item)} />
    </Tooltip>
    <Tooltip title="إضافة للمشتريات">
      <HomeButton aria-label={'إضافة للمشتريات: ' + item.name} icon={<ShoppingBasket size={17} />} disabled={busy} onClick={() => onShopping(item)} />
    </Tooltip>
    {item.quantity !== 0 && item.state !== 'out' && <Tooltip title="تسجيل النفاد">
      <HomeButton aria-label={'تسجيل نفاد: ' + item.name} icon={<PackageX size={17} />} disabled={busy} onClick={() => onMarkOut(item)} />
    </Tooltip>}
  </div>;
  return <Dropdown trigger={['click']} menu={{ items: [
    { key: 'edit', icon: <Pencil size={15} />, label: 'التفاصيل وسجل الجرد', onClick: () => onOpen(item) },
    { key: 'shopping', icon: <ShoppingBasket size={15} />, label: 'إضافة للمشتريات', disabled: busy, onClick: () => onShopping(item) },
    ...((item.quantity === 0 || item.state === 'out') ? [] : [{ key: 'out', label: 'تسجيل النفاد', disabled: busy, onClick: () => onMarkOut(item) }]),
  ] }}>
    <HomeButton className="shrink-0" aria-label={'إجراءات ' + item.name} icon={<Ellipsis size={18} />} />
  </Dropdown>;
}
``````

---

## File: `src/features/home/inventory/InventoryDialog.tsx`

```tsx
import { HomeFieldGrid } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { Checkbox as HomeCheckbox } from 'antd';
import { HomeInput as HomeTextField, HomeTextArea } from '../components/HomeInputs';
import { HomeConfirm } from '../HomeConfirm';
import { Select, AutoComplete } from 'antd';
import { useState } from 'react';
import { HomeModal } from '../components/HomeModal';
import { X } from 'lucide-react';
import { emptyInventory, INVENTORY_LOCATIONS, numericInput, type InventoryDraft, type InventoryItem, type InventoryMode } from './inventoryModel';
import { deleteInventory, saveInventoryBatch } from './inventoryRepository';

export function InventoryDialog({ original, onClose, onSaved }: { original?: InventoryItem; onClose: () => void; onSaved: (text: string) => void }) {
  const [draft, setDraft] = useState<InventoryDraft>(original ?? emptyInventory());
  const [quantity, setQuantity] = useState(original?.quantity?.toString() ?? '');
  const [mode, setMode] = useState<InventoryMode>('count');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<'close' | 'delete' | null>(null);
  const [dirty, setDirty] = useState(false);
  const update = <K extends keyof InventoryDraft>(key: K, value: InventoryDraft[K]) => { setDraft(current => ({ ...current, [key]: value })); setDirty(true); };
  const close = () => { if (!busy) { if (dirty) setConfirmation('close'); else onClose(); } };
  const submit = async () => {
    if (busy) return; setError(''); setBusy(true);
    try { const parsed = numericInput(quantity); await saveInventoryBatch([{ draft: { ...draft, quantity: parsed, state: parsed === 0 ? 'out' : parsed !== null ? draft.state === 'low' ? 'low' : 'available' : draft.state }, original, mode }]); onSaved('تم حفظ الصنف وسجل التغيير.'); onClose(); } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحفظ.'); } finally { setBusy(false); }
  };
  return <><HomeModal open={true} onClose={close} title={original ? 'تحديث الصنف' : 'إضافة صنف'} width={680} className="inventory-dialog bg-home-panel border border-solid border-home-border flex flex-col overflow-hidden" onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); void submit(); } }}>
    <header className="inventory-dialog-header [.home-theme_&]:!bg-home-panel [.home-theme_&]:!shadow-none flex justify-between gap-3 border-b border-solid border-b-home-border p-[18px_22px] max-[600.01px]:p-3.5"><div><h2>{original ? 'تحديث الصنف' : 'إضافة صنف'}</h2><p>اترك الكمية فارغة إذا كانت غير معروفة. لكل دفعة ذات صلاحية مختلفة سجل منفصل.</p></div><HomeButton icon={<X size={20} />} className="home-icon-button w-11 h-11 grid place-items-center bg-transparent border border-solid border-transparent rounded-home-control text-home-muted hover:bg-home-raised hover:text-home-text" type="button" disabled={busy} onClick={close} aria-label="إغلاق"></HomeButton></header>
    <form id="inventory-form" className="inventory-dialog-body p-[16px_22px] overflow-y-auto overscroll-contain flex flex-col gap-3.5 min-h-0 flex-1 max-[600.01px]:p-3.5" onSubmit={event => { event.preventDefault(); void submit(); }}>
      {original && <div className="home-list-filters flex gap-2 mb-4 overflow-x-auto p-0.5 [&_button]:flex [&_button]:items-center [&_button]:gap-1.5 [&_button]:whitespace-nowrap [&_button]:min-h-9.5 [&_button]:p-[7px_14px] [&_button]:rounded-[10px] [&_button]:border [&_button]:border-solid [&_button]:border-home-border [&_button]:text-home-muted [&_button]:bg-transparent [&_button]:text-[12.5px] [&_button]:font-semibold [&_button[aria-pressed='true']]:text-home-green-text [&_button[aria-pressed='true']]:bg-home-green-bg [&_button[aria-pressed='true']]:border-home-green-border [&_button[aria-pressed='true']]:font-bold [&_span]:text-[11.5px] [&_span]:opacity-[.9] max-[600.01px]:[&_button]:p-[8px_11px] max-[600.01px]:[&_button]:text-[12px] max-[600.01px]:[&_button]:gap-1.5 max-[700.01px]:[.inventory-library_&]:overflow-x-auto max-[700.01px]:[.inventory-library_&]:flex-nowrap" aria-label="نوع التغيير">{([{ id: 'count', label: 'جرد الموجود الآن' }, { id: 'purchase', label: 'إضافة مشتريات' }, { id: 'edit', label: 'تصحيح البيانات' }] as const).map(item => <HomeButton key={item.id} type="button" aria-pressed={mode === item.id} onClick={() => { setMode(item.id); if (item.id === 'purchase') { setQuantity(''); update('state', 'available'); } else setQuantity(original?.quantity?.toString() ?? ''); }}>{item.label}</HomeButton>)}</div>}
      <p className="home-muted">{!original ? 'ابدأ باسم الصنف ومكانه. الكمية والتفاصيل الأخرى اختيارية إذا لم تعرفها الآن.' : mode === 'purchase' ? 'الكمية المدخلة تضاف للموجود، بشرط معرفة الكمية السابقة وتطابق الوحدة.' : mode === 'count' ? 'الكمية المدخلة تستبدل آخر كمية مسجلة. الأصناف الأخرى لا تتغير.' : 'تصحيح البيانات لا يغيّر تاريخ آخر جرد.'}</p>
      <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">الصنف<HomeTextField autoFocus required maxLength={160} value={draft.name} onChange={event => update('name', event.target.value)} placeholder="مثل الحليب أو الأرز" /></label>
      <HomeFieldGrid className="inventory-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1"><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">{mode === 'purchase' ? 'الكمية المشتراة' : 'الكمية الموجودة'}<HomeTextField inputMode="decimal" value={quantity} onChange={event => { setQuantity(event.target.value); setDirty(true); }} placeholder="غير معروفة" /></label><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">الوحدة<AutoComplete aria-label="وحدة الصنف" value={draft.unit} onChange={value=>update('unit',value)} options={['كيلو','جرام','لتر','كيس','قطعة','علبة','برطمان'].map(value=>({value}))} placeholder="اختر أو اكتب الوحدة" /></label></HomeFieldGrid>
      {!quantity.trim() && mode !== 'purchase' && <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">حالة الكمية<Select aria-label="حالة الكمية" value={draft.state} onChange={value => update('state', value)} options={[{value:'unknown',label:'غير معروفة'},{value:'available',label:'موجود'},{value:'low',label:'قليل'},{value:'out',label:'نفد'}]} /></label>}
      <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">المكان<Select aria-label="مكان الصنف" value={draft.location} onChange={value=>update('location',value)} options={[...new Set([...INVENTORY_LOCATIONS,draft.location])].map(value=>({value,label:value}))} /></label>
      <details className="inventory-extra" open={!!original}><summary>الصلاحية والتنبيهات وتفاصيل إضافية (اختياري)</summary><div className="inventory-extra-body"><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">التصنيف<HomeTextField maxLength={120} value={draft.category} onChange={event=>update('category',event.target.value)} placeholder="ألبان، خضروات…" /></label>
      <HomeFieldGrid className="inventory-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1"><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">تاريخ الصلاحية<HomeTextField type="date" value={draft.expiresOn ?? ''} onChange={event => update('expiresOn', event.target.value || null)} /></label><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">التنبيه عند كمية<HomeTextField type="number" min={0} step="any" value={draft.lowThreshold ?? ''} onChange={event => update('lowThreshold', event.target.value === '' ? null : Number(event.target.value))} placeholder="بنفس وحدة الصنف" /></label></HomeFieldGrid>
      <div className="recipe-checks flex flex-wrap gap-4 text-[13px] font-semibold [&_label]:inline-flex [&_label]:items-center [&_label]:gap-1.5 [&_label]:cursor-pointer"><label><HomeCheckbox  checked={draft.useFirst} onChange={event => update('useFirst', event.target.checked)} /> استخدم أولًا</label><label><HomeCheckbox  checked={draft.approximate} onChange={event => update('approximate', event.target.checked)} /> الكمية تقريبية</label></div>
      <details><summary>حجم العبوة وملاحظات</summary><HomeFieldGrid className="inventory-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1"><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">حجم العبوة<HomeTextField type="number" min={0.001} step="any" value={draft.packageSize ?? ''} onChange={event => update('packageSize', event.target.value === '' ? null : Number(event.target.value))} placeholder="مثال: ٠٫٥" /></label><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">وحدة حجم العبوة<HomeTextField value={draft.packageUnit} onChange={event => update('packageUnit', event.target.value)} maxLength={120} placeholder="كيلو" /></label></HomeFieldGrid><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">ملاحظات<HomeTextArea rows={2} value={draft.notes} maxLength={4000} onChange={event => update('notes', event.target.value)} /></label></details>
      </div></details>
      {original && <details><summary>سجل الجرد والتغييرات ({original.history.length})</summary><p className="home-muted">الفروق تقديرية، ولا تثبت الاستهلاك الفعلي مع وجود مشتريات أو هدر غير مسجلين.</p><ol className="inventory-history">{[...original.history].reverse().map(entry => <li key={entry.id}><strong>{entry.kind === 'count' ? 'جرد' : entry.kind === 'purchase' ? 'مشتريات' : 'تصحيح'}</strong><span>{new Date(entry.at).toLocaleString('ar-EG')} · {entry.before ?? 'غير معروف'} ← {entry.after ?? 'غير معروف'} {entry.unit}</span>{entry.delta !== null && <small>فرق مسجل: {entry.delta > 0 ? '+' : ''}{entry.delta} {entry.unit}</small>}</li>)}</ol></details>}
    </form><footer className="inventory-dialog-footer p-[14px_22px] border-t border-solid border-t-home-border shrink-0 flex flex-col gap-2.5 max-[600.01px]:p-[12px_14px_max(12px,env(safe-area-inset-bottom))]">{error && <p className="home-error p-[12px_16px] border border-solid border-home-border rounded-home-control bg-home-error-bg text-home-error-text text-[14px]" role="alert">{error}</p>}<div className="inventory-footer-buttons flex gap-[9px] flex-wrap items-center"><HomeButton variant="primary" type="submit" form="inventory-form" className="home-primary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-button border border-solid border-home-button text-home-button-text hover:bg-home-button-hover [.home-quick-add_&]:min-h-9 [.home-quick-add_&]:p-[6px_14px] [.home-quick-add_&]:rounded-[10px] [.home-quick-add_&]:text-[13px] max-[600.01px]:[.home-inline-empty_&]:w-full max-[600.01px]:[.home-quick-add_&]:p-[10px_12px]" disabled={busy}>حفظ</HomeButton><HomeButton variant="secondary" type="button" className="home-secondary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px]" onClick={close} disabled={busy}>إلغاء</HomeButton>{original && <HomeButton variant="secondary" type="button" className="home-secondary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px]" onClick={() => setConfirmation('delete')}>حذف الصنف</HomeButton>}</div></footer>
  </HomeModal><HomeConfirm open={!!confirmation} busy={busy} title={confirmation === 'delete' ? 'حذف الصنف وسجله؟' : 'تغييرات غير محفوظة'} description={confirmation === 'delete' ? 'سيُحذف الصنف وسجل الجرد الخاص به. يمكنك تسجيل النفاد بدلًا من الحذف للاحتفاظ بالسجل.' : 'لم تحفظ تغييرات هذا الصنف بعد. يمكنك متابعة الإدخال أو تجاهل التغييرات والإغلاق.'} confirmText={confirmation === 'delete' ? 'حذف الصنف' : 'تجاهل وإغلاق'} onCancel={() => setConfirmation(null)} onConfirm={async () => { if (confirmation === 'close') { onClose(); return; } if (!original || busy) return; setBusy(true); try { await deleteInventory(original); onSaved('تم حذف الصنف.'); onClose(); } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحذف.'); setConfirmation(null); } finally { setBusy(false); } }} /></>;
}
``````

---

## File: `src/features/home/inventory/InventoryBulkDialog.tsx`

```tsx
import { HomeAntButton as Button } from '../components/HomeButton';
import { HomeConfirm } from '../HomeConfirm';
import { useState } from 'react';
import { Alert, AutoComplete, Card, Checkbox, Collapse, Grid, Input, Modal, Segmented, Select, Space, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DataTable } from '../../../shared/ui';
import type { ClipboardEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { inventoryRows, inventoryDraftsToCells, INVENTORY_COLUMNS, parseDelimited } from './inventoryImport';
import { inventoryIdentity, INVENTORY_LOCATIONS, type InventoryItem, type InventoryDraft, type InventoryMode } from './inventoryModel';
import { saveInventoryBatch, type InventoryChange } from './inventoryRepository';

const blankRow = () => ['', '', '', 'غير محدد', '', '', ''];
export function InventoryBulkDialog({ items, initialTab = 'grid', onClose, onSaved }: { initialTab?: 'paste' | 'grid'; items: InventoryItem[]; onClose: () => void; onSaved: (text: string) => void }) {
  const screens = Grid.useBreakpoint();
  const [beforeImport, setBeforeImport] = useState<string[][] | null>(null);
  const [importHint, setImportHint] = useState('');
  const [rows, setRows] = useState<string[][]>([blankRow()]);
  const [tab, setTab] = useState<'grid' | 'paste' | 'text'>(initialTab);
  const [text, setText] = useState('');
  const [location, setLocation] = useState('غير محدد');
  const [mode, setMode] = useState<InventoryMode>('count');
  const [full, setFull] = useState(false);
  const [plan, setPlan] = useState<InventoryChange[] | null>(null);
  const [omitted, setOmitted] = useState<InventoryItem[]>([]);
  const [confirmMissing, setConfirmMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [discard, setDiscard] = useState(false);
  const close = () => { if (busy) return; if (plan || text.trim() || rows.some(row => row.some((cell, index) => index !== 3 && cell.trim()))) setDiscard(true); else onClose(); };
  const preview = (drafts: InventoryDraft[]) => {
    const identities = new Set<string>();
    const changes = drafts.map(draft => {
      const key = inventoryIdentity(draft);
      if (identities.has(key)) throw new Error(`الصنف «${draft.name}» مكرر بنفس المكان والصلاحية. ادمج الصفوف أو حدد دفعة مختلفة.`);
      identities.add(key);
      const matches = items.filter(item => inventoryIdentity(item) === key);
      if (matches.length > 1) throw new Error(`يوجد أكثر من سجل للصنف «${draft.name}»؛ حدّث كل دفعة من قائمتها لتجنب دمج غير مقصود.`);
      const original = matches[0];
      if (mode === 'purchase' && (draft.quantity === null || draft.quantity <= 0 || original && (original.quantity === null || original.unit !== draft.unit))) throw new Error(`مشتريات «${draft.name}» تحتاج كمية موجبة ووحدة مطابقة وكمية سابقة معروفة. استخدم الجرد عند عدم المعرفة.`);
      // Optional details not supplied by the sheet should not erase known metadata.
      return { draft: original ? { ...draft, category: draft.category || original.category, notes: draft.notes || original.notes, useFirst: original.useFirst, lowThreshold: original.lowThreshold, packageSize: original.packageSize, packageUnit: original.packageUnit } : draft, original, mode };
    });
    if (full && mode === 'count' && changes.some(change => change.draft.location !== location)) throw new Error('الجرد الكامل يجب أن يحتوي أصناف المكان المختار فقط.');
    setOmitted(full && mode === 'count' ? items.filter(item => item.location === location && item.state !== 'out' && !changes.some(change => change.original?.id === item.id)) : []);
    setPlan(changes); setConfirmMissing(false); setError('');
  };
  const importRows = (drafts: InventoryDraft[]) => {
    const existing = rows.filter(row => row.some((cell, index) => index !== 3 && cell.trim()));
    if (existing.length + drafts.length > 500) throw new Error('الحد الأقصى ٥٠٠ صنف. قسّم الإدخال إلى دفعات.');
    setBeforeImport(rows.map(row => [...row]));
    setRows([...existing, ...inventoryDraftsToCells(drafts, location)]);
    setTab('grid'); setText(''); setPlan(null); setError('');
    setImportHint('أُضيف ' + drafts.length + ' صنف للجدول. يمكنك تعديلها قبل الحفظ.');
  };
  const makePreview = () => {
    try {
      const source = tab === 'grid' ? rows.filter(row => row.some((value, index) => index !== 3 && value.trim())) : tab === 'paste' ? parseDelimited(text) : text.split('\n').filter(line => line.trim()).map(line => { const match = line.trim().match(/^(.+?)\s+([0-9٠-٩۰-۹]+(?:[.٫,][0-9٠-٩۰-۹]+)?)\s+(.+)$/); return match ? [match[1], match[2], match[3], location] : [line.trim(), '', '', location]; });
      if (tab === 'grid') preview(inventoryRows(source)); else importRows(inventoryRows(source));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'راجع البيانات.'); }
  };
  const file = async (upload: File) => {
    if (upload.size > 2 * 1024 * 1024) { setError('الحد الأقصى للملف ٢ ميجابايت.'); return; }
    setBusy(true); setError('');
    try {
      if (/\.xlsx$/i.test(upload.name)) { const { readSheet } = await import('read-excel-file/browser'); importRows(inventoryRows(await readSheet(upload))); }
      else if (/\.(csv|tsv)$/i.test(upload.name)) importRows(inventoryRows(parseDelimited(await upload.text())));
      else throw new Error('اختر XLSX أو CSV أو TSV. احفظ ملفات XLS القديمة بصيغة XLSX أولًا.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر قراءة الملف.'); } finally { setBusy(false); }
  };
  const save = async () => {
    if (!plan || busy || omitted.length > 0 && !confirmMissing) return;
    setBusy(true); setError('');
    try { await saveInventoryBatch([...plan, ...omitted.map(original => ({ original, mode: 'count' as const, draft: { ...original, state: 'out' as const, quantity: 0 } }))]); onSaved(`تم حفظ ${plan.length} صنف${omitted.length ? ` وتسجيل نفاد ${omitted.length} صنف` : ''}.`); onClose(); } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحفظ.'); } finally { setBusy(false); }
  };

  const updateCell = (row: number, column: number, value: string) => { setBeforeImport(null); setRows(current => current.map((cells, i) => i === row ? cells.map((cell, j) => j === column ? value : cell) : cells)); };
  const pasteGrid = (event: ClipboardEvent<HTMLDivElement>) => {
    const pasted = event.clipboardData.getData('text/plain');
    if (!pasted.includes('\t') && !pasted.includes('\n')) return;
    event.preventDefault();
    try { const imported = inventoryRows(parseDelimited(pasted)); importRows(imported); } catch (reason) { setError(reason instanceof Error ? reason.message : 'راجع عناوين الأعمدة.'); }
  };
  const units = ['كيلو','جرام','لتر','كيس','قطعة','علبة','برطمان'].map(value => ({ value }));
  const places = [...new Set([...INVENTORY_LOCATIONS, ...items.map(item => item.location)])].map(value => ({ value, label: value }));
  const data = rows.map((cells, index) => ({ key: index, index, cells }));
  const columns: ColumnsType<typeof data[number]> = [
    { title: 'الصنف', width: 220, render: (_, row) => <Input aria-label="اسم الصنف" value={row.cells[0]} placeholder="اسم الصنف" onChange={event => updateCell(row.index, 0, event.target.value)} /> },
    { title: 'الكمية', width: 110, render: (_, row) => <Input aria-label="الكمية" inputMode="decimal" value={row.cells[1]} placeholder="غير معروف" onChange={event => updateCell(row.index, 1, event.target.value)} /> },
    { title: 'الوحدة', width: 130, render: (_, row) => <AutoComplete aria-label="الوحدة" options={units} value={row.cells[2]} placeholder="اختر أو اكتب" style={{ width: '100%' }} onChange={value => updateCell(row.index, 2, value)} /> },
    { title: 'المكان', width: 160, render: (_, row) => <Select aria-label="المكان" value={row.cells[3]} options={places} style={{ width: '100%' }} onChange={value => updateCell(row.index, 3, value)} /> },
    { title: '', width: 50, render: (_, row) => <Button type="text" aria-label="حذف الصف" icon={<X size={16} />} onClick={() => { setBeforeImport(null); setRows(current => current.filter((_, index) => index !== row.index)); }} /> },
  ];
  const extra = (row: typeof data[number]) => <div className="inventory-extra-fields">{[4, 5, 6].map(index => <label key={index}>{INVENTORY_COLUMNS[index]}<Input type={index === 5 ? 'date' : 'text'} value={row.cells[index]} onChange={event => updateCell(row.index, index, event.target.value)} /></label>)}</div>;
  return <><Modal open title="الجرد وإدخال الأصناف" width={1020} centered className="home-theme inventory-antd-modal" maskClosable={false} onCancel={close} styles={{ body: { maxHeight: '68dvh', overflowY: 'auto', padding: '16px 0' } }} footer={<Space wrap>{plan ? <><Button disabled={busy} onClick={() => setPlan(null)}>رجوع للتعديل</Button><Button type="primary" loading={busy} disabled={omitted.length > 0 && !confirmMissing} onClick={() => void save()}>تأكيد حفظ {plan.length} صنف</Button></> : <Button type="primary" loading={busy} onClick={makePreview}>{tab === 'grid' ? 'معاينة البيانات' : 'إضافة إلى الجدول'}</Button>}</Space>}>
    {!plan ? <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div className="inventory-bulk-toolbar"><Segmented value={mode} onChange={value => { setMode(value as InventoryMode); setFull(false); }} options={[{ value: 'count', label: 'جرد الموجود' }, { value: 'purchase', label: 'إضافة مشتريات' }]} /><Select aria-label="المكان الافتراضي" value={location} options={places} style={{ minWidth: 160 }} onChange={value => { setBeforeImport(null); setLocation(value); setRows(current => current.map(row => row[3] === location || row[3] === 'غير محدد' ? row.map((cell, i) => i === 3 ? value : cell) : row)); }} /></div>
      <Typography.Text type="secondary">{mode === 'count' ? 'الكمية المدخلة تستبدل آخر مسجل. الأصناف غير المذكورة لا تتغير.' : 'الكمية المدخلة تُضاف للموجود؛ يلزم معرفة الكمية السابقة وتطابق الوحدة.'}</Typography.Text>
      <Segmented block value={tab} onChange={value => setTab(value as typeof tab)} options={[{ value: 'grid', label: 'جدول الأصناف' }, { value: 'paste', label: 'Excel / ملف' }, { value: 'text', label: 'نص سريع' }]} />
      {importHint && <Alert type="success" showIcon title={importHint} action={beforeImport && <Button size="small" onClick={() => { setRows(beforeImport); setBeforeImport(null); setImportHint('تم التراجع عن آخر استيراد.'); }}>تراجع</Button>} />}
      {tab === 'grid' ? <div onPaste={pasteGrid}><Alert type="info" showIcon title="الصق خلايا Excel في أي خانة بالجدول. انسخ العناوين معها إذا اختلف ترتيب الأعمدة." style={{ marginBottom: 12 }} />{screens.md ? <DataTable columns={columns} dataSource={data} pagination={false} size="small" scroll={{ x: 720 }} expandable={{ expandedRowRender: extra, columnTitle: 'تفاصيل', columnWidth: 65 }} /> : <Space orientation="vertical" style={{ width: '100%' }}>{data.map(row => <Card key={row.key} size="small" title={'صنف ' + (row.index + 1)} extra={<Button type="text" aria-label="حذف الصف" icon={<X size={16} />} onClick={() => { setBeforeImport(null); setRows(current => current.filter((_, i) => i !== row.index)); }} />}><Space orientation="vertical" style={{ width: '100%' }}>{columns.slice(0, 4).map((column, index) => <div key={index} className="inventory-mobile-field"><span>{INVENTORY_COLUMNS[index]}</span>{column.render?.(undefined, row, row.index) as React.ReactNode}</div>)}<Collapse ghost size="small" items={[{ key: 'extra', label: 'تفاصيل اختيارية', children: extra(row) }]} /></Space></Card>)}</Space>}<Button icon={<Plus size={16} />} style={{ marginTop: 12 }} disabled={rows.length >= 500} onClick={() => { setBeforeImport(null); setRows(current => [...current, ['', '', '', location, '', '', '']]); }}>إضافة صنف</Button></div> : <Space orientation="vertical" style={{ width: '100%' }}><Typography.Text>{tab === 'paste' ? 'انسخ الجدول من Excel والصقه هنا، أو اختر ملفًا.' : 'صنف في كل سطر: بانيه ٣٫٥ كيلو. ويمكن كتابة الاسم فقط.'}</Typography.Text><Input.TextArea value={text} onChange={event => setText(event.target.value)} autoSize={{ minRows: 5, maxRows: 9 }} placeholder={tab === 'paste' ? INVENTORY_COLUMNS.join('\t') : 'بانيه ٣٫٥ كيلو\nحليب ٩ أكياس'} />{tab === 'paste' && <label className="inventory-file-label">اختيار XLSX أو CSV أو TSV — الورقة الأولى، بحد أقصى ٢ ميجابايت<input type="file" accept=".xlsx,.csv,.tsv" disabled={busy} onChange={event => { const upload = event.target.files?.[0]; if (upload) void file(upload); event.target.value = ''; }} /></label>}</Space>}
      <Collapse size="small" items={[{ key: 'advanced', label: 'خيارات الجرد وطريقة النقل', children: <Space orientation="vertical">{mode === 'count' && <Checkbox checked={full} onChange={event => setFull(event.target.checked)}>جرد كامل لـ«{location}» مع مراجعة الأصناف الغائبة قبل تسجيل نفادها.</Checkbox>}<Typography.Text type="secondary">انسخ العناوين لدعم أي ترتيب. بدون عناوين: {INVENTORY_COLUMNS.join('، ')}. الكمية المجهولة فارغة، والصلاحية YYYY-MM-DD.</Typography.Text></Space> }]} />
    </Space> : <Space orientation="vertical" style={{ width: '100%' }}><Alert type="info" title="راجع آخر كمية والكمية بعد الحفظ" /><DataTable rowKey={(_, index) => String(index)} pagination={false} size="small" scroll={{ x: 500 }} dataSource={plan} columns={[{ title: 'الصنف', render: (_, change) => change.draft.name }, { title: 'المكان', render: (_, change) => change.draft.location }, { title: 'آخر مسجل', render: (_, change) => change.original?.quantity ?? 'غير معروف' }, { title: 'بعد الحفظ', render: (_, change) => String(mode === 'purchase' && change.original ? change.original.quantity! + change.draft.quantity! : change.draft.quantity ?? 'غير معروف') + ' ' + change.draft.unit }]} />{omitted.length > 0 && <Alert type="warning" title="أصناف غائبة عن الجرد الكامل" description={<><p>{omitted.map(item => item.name).join('، ')}</p><Checkbox checked={confirmMissing} onChange={event => setConfirmMissing(event.target.checked)}>أؤكد أنها نفدت وأريد تسجيلها صفرًا.</Checkbox></>} />}</Space>}
    {error && <Alert style={{ marginTop: 16 }} type="error" showIcon title={error} />}
  </Modal><HomeConfirm open={discard} title="الجرد لم يُحفظ بعد" description="لديك صفوف أو تعديلات غير محفوظة. هل تريد متابعة إدخال الجرد أم تجاهل البيانات وإغلاق النافذة؟" confirmText="تجاهل وإغلاق" onConfirm={onClose} onCancel={() => setDiscard(false)} /></>;
}
``````

---

## File: `src/features/home/inventory/PantryReview.tsx`

```tsx
import { HomeAntButton as Button } from '../components/HomeButton';
import { useRef, useState } from 'react';
import { Alert, Checkbox, Input, Modal, Select } from 'antd';
import { HomeConfirm } from '../HomeConfirm';
import { numericInput, type InventoryItem } from './inventoryModel';
import { saveInventoryBatch, type InventoryChange } from './inventoryRepository';

interface Props {
  items: InventoryItem[];
  initialPlace: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function PantryReview({ items, initialPlace, onClose, onSaved }: Props) {
  // Keep the quantities seen at the start so concurrent changes are detected on save.
  const [snapshot] = useState(() => [...items].sort((a, b) => a.name.localeCompare(b.name, 'ar')));
  const places = [...new Set(snapshot.map(item => item.location))];
  const [place, setPlace] = useState(places.includes(initialPlace) ? initialPlace : places[0]);
  const [reviewed, setReviewed] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string>>({});
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const count = Object.keys(reviewed).length;
  const rows = snapshot.filter(item => item.location === place);
  const close = () => {
    if (lock.current) return;
    if (count) setDiscard(true); else onClose();
  };
  const mark = (id: string, value?: string) => {
    setReviewed(previous => {
      const next = { ...previous };
      if (value === undefined) delete next[id]; else next[id] = value;
      return next;
    });
    setError('');
  };
  const save = async () => {
    if (lock.current || !count) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const changes: InventoryChange[] = rows.filter(item => item.id in reviewed).map(original => {
        const quantity = numericInput(reviewed[original.id]);
        const state = quantity === original.quantity ? original.state : quantity === null ? 'unknown' : quantity === 0 ? 'out' : 'available';
        const unit = original.unit || units[original.id]?.trim() || '';
        if (quantity !== null && quantity > 0 && !unit) throw new Error('حدد وحدة «' + original.name + '» قبل الحفظ.');
        return { original, mode: 'count', draft: { ...original, quantity, unit, state } };
      });
      await saveInventoryBatch(changes);
      onSaved('تم حفظ جرد ' + place + ' · ' + count + ' صنف.');
      onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر حفظ الجرد.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return <>
    <Modal open centered title="جرد مكان" className="home-theme" onCancel={close} maskClosable={false}
      footer={<Button type="primary" loading={busy} disabled={!count} onClick={() => void save()}>حفظ الجرد ({count})</Button>}>
      <div className="pantry-review [&_p]:text-home-muted [&_small]:text-home-muted [&_small]:grid [&_small]:gap-1 [&_small]:text-[12px] grid gap-3 max-h-[65dvh] overflow-auto [&>label]:grid [&>label]:gap-1">
        <label>مكان الجرد<Select value={place} disabled={busy || count > 0} options={places.map(value => ({ value, label: value }))} onChange={setPlace} /></label>
        <p>علّم الصنف لو الكمية زي ما هي، أو اكتب الموجود دلوقتي. الحفظ للأصناف المحددة فقط.</p>
        {rows.map(item => <div className="pantry-review-row grid grid-cols-[minmax(0,1fr)_minmax(95px,32%)] items-center gap-2.5 border-b border-solid border-b-home-border p-[8px_0]" key={item.id}>
          <Checkbox disabled={busy} checked={item.id in reviewed} onChange={event => mark(item.id, event.target.checked ? String(item.quantity ?? '') : undefined)}>
            <strong>{item.name}</strong><small>{item.expiresOn && 'صلاحية ' + item.expiresOn + ' · '}آخر كمية: {item.quantity ?? 'غير معروفة'} {item.unit}</small>
          </Checkbox>
          <div className="pantry-count-input grid gap-[5px]"><Input inputMode="decimal" aria-label={'الموجود الآن من ' + item.name} disabled={busy} placeholder="غير معروفة"
            value={reviewed[item.id] ?? String(item.quantity ?? '')} suffix={item.unit || undefined}
            onChange={event => mark(item.id, event.target.value)} />
            {!item.unit && item.id in reviewed && <Input aria-label={'وحدة ' + item.name} placeholder="الوحدة، مثل كيلو" value={units[item.id] ?? ''} disabled={busy} onChange={event => setUnits(previous => ({ ...previous, [item.id]: event.target.value }))} />}
          </div>
        </div>)}
        {error && <Alert type="error" showIcon title={error} />}
      </div>
    </Modal>
    <HomeConfirm open={discard} title="الجرد لم يُحفظ" description="هل تريد تجاهل الأصناف التي راجعتها؟" confirmText="تجاهل وإغلاق" onConfirm={onClose} onCancel={() => setDiscard(false)} />
  </>;
}
``````

---

## File: `src/features/home/inventory/inventory.css`

```css
/* Compatibility only: Ant internal elements and the legacy app shell.
   Household layout and component styles live in JSX className attributes. */
/*! tailwindcss v4.3.3 | MIT License | https://tailwindcss.com */
.pantry-display-controls .ant-segmented-item-label {
  display: flex;
  min-height: calc(var(--spacing, 0.25rem) * 10);
  align-items: center;
  justify-content: center;
}
.pantry-item-title .ant-btn-content, .pantry-table-name .ant-btn-content {
  display: block !important;
  text-align: start;
  overflow-wrap: anywhere;
}
.pantry-items .ant-tag {
  margin-inline-end: 0px;
  white-space: normal;
}
.inventory-dialog-tabs .ant-tabs-nav {
  margin-bottom: calc(var(--spacing, 0.25rem) * 3) !important;
}
.inventory-inline-field input,.inventory-inline-field .ant-select,.inventory-inline-field .ant-input {
  font-size: 13px !important;
}
@media (max-width:700px) {
  .inventory-filters>.ant-select {
    min-width: 0px !important;
    flex: 1;
  }
}
``````

---

## File: `src/features/home/inventory/inventoryModel.ts`

```ts
import { normalizeFoodText } from '../recipes/recipeModel';
export const INVENTORY_LOCATIONS = ['الثلاجة', 'الديب فريزر', 'التموين', 'غير محدد'] as const;
export type StockState = 'available' | 'low' | 'out' | 'unknown';
export type InventoryMode = 'count' | 'purchase' | 'edit';
export interface InventoryEntry { id: string; at: string; kind: InventoryMode; before: number | null; after: number | null; unit: string; delta: number | null; note: string }
export interface InventoryItem {
  id: string; name: string; category: string; location: string; quantity: number | null; unit: string; state: StockState;
  approximate: boolean; packageSize: number | null; packageUnit: string; expiresOn: string | null; useFirst: boolean; lowThreshold: number | null;
  notes: string; lastCountedAt: string | null; history: InventoryEntry[]; createdAt: string; updatedAt: string;
}
export type InventoryDraft = Omit<InventoryItem, 'id' | 'lastCountedAt' | 'history' | 'createdAt' | 'updatedAt'>;
export const emptyInventory = (): InventoryDraft => ({ name: '', category: '', location: 'غير محدد', quantity: null, unit: '', state: 'unknown', approximate: false, packageSize: null, packageUnit: '', expiresOn: null, useFirst: false, lowThreshold: null, notes: '' });
export function numericInput(value: string): number | null {
  const normalized = value.trim().replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 1776)).replace(/[٫,]/g, '.');
  if (!normalized) return null;
  if (!/^\d+(\.\d+)?$/.test(normalized)) throw new Error('الكمية يجب أن تكون رقمًا موجبًا أو فارغة إذا لم تكن معروفة.');
  const result = Number(normalized);
  if (!Number.isFinite(result) || result > 100000000) throw new Error('الكمية أكبر من الحد المسموح.');
  return result;
}
export function validStockDate(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(value + 'T12:00:00Z'); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value; }
export function cleanInventory(draft: InventoryDraft): InventoryDraft {
  if (typeof draft.name !== 'string' || !draft.name.trim() || draft.name.trim().length > 160) throw new Error('اسم الصنف مطلوب، بحد أقصى ١٦٠ حرف.');
  for (const key of ['category', 'location', 'unit', 'packageUnit', 'notes'] as const) if (typeof draft[key] !== 'string' || draft[key].length > (key === 'notes' ? 4000 : 120)) throw new Error('راجع بيانات الصنف.');
  for (const value of [draft.quantity, draft.packageSize, draft.lowThreshold]) if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100000000)) throw new Error('راجع الأرقام؛ الكمية المجهولة تُترك فارغة.');
  if (draft.packageSize !== null && draft.packageSize <= 0) throw new Error('حجم العبوة يجب أن يكون أكبر من صفر.');
  if (!['available', 'low', 'out', 'unknown'].includes(draft.state) || typeof draft.useFirst !== 'boolean' || typeof draft.approximate !== 'boolean') throw new Error('حالة الصنف غير صحيحة.');
  if (draft.expiresOn !== null && !validStockDate(draft.expiresOn)) throw new Error('تاريخ الصلاحية غير صحيح.');
  if (draft.quantity !== null && draft.quantity > 0 && !draft.unit.trim()) throw new Error('حدد وحدة الكمية، مثل كيلو أو كيس أو قطعة.');
  const quantity = draft.state === 'out' ? 0 : draft.quantity;
  return { ...draft, name: draft.name.trim(), category: draft.category.trim(), location: draft.location.trim() || 'غير محدد', unit: draft.unit.trim(), packageUnit: draft.packageUnit.trim(), notes: draft.notes.trim(), quantity, state: quantity === 0 ? 'out' : quantity !== null ? draft.state === 'low' ? 'low' : 'available' : draft.state };
}
export function validateInventoryRecord(value: unknown): asserts value is InventoryItem {
  if (!value || typeof value !== 'object') throw new Error('سجل مخزون غير صحيح.');
  const row = value as InventoryItem;
  const cleaned = cleanInventory(row);
  if (cleaned.quantity !== row.quantity || cleaned.state !== row.state) throw new Error('الكمية لا تطابق حالة الصنف.');
  if (typeof row.id !== 'string' || !row.id || row.id.length > 512 || !Array.isArray(row.history) || ![row.createdAt, row.updatedAt].every(at => typeof at === 'string' && Number.isFinite(Date.parse(at))) || row.lastCountedAt !== null && (typeof row.lastCountedAt !== 'string' || !Number.isFinite(Date.parse(row.lastCountedAt)))) throw new Error('سجل مخزون غير مكتمل.');
  for (const entry of row.history) if (!entry || typeof entry.id !== 'string' || !entry.id || typeof entry.at !== 'string' || !Number.isFinite(Date.parse(entry.at)) || !['count', 'purchase', 'edit'].includes(entry.kind) || typeof entry.unit !== 'string' || typeof entry.note !== 'string' || [entry.before, entry.after].some(n => n !== null && (typeof n !== 'number' || !Number.isFinite(n) || n < 0)) || entry.delta !== null && (typeof entry.delta !== 'number' || !Number.isFinite(entry.delta))) throw new Error('سجل جرد غير صحيح.');
}
export function inventoryFlags(item: InventoryItem, today: string) {
  const days = item.expiresOn ? Math.round((Date.parse(item.expiresOn + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86400000) : null;
  const out = item.quantity === 0 || item.state === 'out';
  return { out, low: !out && (item.state === 'low' || item.quantity !== null && item.lowThreshold !== null && item.quantity <= item.lowThreshold), expired: !out && days !== null && days < 0, expiring: !out && days !== null && days >= 0 && days <= 7, useFirst: !out && item.useFirst, days };
}
export const inventoryIdentity = (item: Pick<InventoryDraft, 'name' | 'location' | 'expiresOn'>) => [normalizeFoodText(item.name), normalizeFoodText(item.location), item.expiresOn ?? ''].join('|');
``````

---

## File: `src/features/home/inventory/inventoryPresentation.ts`

```ts
import { normalizeFoodText } from '../recipes/recipeModel';
import { inventoryFlags, type InventoryItem } from './inventoryModel';

export type InventorySearchMode = 'all' | 'name' | 'location' | 'category';
export type InventorySort = 'attention' | 'name' | 'expiry' | 'recent' | 'quantity' | 'location';
export type InventorySortDirection = 'asc' | 'desc';

export function matchesInventorySearch(item: InventoryItem, query: string, mode: InventorySearchMode) {
  const term = normalizeFoodText(query.trim());
  const text = mode === 'all' ? [item.name, item.location, item.category, item.notes].join(' ') : item[mode];
  return !term || normalizeFoodText(text).includes(term);
}

export function inventoryNeedsAttention(flags: ReturnType<typeof inventoryFlags>) {
  return flags.useFirst || flags.expired || flags.expiring || flags.low || flags.out;
}

export function formatInventoryQuantity(item: InventoryItem) {
  if (item.quantity !== null) return `${item.approximate ? '≈ ' : ''}${item.quantity} ${item.unit}`.trim();
  return { low: 'قليل', available: 'موجود', out: 'نفد', unknown: 'غير معروف' }[item.state];
}

export function sortInventory(items: InventoryItem[], sort: InventorySort, today: string, direction: InventorySortDirection = 'asc') {
  const rank = (item: InventoryItem) => {
    const f = inventoryFlags(item, today);
    return f.expired ? 0 : f.expiring ? 1 : f.useFirst ? 2 : f.out ? 3 : f.low ? 4 : 5;
  };
  return [...items].sort((a, b) => {
    const name = a.name.localeCompare(b.name, 'ar');
    const sign = direction === 'asc' ? 1 : -1;
    if (sort === 'name') return sign * name;
    if (sort === 'location') return sign * (a.location.localeCompare(b.location, 'ar') || name);
    if (sort === 'quantity') {
      if (a.quantity === null || b.quantity === null) return a.quantity === b.quantity ? name : a.quantity === null ? 1 : -1;
      return sign * (a.quantity - b.quantity || name);
    }
    if (sort === 'recent') return sign * (b.updatedAt.localeCompare(a.updatedAt) || name);
    if (sort === 'expiry' && (!a.expiresOn || !b.expiresOn)) return a.expiresOn === b.expiresOn ? name : !a.expiresOn ? 1 : -1;
    const expiry = (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999');
    return sign * ((sort === 'attention' ? rank(a) - rank(b) : 0) || expiry || name);
  });
}
``````

---

## File: `src/features/home/inventory/inventoryImport.ts`

```ts
import { emptyInventory, cleanInventory, numericInput, type InventoryDraft } from './inventoryModel';
import { normalizeFoodText } from '../recipes/recipeModel';
// Same column order is used by paste, CSV and XLSX previews. No data is written here.
export const INVENTORY_COLUMNS = ['الصنف', 'الكمية', 'الوحدة', 'المكان', 'التصنيف', 'الصلاحية', 'ملاحظات'];
export function inventoryDraftsToCells(drafts: InventoryDraft[], location = 'غير محدد') {
  return drafts.map(item => [item.name, item.quantity === null ? item.state === 'low' ? 'قليل' : item.state === 'available' ? 'موجود' : '' : String(item.quantity), item.unit, item.location === 'غير محدد' ? location : item.location, item.category, item.expiresOn ?? '', item.notes]);
}
export function parseDelimited(text: string): string[][] {
  const delimiter = text.includes('\t') ? '\t' : ',';
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const input = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  for (let i = 0; i < input.length; i++) { const char = input[i]; if (char === '"') { if (quoted && input[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; } else if (!quoted && (char === delimiter || char === '\n')) { row.push(cell); cell = ''; if (char === '\n') { rows.push(row); row = []; } } else cell += char; }
  if (quoted) throw new Error('علامات التنصيص غير مكتملة في الملف.');
  row.push(cell); rows.push(row);
  return rows.filter(cells => cells.some(value => value.trim()));
}
export function inventoryRows(rows: unknown[][]): InventoryDraft[] {
  if (!rows.length) throw new Error('لا توجد صفوف للمعاينة.');
  const source = rows.map(row => row.map(cell => cell instanceof Date ? cell.toISOString().slice(0, 10) : cell === null || cell === undefined ? '' : String(cell).trim())).filter(row => row.some(cell => cell.trim()));
  if (!source.length) throw new Error('الجدول فارغ.');
  const aliases = [['الصنف','اسم الصنف','الاسم','name','item'],['الكمية','quantity'],['الوحدة','unit'],['المكان','مكان التخزين','location'],['التصنيف','category'],['الصلاحية','تاريخ الصلاحية','expiry'],['ملاحظات','الملاحظات','notes']];
  const header = source[0].map(normalizeFoodText);
  const columns = aliases.map(names => header.findIndex(cell => names.map(normalizeFoodText).includes(cell)));
  const hasHeader = columns[0] >= 0;
  const data = hasHeader ? source.slice(1).map(cells => columns.map(index => index < 0 ? '' : cells[index] ?? '')) : source;
  if (!data.length || data.length > 500) throw new Error('الدفعة يجب أن تحتوي من صف واحد إلى ٥٠٠ صف.');
  return data.map((cells, i) => {
    try {
      const [name = '', rawQuantity = '', rawUnit = '', location = '', category = '', expiresOn = '', notes = ''] = cells;
      let quantityText = rawQuantity, unit = rawUnit;
      const combined = rawQuantity.match(/^([0-9٠-٩۰-۹]+(?:[.٫,][0-9٠-٩۰-۹]+)?|نصف|ربع)\s+(.+)$/);
      if (combined && !unit) { quantityText = combined[1] === 'نصف' ? '0.5' : combined[1] === 'ربع' ? '0.25' : combined[1]; unit = combined[2]; }
      const unknown = !quantityText || ['غير محدد', 'غير معروف', 'موجود', 'قليل', 'خلص'].includes(quantityText);
      const quantity = unknown ? quantityText === 'خلص' ? 0 : null : numericInput(quantityText);
      return cleanInventory({ ...emptyInventory(), name, quantity, unit, location, category, expiresOn: expiresOn || null, notes, useFirst: /أولوية استخدام|استخدم أول|قرب يبوظ/.test(notes), state: quantityText === 'قليل' ? 'low' : quantity === 0 ? 'out' : unknown ? quantityText === 'موجود' ? 'available' : 'unknown' : 'available' });
    } catch (reason) { throw new Error(`الصف ${i + 1}: ${reason instanceof Error ? reason.message : 'راجع البيانات'}`); }
  });
}
``````

---

## File: `src/features/home/inventory/inventoryRepository.ts`

```ts
import { db, type RoutineDatabase } from '../../../db/database';
import { CURRENT_WORKSPACE, workspaceGuard } from '../../../db/workspaceScope';
import { entityKey, SYNC_ENTITIES, syncFingerprint } from '../../../db/syncEntities';
import { cleanInventory, type InventoryItem, type InventoryDraft, type InventoryMode } from './inventoryModel';
const ownerId = () => CURRENT_WORKSPACE === 'guest' ? null : CURRENT_WORKSPACE.slice(5);
function guard(database: RoutineDatabase) { if (database === db && CURRENT_WORKSPACE !== 'guest') workspaceGuard.assertAccount(CURRENT_WORKSPACE.slice(5)); }
async function queue(database: RoutineDatabase, row: InventoryItem, owner: string | null, action: 'upsert' | 'delete') {
  if (!owner) return;
  const payload = SYNC_ENTITIES.find(entity => entity.cloud === 'inventory_items')!.toCloud(owner, row as unknown as Record<string, unknown>);
  const key = entityKey('inventory_items', row.id);
  if (!await database.syncBaselines.get(key)) await database.syncBaselines.put({ key, table: 'inventory_items', entityId: row.id, localKey: row.id, revision: 0, deleted: false, fingerprint: syncFingerprint(payload) });
  await database.pendingSync.where('[userId+table+entityId]').equals([owner, 'inventory_items', row.id]).delete();
  await database.pendingSync.add({ table: 'inventory_items', entityId: row.id, userId: owner, action, data: action === 'upsert' ? payload : null, timestamp: new Date().toISOString(), retryCount: 0, status: 'pending' });
}
export interface InventoryChange { draft: InventoryDraft; original?: InventoryItem; mode: InventoryMode }
export async function saveInventoryBatch(changes: InventoryChange[], database = db, owner = ownerId()) {
  if (!changes.length || changes.length > 500) throw new Error('أضف من صنف واحد إلى ٥٠٠ صنف في الدفعة.');
  const ids = changes.flatMap(change => change.original ? [change.original.id] : []);
  if (new Set(ids).size !== ids.length) throw new Error('نفس الصنف مكرر في المعاينة؛ راجع الصفوف قبل الحفظ.');
  const cleaned = changes.map(change => ({ ...change, draft: cleanInventory(change.draft) }));
  const result: InventoryItem[] = [];
  await database.transaction('rw', [database.inventoryItems, database.pendingSync, database.syncBaselines], async () => {
    guard(database);
    for (const { draft, original, mode } of cleaned) {
      if (original && syncFingerprint(await database.inventoryItems.get(original.id)) !== syncFingerprint(original)) throw new Error(`تغير الصنف «${original.name}» أثناء المراجعة. افتح أحدث نسخة قبل الحفظ.`);
      if (mode === 'purchase' && (draft.quantity === null || draft.quantity <= 0 || original && (original.quantity === null || original.unit !== draft.unit))) throw new Error('لإضافة مشتريات، يلزم مقدار موجب ووحدة مطابقة وكمية سابقة معروفة. استخدم الجرد لتحديد الموجود إذا كانت الكمية مجهولة.');
      if (mode === 'purchase' && original && (original.location !== draft.location || original.expiresOn !== draft.expiresOn)) throw new Error('أضف سجلًا مستقلًا للمشتريات ذات المكان أو الصلاحية المختلفة حتى لا تندمج دفعات مختلفة.');
      const now = new Date().toISOString();
      const quantity = mode === 'purchase' && original ? Number((original.quantity! + draft.quantity!).toFixed(6)) : draft.quantity;
      if (quantity !== null && quantity > 100000000) throw new Error('الكمية النهائية أكبر من الحد المسموح.');
      const delta = original?.quantity !== null && original?.quantity !== undefined && quantity !== null && original.unit === draft.unit ? Number((quantity - original.quantity).toFixed(6)) : null;
      const row: InventoryItem = { ...draft, quantity, state: quantity === 0 ? 'out' : quantity !== null && draft.state !== 'low' ? 'available' : draft.state, id: original?.id ?? crypto.randomUUID(), createdAt: original?.createdAt ?? now, updatedAt: now, lastCountedAt: mode === 'count' ? now : original?.lastCountedAt ?? null, history: [...(original?.history ?? []), { id: crypto.randomUUID(), at: now, kind: mode, before: original?.quantity ?? null, after: quantity, unit: draft.unit, delta, note: draft.notes }] };
      await database.inventoryItems.put(row); await queue(database, row, owner, 'upsert'); result.push(row);
    }
  });
  return result;
}
export async function deleteInventory(original: InventoryItem, database = db, owner = ownerId()) {
  await database.transaction('rw', [database.inventoryItems, database.pendingSync, database.syncBaselines], async () => { guard(database); if (syncFingerprint(await database.inventoryItems.get(original.id)) !== syncFingerprint(original)) throw new Error('تغير الصنف. افتح أحدث نسخة قبل الحذف.'); await queue(database, original, owner, 'delete'); await database.inventoryItems.delete(original.id); });
}
``````

---

## File: `src/features/home/shopping/ShoppingView.tsx`

```tsx
import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import {
  ShoppingCart,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  Copy,
  Check,
  PackagePlus,
  PackageCheck,
  Sparkles,
  Archive,
  Search,
  SplitSquareVertical,
} from 'lucide-react';
import { db } from '../../../db/database';
import { getLocalDateString } from '../../../utils/dateUtils';
import { isShoppingTask } from '../homeTasks';
import { numericInput, type InventoryItem } from '../inventory/inventoryModel';
import {
  SHOPPING_CATEGORIES,
  SHOPPING_STORE_CONTEXTS,
  canReceiveShoppingItem,
  deriveShoppingState,
  emptyShoppingDraft,
  formatShoppingQuantityBadge,
  normalizeShoppingKey,
  parseShoppingTitle,
  type ShoppingPriority,
  type ShoppingStoreContext,
  type ShoppingItem,
} from './shoppingModel';
import {
  addShortagesFromInventoryToShopping,
  clearCompletedShoppingItems,
  deleteShoppingItem,
  migrateLegacyShoppingTasks,
  saveShoppingItem,
  toggleShoppingItemBought,
} from './shoppingRepository';
import { ShoppingReceiveModal } from './ShoppingReceiveModal';

type ShoppingTabFilter = 'needed' | 'pending_stock' | 'stocked' | 'all';

export const ShoppingView: React.FC = () => {
  const [titleInput, setTitleInput] = useState('');
  const [qtyNumberInput, setQtyNumberInput] = useState('');
  const [unitInput, setUnitInput] = useState('');
  const [qtyTextInput, setQtyTextInput] = useState('');
  const [storeContextInput, setStoreContextInput] = useState<ShoppingStoreContext>('supermarket');
  const [categoryInput, setCategoryInput] = useState('general');
  const [priorityInput, setPriorityInput] = useState<ShoppingPriority>('medium');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ShoppingTabFilter>('needed');
  const [storeFilter, setStoreFilter] = useState<ShoppingStoreContext | 'all'>('all');
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [receivingItem, setReceivingItem] = useState<ShoppingItem | null>(null);
  const [partialEditId, setPartialEditId] = useState<string | null>(null);
  const [partialValue, setPartialValue] = useState('');

  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [legacyCount, setLegacyCount] = useState(0);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [shoppingRows, inventoryRows, homeTasks] = await Promise.all([
        db.shoppingItems.toArray(),
        db.inventoryItems.toArray(),
        db.tasks.where('spaceId').equals('home').toArray(),
      ]);
      const legacyTasks = homeTasks.filter(task => isShoppingTask(task));
      return {
        shoppingItems: shoppingRows
          .filter(item => !item.archivedAt)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        inventoryItems: inventoryRows,
        legacyCount: legacyTasks.length,
      };
    }).subscribe({
      next: res => {
        setShoppingItems(res.shoppingItems);
        setInventoryItems(res.inventoryItems);
        setLegacyCount(res.legacyCount);
      },
    });
    return () => sub.unsubscribe();
  }, []);

  const counts = useMemo(() => {
    let needed = 0;
    let pendingStock = 0;
    let stocked = 0;
    for (const item of shoppingItems) {
      const state = deriveShoppingState(item);
      if (state === 'needed' || state === 'partially_bought') needed++;
      if (canReceiveShoppingItem(item)) pendingStock++;
      if (state === 'stocked') stocked++;
    }
    return { needed, pendingStock, stocked, all: shoppingItems.length };
  }, [shoppingItems]);

  const filteredItems = useMemo(() => {
    const q = normalizeShoppingKey(searchQuery);
    return shoppingItems.filter(item => {
      if (storeFilter !== 'all' && item.storeContext !== storeFilter) return false;
      if (q && !normalizeShoppingKey(`${item.title} ${item.notes} ${item.quantityText}`).includes(q)) {
        return false;
      }
      const state = deriveShoppingState(item);
      if (activeTab === 'needed') {
        return state === 'needed' || state === 'partially_bought';
      }
      if (activeTab === 'pending_stock') {
        return canReceiveShoppingItem(item);
      }
      if (activeTab === 'stocked') {
        return state === 'stocked';
      }
      return true;
    });
  }, [shoppingItems, storeFilter, searchQuery, activeTab]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(current => (current === msg ? null : current)), 3500);
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim()) return;
    try {
      const parsed = parseShoppingTitle(titleInput, qtyTextInput);
      const parsedNumeric = numericInput(qtyNumberInput);
      await saveShoppingItem({
        ...emptyShoppingDraft(),
        title: parsed.title,
        category: categoryInput,
        storeContext: storeContextInput,
        quantityNeeded: parsedNumeric,
        unit: unitInput.trim(),
        quantityText: parsed.quantityText,
        priority: priorityInput,
        sourceType: 'manual',
      });
      setTitleInput('');
      setQtyNumberInput('');
      setUnitInput('');
      setQtyTextInput('');
      showNotice(`أُضيف «${parsed.title}» إلى قائمة المشتريات`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'تعذر إضافة الصنف');
    }
  };

  const handleImportShortages = async () => {
    const today = getLocalDateString();
    const res = await addShortagesFromInventoryToShopping(inventoryItems, today);
    if (res.added > 0) {
      showNotice(`تم استيراد ${res.added} صنف ناقص من الخزين إلى قائمة المشتريات`);
    } else if (res.skipped > 0) {
      showNotice('جميع نواقص الخزين موجودة بالفعل في قائمة المشتريات النشطة');
    } else {
      showNotice('لا توجد نواقص مسجلة حالياً في الخزين');
    }
  };

  const handleMigrateLegacy = async () => {
    const res = await migrateLegacyShoppingTasks();
    if (res.migrated > 0) {
      showNotice(`تم ترحيل ${res.migrated} صنف من المشتريات القديمة بنجاح`);
    }
  };

  const handleCopyList = () => {
    const neededItems = shoppingItems.filter(item => {
      const state = deriveShoppingState(item);
      return state === 'needed' || state === 'partially_bought';
    });
    if (!neededItems.length) {
      showNotice('لا توجد أصناف مطلوبة لنسخها حالياً');
      return;
    }
    const lines = neededItems.map(item => {
      const badge = formatShoppingQuantityBadge(item);
      const store = SHOPPING_STORE_CONTEXTS.find(s => s.id === item.storeContext)?.label;
      return `• ${item.title}${badge ? ` (${badge})` : ''}${store && item.storeContext !== 'any' ? ` - ${store}` : ''}`;
    });
    const text = `🛒 قائمة مشتريات البيت:\n${lines.join('\n')}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleSavePartial = async (item: ShoppingItem) => {
    try {
      const num = numericInput(partialValue);
      await toggleShoppingItemBought(item.id, { quantityPurchased: num });
      setPartialEditId(null);
      setPartialValue('');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'كمية غير صالحة');
    }
  };

  return (
    <div className="space-y-6 pb-10" dir="rtl">
      {/* Header & Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
            <ShoppingCart size={24} />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
              قائمة المشتريات وإدخال المخزون
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              سجّل النواقص والمشتريات، واعتمد إدخالها الفعلي للخزين بالكمية والصلاحية
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleImportShortages}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <PackagePlus size={15} />
            <span>استيراد نواقص الخزين</span>
          </button>

          <button
            type="button"
            onClick={handleCopyList}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
            <span>{copied ? 'تم النسخ!' : 'نسخ القائمة'}</span>
          </button>

          {(counts.pendingStock > 0 || counts.stocked > 0) && (
            <button
              type="button"
              onClick={async () => {
                const count = await clearCompletedShoppingItems();
                if (count > 0) showNotice(`تمت أرشفة ${count} صنف مكتمل`);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400"
            >
              <Archive size={14} />
              <span>أرشفة المكتمل</span>
            </button>
          )}
        </div>
      </div>

      {/* Legacy Shopping Tasks Migration Banner */}
      {legacyCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2 font-medium">
            <Sparkles size={16} className="text-amber-600 dark:text-amber-400" />
            <span>
              يوجد {legacyCount} عنصر مشتريات قديم محفوظ كمهمة منزلية (`🛒`). يمكنك ترحيله الآن إلى نظام المشتريات المستقل دون فقدان أي بيانات.
            </span>
          </div>
          <button
            type="button"
            onClick={handleMigrateLegacy}
            className="rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
          >
            ترحيل المشتريات القديمة ({legacyCount})
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Quick Add Form */}
      <form
        onSubmit={handleQuickAdd}
        className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
              اسم الصنف *
            </label>
            <input
              type="text"
              value={titleInput}
              onChange={e => setTitleInput(e.target.value)}
              placeholder="مثال: لبن كامل الدسم، طماطم، مسحوق غسيل..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2 md:col-span-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                الكمية (رقم)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={qtyNumberInput}
                onChange={e => setQtyNumberInput(e.target.value)}
                placeholder="مثال: 2"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                الوحدة
              </label>
              <input
                type="text"
                value={unitInput}
                onChange={e => setUnitInput(e.target.value)}
                placeholder="كجم / لتر / علبة"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
              أو وصف كمية حر (اختياري)
            </label>
            <input
              type="text"
              value={qtyTextInput}
              onChange={e => setQtyTextInput(e.target.value)}
              placeholder="مثال: حزمة كبيرة / عبوة عرض"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-amber-700"
            >
              <Plus size={17} />
              <span>إضافة</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-500">جهة الشراء:</span>
            <select
              value={storeContextInput}
              onChange={e => setStoreContextInput(e.target.value as ShoppingStoreContext)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {SHOPPING_STORE_CONTEXTS.map(ctx => (
                <option key={ctx.id} value={ctx.id}>
                  {ctx.icon} {ctx.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-500">التصنيف:</span>
            <select
              value={categoryInput}
              onChange={e => setCategoryInput(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {SHOPPING_CATEGORIES.map(cat => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-500">الأولوية:</span>
            <select
              value={priorityInput}
              onChange={e => setPriorityInput(e.target.value as ShoppingPriority)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="high">عالية (ضروري)</option>
              <option value="medium">متوسطة</option>
              <option value="low">منخفضة</option>
            </select>
          </div>
        </div>
      </form>

      {/* Filters & Status Tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/70">
            {[
              { id: 'needed' as const, label: 'المطلوب شراؤه', count: counts.needed },
              {
                id: 'pending_stock' as const,
                label: 'تم شراؤه • بانتظار الإدخال للمخزون',
                count: counts.pendingStock,
              },
              { id: 'stocked' as const, label: 'تم إدخاله للمخزون', count: counts.stocked },
              { id: 'all' as const, label: 'الكل', count: counts.all },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[11px] dark:bg-slate-700">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px]">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="بحث في المشتريات..."
              className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-8 pl-3 text-xs text-slate-800 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Store Context Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStoreFilter('all')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              storeFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            كل الجهات
          </button>
          {SHOPPING_STORE_CONTEXTS.map(ctx => (
            <button
              key={ctx.id}
              type="button"
              onClick={() => setStoreFilter(ctx.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                storeFilter === ctx.id
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {ctx.icon} {ctx.label}
            </button>
          ))}
        </div>
      </div>

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
          <ShoppingCart size={32} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            لا توجد أصناف في هذا العرض حالياً
          </p>
          <p className="mt-1 text-xs text-slate-400">
            أضف صنفاً جديداً بالأعلى أو استورد النواقص مباشرة من الخزين
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map(item => {
            const state = deriveShoppingState(item);
            const qtyBadge = formatShoppingQuantityBadge(item);
            const storeInfo = SHOPPING_STORE_CONTEXTS.find(s => s.id === item.storeContext);
            const canReceive = canReceiveShoppingItem(item);

            return (
              <div
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                  state === 'stocked'
                    ? 'border-emerald-200/70 bg-emerald-50/30 dark:border-emerald-900/40 dark:bg-emerald-950/15'
                    : item.isBought
                      ? 'border-amber-200/80 bg-amber-50/30 dark:border-amber-900/40 dark:bg-amber-950/15'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleShoppingItemBought(item.id)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                    title={item.isBought ? 'إلغاء علامة الشراء' : 'تحديد كمشتراة'}
                  >
                    {item.isBought || state === 'stocked' ? (
                      <CheckCircle2 size={21} className="text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle size={21} />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-bold ${
                          state === 'stocked'
                            ? 'text-slate-500 line-through dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.title}
                      </span>

                      {qtyBadge && (
                        <span className="rounded-lg bg-amber-100/80 px-2 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                          {qtyBadge}
                        </span>
                      )}

                      {storeInfo && item.storeContext !== 'any' && (
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {storeInfo.icon} {storeInfo.label}
                        </span>
                      )}

                      {item.sourceType === 'inventory_low' && (
                        <span className="rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                          نقص خزين
                        </span>
                      )}

                      {item.sourceType === 'recipe' && (
                        <span className="rounded-lg bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
                          مكون وصفة
                        </span>
                      )}

                      {state === 'partially_bought' && (
                        <span className="rounded-lg bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                          شراء جزئي
                        </span>
                      )}

                      {state === 'stocked' && (
                        <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          تم الإدخال للخزين ({item.quantityStocked} {item.unit})
                        </span>
                      )}
                    </div>

                    {item.notes && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.notes}</p>
                    )}

                    {/* Partial purchase inline editor */}
                    {partialEditId === item.id && (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={partialValue}
                          onChange={e => setPartialValue(e.target.value)}
                          placeholder={`الكمية التي اشتريتها من ${item.quantityNeeded ?? ''}`}
                          className="w-40 rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => handleSavePartial(item)}
                          className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-sky-700"
                        >
                          حفظ
                        </button>
                        <button
                          type="button"
                          onClick={() => setPartialEditId(null)}
                          className="text-xs text-slate-400 hover:text-slate-600"
                        >
                          إلغاء
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {item.quantityNeeded !== null &&
                    item.quantityNeeded > 1 &&
                    state !== 'stocked' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPartialEditId(partialEditId === item.id ? null : item.id);
                          setPartialValue(
                            item.quantityPurchased !== null ? String(item.quantityPurchased) : ''
                          );
                        }}
                        className="flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        title="تسجيل شراء جزئي"
                      >
                        <SplitSquareVertical size={13} />
                        <span>شراء جزئي</span>
                      </button>
                    )}

                  {canReceive && (
                    <button
                      type="button"
                      onClick={() => setReceivingItem(item)}
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                    >
                      <PackageCheck size={14} />
                      <span>أضف للمخزون 📦</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => deleteShoppingItem(item)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    title="حذف الصنف"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {receivingItem && (
        <ShoppingReceiveModal
          item={receivingItem}
          inventoryItems={inventoryItems}
          onClose={() => setReceivingItem(null)}
          onSuccess={msg => showNotice(msg)}
        />
      )}
    </div>
  );
};
``````

---

## File: `src/features/home/shopping/ShoppingReceiveModal.tsx`

```tsx
import React, { useMemo, useState } from 'react';
import { PackageCheck, X, AlertCircle, Layers } from 'lucide-react';
import {
  INVENTORY_LOCATIONS,
  numericInput,
  type InventoryItem,
} from '../inventory/inventoryModel';
import {
  normalizeShoppingKey,
  pendingStockQuantity,
  type ShoppingItem,
} from './shoppingModel';
import { receiveShoppingToInventory } from './shoppingRepository';

interface ShoppingReceiveModalProps {
  item: ShoppingItem;
  inventoryItems: InventoryItem[];
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

const makeOperationId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `op_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export const ShoppingReceiveModal: React.FC<ShoppingReceiveModalProps> = ({
  item,
  inventoryItems,
  onClose,
  onSuccess,
}) => {
  const linkedBatch = useMemo(() => {
    if (item.sourceInventoryItemId) {
      const byId = inventoryItems.find(inv => inv.id === item.sourceInventoryItemId);
      if (byId) return byId;
    }
    const key = normalizeShoppingKey(item.title);
    return inventoryItems.find(inv => normalizeShoppingKey(inv.name) === key) ?? null;
  }, [item, inventoryItems]);

  const defaultQty = useMemo(() => {
    const pending = pendingStockQuantity(item);
    if (pending !== null && pending > 0) return String(pending);
    return '1';
  }, [item]);

  const [operationId] = useState(makeOperationId);
  const [quantityInput, setQuantityInput] = useState(defaultQty);
  const [unit, setUnit] = useState(item.unit || linkedBatch?.unit || 'قطعة');
  const [location, setLocation] = useState(linkedBatch?.location || 'التموين');
  const [expiresOn, setExpiresOn] = useState(linkedBatch?.expiresOn || '');
  const [createNewBatch, setCreateNewBatch] = useState(
    !linkedBatch || linkedBatch.quantity === null
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const batchWillSplitAutomatically = useMemo(() => {
    if (!linkedBatch || createNewBatch) return false;
    const normExp = expiresOn.trim() || null;
    return (
      linkedBatch.location.trim() !== location.trim() ||
      (linkedBatch.expiresOn ?? null) !== normExp
    );
  }, [linkedBatch, createNewBatch, location, expiresOn]);

  const batchHasUnknownBaseline = Boolean(linkedBatch && linkedBatch.quantity === null);
  const batchHasUnitMismatch = Boolean(
    linkedBatch &&
      linkedBatch.unit.trim() &&
      unit.trim() &&
      normalizeShoppingKey(linkedBatch.unit) !== normalizeShoppingKey(unit)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const parsedQty = numericInput(quantityInput);
      if (parsedQty === null || parsedQty <= 0) {
        setError('أدخل كمية رقمية موجبة لإدخالها للمخزون.');
        return;
      }
      if (!unit.trim()) {
        setError('حدد وحدة الكمية (مثل: كجم، لتر، عبوة، قطعة).');
        return;
      }
      setSubmitting(true);
      const result = await receiveShoppingToInventory({
        shoppingItemId: item.id,
        operationId,
        quantityAdded: parsedQty,
        unit: unit.trim(),
        location: location.trim() || 'غير محدد',
        expiresOn: expiresOn.trim() || null,
        targetInventoryItemId: linkedBatch?.id ?? null,
        createNewBatch:
          createNewBatch || batchHasUnknownBaseline || batchHasUnitMismatch,
        note: note.trim() || undefined,
      });
      onSuccess?.(
        `تم إدخال ${result.receipt.quantityAdded} ${result.receipt.unit} من «${item.title}» إلى ${result.inventoryItem.location}`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إدخال الصنف للمخزون');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      dir="rtl"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <PackageCheck size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                إدخال للمخزون: {item.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                مراجعة الكمية الفعلية ومكان التخزين وتاريخ الصلاحية قبل تحديث الخزين
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {linkedBatch ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200">
                <span>دفعة موجودة في الخزين: {linkedBatch.name}</span>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] dark:bg-slate-700">
                  {linkedBatch.location}
                </span>
              </div>
              <p className="mt-1 text-slate-500 dark:text-slate-400">
                الرصيد الحالي:{' '}
                {linkedBatch.quantity === null
                  ? 'غير محدد (سيتم إنشاء دفعة جديدة بأرقام مؤكدة)'
                  : `${linkedBatch.quantity} ${linkedBatch.unit}`}
                {linkedBatch.expiresOn ? ` • صلاحية: ${linkedBatch.expiresOn}` : ''}
              </p>
              {batchWillSplitAutomatically && (
                <p className="mt-1.5 flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                  <Layers size={13} />
                  نظراً لاختلاف المكان أو تاريخ الصلاحية، سيتم إنشاء دفعة مستقلة تلقائياً.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
              سيتم إنشاء دفعة جديدة لهذا الصنف في الخزين وتسجيل إيصال استلام (`StockReceipt`).
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                الكمية المشتراة للمخزون *
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={quantityInput}
                onChange={e => setQuantityInput(e.target.value)}
                placeholder="مثال: 2"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                الوحدة *
              </label>
              <input
                type="text"
                value={unit}
                onChange={e => setUnit(e.target.value)}
                placeholder="كجم / لتر / علبة / كيس"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                مكان التخزين
              </label>
              <select
                value={location}
                onChange={e => setLocation(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {INVENTORY_LOCATIONS.map(loc => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                تاريخ الصلاحية (اختياري)
              </label>
              <input
                type="date"
                value={expiresOn}
                onChange={e => setExpiresOn(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {linkedBatch && !batchHasUnknownBaseline && !batchHasUnitMismatch && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={createNewBatch}
                onChange={e => setCreateNewBatch(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>إنشاء دفعة منفصلة في الخزين بدلاً من الإضافة للدفعة الحالية</span>
            </label>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              ملاحظة الجرد (اختياري)
            </label>
            <input
              type="text"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="مثال: عبوة عرض العيلة"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              <PackageCheck size={15} />
              <span>{submitting ? 'جارٍ الإدخال...' : 'تأكيد الإدخال للمخزون'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
``````

---

## File: `src/features/home/shopping/shoppingModel.ts`

```ts
export const SHOPPING_STORE_CONTEXTS = [
  { id: 'any', label: 'أي مكان', icon: '🛒' },
  { id: 'supermarket', label: 'سوبرماركت', icon: '🏪' },
  { id: 'greengrocer', label: 'خضار وفاكهة', icon: '🥬' },
  { id: 'pharmacy', label: 'صيدلية', icon: '💊' },
  { id: 'family_visit', label: 'مشوار العيلة', icon: '🏠' },
] as const;

export type ShoppingStoreContext = (typeof SHOPPING_STORE_CONTEXTS)[number]['id'];

export const SHOPPING_CATEGORIES = [
  { id: 'general', label: 'عام' },
  { id: 'dairy', label: 'ألبان وجبن' },
  { id: 'produce', label: 'خضار وفاكهة' },
  { id: 'pantry', label: 'خزين وبقوليات' },
  { id: 'meat', label: 'لحوم ودواجن' },
  { id: 'bakery', label: 'مخبوزات' },
  { id: 'cleaning', label: 'منظفات وأدوات منزلية' },
  { id: 'pharmacy', label: 'صيدلية وعناية' },
] as const;

export type ShoppingCategoryId = (typeof SHOPPING_CATEGORIES)[number]['id'] | string;

export type ShoppingSourceType = 'manual' | 'inventory_low' | 'recipe' | 'legacy_task';

export type ShoppingPriority = 'high' | 'medium' | 'low';

export type ShoppingDerivedState =
  | 'needed'
  | 'partially_bought'
  | 'bought_pending_stock'
  | 'stocked';

export interface ShoppingItem {
  id: string;
  title: string;
  category: string;
  storeContext: ShoppingStoreContext;
  quantityNeeded: number | null;
  unit: string;
  quantityText: string;
  quantityPurchased: number | null;
  quantityStocked: number;
  isBought: boolean;
  boughtAt: string | null;
  priority: ShoppingPriority;
  sourceType: ShoppingSourceType;
  sourceInventoryItemId: string | null;
  legacyTaskId: string | null;
  notes: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ShoppingDraft = Omit<
  ShoppingItem,
  'id' | 'quantityStocked' | 'boughtAt' | 'archivedAt' | 'createdAt' | 'updatedAt'
>;

export interface StockReceipt {
  id: string;
  operationId: string;
  shoppingItemId: string;
  inventoryItemId: string;
  quantityAdded: number;
  unit: string;
  location: string;
  expiresOn: string | null;
  createdAt: string;
}

const STORE_CONTEXT_SET = new Set<string>(SHOPPING_STORE_CONTEXTS.map(item => item.id));
const PRIORITY_SET = new Set<string>(['high', 'medium', 'low']);
const SOURCE_TYPE_SET = new Set<string>(['manual', 'inventory_low', 'recipe', 'legacy_task']);

export function emptyShoppingDraft(): ShoppingDraft {
  return {
    title: '',
    category: 'general',
    storeContext: 'any',
    quantityNeeded: null,
    unit: '',
    quantityText: '',
    quantityPurchased: null,
    isBought: false,
    priority: 'medium',
    sourceType: 'manual',
    sourceInventoryItemId: null,
    legacyTaskId: null,
    notes: '',
  };
}

export function normalizeShoppingKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ar');
}

/**
 * Extracts title and free-text quantity from legacy `🛒 لبن (2 لتر)` or quick-add strings
 * without inventing numeric values when the user wrote free text.
 */
export function parseShoppingTitle(rawTitle: string, rawQuantityText = ''): { title: string; quantityText: string } {
  const stripped = rawTitle.replace(/^🛒\s*/, '').trim();
  const explicitQty = rawQuantityText.trim();
  const match = stripped.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (match && match[1].trim()) {
    return {
      title: match[1].trim(),
      quantityText: explicitQty || match[2].trim(),
    };
  }
  return {
    title: stripped,
    quantityText: explicitQty,
  };
}

const cleanText = (value: unknown, max: number): string => {
  if (typeof value !== 'string') throw new Error('حقل نصي غير صالح في المشتريات');
  const trimmed = value.trim();
  if (trimmed.length > max) throw new Error('النص أطول من الحد المسموح');
  return trimmed;
};

const cleanNullablePositive = (value: unknown, label: string): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 100_000_000) {
    throw new Error(`${label} يجب أن تكون رقماً أكبر من صفر أو تُترك فارغة`);
  }
  return Math.round(num * 1000) / 1000;
};

const cleanNullableNonNegative = (value: unknown, label: string): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 100_000_000) {
    throw new Error(`${label} يجب أن تكون صفراً أو رقماً موجباً`);
  }
  return Math.round(num * 1000) / 1000;
};

export function cleanShoppingDraft(draft: ShoppingDraft): ShoppingDraft {
  const title = cleanText(draft.title, 160);
  if (!title) throw new Error('اسم الصنف مطلوب في قائمة المشتريات');
  const category = cleanText(draft.category || 'general', 120) || 'general';
  if (!STORE_CONTEXT_SET.has(draft.storeContext)) {
    throw new Error('جهة الشراء غير صالحة');
  }
  if (!PRIORITY_SET.has(draft.priority)) {
    throw new Error('أولوية الشراء غير صالحة');
  }
  if (!SOURCE_TYPE_SET.has(draft.sourceType)) {
    throw new Error('مصدر صنف المشتريات غير صالح');
  }
  const quantityNeeded = cleanNullablePositive(draft.quantityNeeded, 'الكمية المطلوبة');
  const quantityPurchased = cleanNullableNonNegative(draft.quantityPurchased, 'الكمية المشتراة');
  const unit = cleanText(draft.unit ?? '', 120);
  const quantityText = cleanText(draft.quantityText ?? '', 160);
  const notes = cleanText(draft.notes ?? '', 2000);
  const sourceInventoryItemId = draft.sourceInventoryItemId
    ? cleanText(draft.sourceInventoryItemId, 512)
    : null;
  const legacyTaskId = draft.legacyTaskId
    ? cleanText(draft.legacyTaskId, 512)
    : null;

  return {
    title,
    category,
    storeContext: draft.storeContext,
    quantityNeeded,
    unit,
    quantityText,
    quantityPurchased,
    isBought: Boolean(draft.isBought),
    priority: draft.priority,
    sourceType: draft.sourceType,
    sourceInventoryItemId: sourceInventoryItemId || null,
    legacyTaskId: legacyTaskId || null,
    notes,
  };
}

export function remainingShoppingQuantity(item: ShoppingItem): number | null {
  if (item.quantityNeeded === null) return null;
  const bought = item.quantityPurchased ?? (item.isBought ? item.quantityNeeded : 0);
  return Math.max(0, Math.round((item.quantityNeeded - bought) * 1000) / 1000);
}

export function pendingStockQuantity(item: ShoppingItem): number | null {
  const target = item.quantityPurchased ?? item.quantityNeeded;
  if (target === null) return null;
  return Math.max(0, Math.round((target - item.quantityStocked) * 1000) / 1000);
}

export function deriveShoppingState(item: ShoppingItem): ShoppingDerivedState {
  const targetForStock = item.quantityPurchased ?? item.quantityNeeded;
  if (
    item.quantityStocked > 0 &&
    (targetForStock === null || item.quantityStocked >= targetForStock)
  ) {
    return 'stocked';
  }
  if (
    item.quantityNeeded !== null &&
    item.quantityPurchased !== null &&
    item.quantityPurchased > 0 &&
    item.quantityPurchased < item.quantityNeeded
  ) {
    return 'partially_bought';
  }
  if (item.isBought || (item.quantityPurchased ?? 0) > 0) {
    return 'bought_pending_stock';
  }
  return 'needed';
}

export function canReceiveShoppingItem(item: ShoppingItem): boolean {
  const state = deriveShoppingState(item);
  if (state === 'bought_pending_stock') return true;
  if (state === 'partially_bought') {
    return (item.quantityPurchased ?? 0) > item.quantityStocked;
  }
  return false;
}

export function formatShoppingQuantityBadge(item: ShoppingItem): string {
  const unitLabel = item.unit ? ` ${item.unit}` : '';
  if (
    item.quantityNeeded !== null &&
    item.quantityPurchased !== null &&
    item.quantityPurchased > 0 &&
    item.quantityPurchased < item.quantityNeeded
  ) {
    const remaining = remainingShoppingQuantity(item);
    return `اشتريت ${item.quantityPurchased} من ${item.quantityNeeded}${unitLabel} (متبقي ${remaining}${unitLabel})`;
  }
  if (item.quantityNeeded !== null) {
    return `${item.quantityNeeded}${unitLabel}`;
  }
  if (item.quantityPurchased !== null && item.quantityPurchased > 0) {
    return `${item.quantityPurchased}${unitLabel}`;
  }
  if (item.quantityText) {
    return item.quantityText;
  }
  return '';
}

const isIsoTimestamp = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 64 && !Number.isNaN(Date.parse(value));

const isIsoDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

export function validateShoppingRecord(value: unknown): asserts value is ShoppingItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('بيانات صنف المشتريات غير صحيحة.');
  }
  const r = value as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id.trim() || r.id.length > 512) {
    throw new Error('معرّف صنف المشتريات غير صحيح.');
  }
  if (
    typeof r.quantityStocked !== 'number' ||
    !Number.isFinite(r.quantityStocked) ||
    r.quantityStocked < 0 ||
    r.quantityStocked > 100_000_000
  ) {
    throw new Error('الكمية المخزنة لصنف المشتريات غير صحيحة.');
  }
  if (r.boughtAt !== null && !isIsoTimestamp(r.boughtAt)) {
    throw new Error('تاريخ شراء الصنف غير صحيح.');
  }
  if (r.archivedAt !== null && !isIsoTimestamp(r.archivedAt)) {
    throw new Error('تاريخ أرشفة الصنف غير صحيح.');
  }
  if (!isIsoTimestamp(r.createdAt) || !isIsoTimestamp(r.updatedAt)) {
    throw new Error('طوابع وقت صنف المشتريات غير صحيحة.');
  }
  if (typeof r.isBought !== 'boolean') {
    throw new Error('حالة شراء الصنف غير صحيحة.');
  }
  cleanShoppingDraft({
    title: r.title as string,
    category: r.category as string,
    storeContext: r.storeContext as ShoppingStoreContext,
    quantityNeeded: (r.quantityNeeded ?? null) as number | null,
    unit: (r.unit ?? '') as string,
    quantityText: (r.quantityText ?? '') as string,
    quantityPurchased: (r.quantityPurchased ?? null) as number | null,
    isBought: r.isBought,
    priority: r.priority as ShoppingPriority,
    sourceType: r.sourceType as ShoppingSourceType,
    sourceInventoryItemId: (r.sourceInventoryItemId ?? null) as string | null,
    legacyTaskId: (r.legacyTaskId ?? null) as string | null,
    notes: (r.notes ?? '') as string,
  });
}

export function validateStockReceiptRecord(value: unknown): asserts value is StockReceipt {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('بيانات إيصال إدخال المخزون غير صحيحة.');
  }
  const r = value as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id.trim() || r.id.length > 512) {
    throw new Error('معرّف إيصال المخزون غير صحيح.');
  }
  if (typeof r.operationId !== 'string' || !r.operationId.trim() || r.operationId.length > 128) {
    throw new Error('معرّف عملية إدخال المخزون غير صحيح.');
  }
  if (typeof r.shoppingItemId !== 'string' || !r.shoppingItemId.trim() || r.shoppingItemId.length > 512) {
    throw new Error('معرّف صنف المشتريات المرتبط بالإيصال غير صحيح.');
  }
  if (typeof r.inventoryItemId !== 'string' || !r.inventoryItemId.trim() || r.inventoryItemId.length > 512) {
    throw new Error('معرّف دفعة المخزون المرتبطة بالإيصال غير صحيح.');
  }
  if (
    typeof r.quantityAdded !== 'number' ||
    !Number.isFinite(r.quantityAdded) ||
    r.quantityAdded <= 0 ||
    r.quantityAdded > 100_000_000
  ) {
    throw new Error('الكمية المضافة للمخزون في الإيصال غير صحيحة.');
  }
  if (typeof r.unit !== 'string' || !r.unit.trim() || r.unit.length > 120) {
    throw new Error('وحدة الكمية في الإيصال غير صحيحة.');
  }
  if (typeof r.location !== 'string' || !r.location.trim() || r.location.length > 120) {
    throw new Error('مكان التخزين في الإيصال غير صحيح.');
  }
  if (r.expiresOn !== null && !isIsoDate(r.expiresOn)) {
    throw new Error('تاريخ صلاحية الإيصال غير صحيح.');
  }
  if (!isIsoTimestamp(r.createdAt)) {
    throw new Error('وقت إنشاء الإيصال غير صحيح.');
  }
}
``````

---

## File: `src/features/home/shopping/shoppingRepository.ts`

```ts
import { db, type RoutineDatabase } from '../../../db/database';
import { SYNC_ENTITIES, entityKey } from '../../../db/syncEntities';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import type { LifeTask } from '../../../types';
import { isShoppingTask } from '../homeTasks';
import {
  cleanInventory,
  emptyInventory,
  inventoryFlags,
  type InventoryEntry,
  type InventoryItem,
} from '../inventory/inventoryModel';
import type { Recipe } from '../recipes/recipeModel';
import {
  cleanShoppingDraft,
  deriveShoppingState,
  emptyShoppingDraft,
  normalizeShoppingKey,
  parseShoppingTitle,
  validateStockReceiptRecord,
  type ShoppingDraft,
  type ShoppingItem,
  type StockReceipt,
} from './shoppingModel';

const shoppingSyncEntity = SYNC_ENTITIES.find(item => item.cloud === 'shopping_items')!;
const receiptSyncEntity = SYNC_ENTITIES.find(item => item.cloud === 'stock_receipts')!;
const inventorySyncEntity = SYNC_ENTITIES.find(item => item.cloud === 'inventory_items')!;

const makeId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `shop_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const ownerId = () => (CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : '');

async function queueEntityUpsert(
  database: RoutineDatabase,
  table: 'shopping_items' | 'stock_receipts' | 'inventory_items',
  entity: typeof shoppingSyncEntity,
  id: string,
  row: Record<string, unknown>,
  owner: string,
  now: string,
  isNew: boolean
) {
  if (!owner) return;
  const existing = await database.pendingSync
    .where('[userId+table+entityId]')
    .equals([owner, table, id])
    .first();
  const baseline = await database.syncBaselines.get(entityKey(table, id));
  const payload = entity.toCloud(owner, row);
  const item = {
    table,
    entityId: id,
    action: 'upsert' as const,
    data: payload,
    userId: owner,
    timestamp: now,
    retryCount: 0,
    status: 'pending' as const,
    isCreatedOffline: existing?.isCreatedOffline ?? isNew,
    operationId: existing?.operationId || makeId(),
    expectedRevision: existing?.expectedRevision ?? baseline?.revision ?? 0,
  };
  if (existing?.id !== undefined) {
    await database.pendingSync.update(existing.id, item);
  } else {
    await database.pendingSync.add(item);
  }
}

async function queueEntityDelete(
  database: RoutineDatabase,
  table: 'shopping_items' | 'life_tasks',
  id: string,
  owner: string,
  now: string
) {
  if (!owner) return;
  const existing = await database.pendingSync
    .where('[userId+table+entityId]')
    .equals([owner, table, id])
    .first();
  if (existing?.isCreatedOffline) {
    if (existing.id !== undefined) await database.pendingSync.delete(existing.id);
    return;
  }
  const baseline = await database.syncBaselines.get(entityKey(table, id));
  const item = {
    table,
    entityId: id,
    action: 'delete' as const,
    data: null,
    userId: owner,
    timestamp: now,
    retryCount: 0,
    status: 'pending' as const,
    operationId: makeId(),
    expectedRevision: existing?.expectedRevision ?? baseline?.revision ?? 0,
  };
  if (existing?.id !== undefined) {
    await database.pendingSync.update(existing.id, item);
  } else {
    await database.pendingSync.add(item);
  }
}

export async function saveShoppingItem(
  draft: ShoppingDraft,
  original?: ShoppingItem,
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<ShoppingItem> {
  const cleaned = cleanShoppingDraft(draft);
  const now = new Date().toISOString();
  const item: ShoppingItem = {
    ...cleaned,
    id: original?.id ?? makeId(),
    quantityStocked: original?.quantityStocked ?? 0,
    boughtAt: cleaned.isBought ? original?.boughtAt ?? now : null,
    archivedAt: original?.archivedAt ?? null,
    createdAt: original?.createdAt ?? now,
    updatedAt: now,
  };

  await database.transaction(
    'rw',
    [database.shoppingItems, database.pendingSync, database.syncBaselines],
    async () => {
      await database.shoppingItems.put(item);
      await queueEntityUpsert(
        database,
        'shopping_items',
        shoppingSyncEntity,
        item.id,
        item as unknown as Record<string, unknown>,
        owner,
        now,
        !original
      );
    }
  );
  return item;
}

export async function toggleShoppingItemBought(
  id: string,
  options?: { isBought?: boolean; quantityPurchased?: number | null },
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<ShoppingItem> {
  const existing = await database.shoppingItems.get(id);
  if (!existing) throw new Error('صنف المشتريات غير موجود');

  const now = new Date().toISOString();
  let nextQuantityPurchased =
    options && 'quantityPurchased' in options
      ? options.quantityPurchased ?? null
      : existing.quantityPurchased;

  let nextIsBought: boolean;
  if (options && typeof options.isBought === 'boolean') {
    nextIsBought = options.isBought;
  } else if (
    options &&
    'quantityPurchased' in options &&
    nextQuantityPurchased !== null &&
    existing.quantityNeeded !== null
  ) {
    nextIsBought = nextQuantityPurchased >= existing.quantityNeeded;
  } else {
    nextIsBought = !existing.isBought;
  }

  if (nextIsBought && nextQuantityPurchased === null && existing.quantityNeeded !== null) {
    nextQuantityPurchased = existing.quantityNeeded;
  } else if (!nextIsBought && (!options || !('quantityPurchased' in options))) {
    nextQuantityPurchased = null;
  }

  // Unchecking isBought after stock receipt NEVER subtracts from quantityStocked or inventoryItems.
  const updated: ShoppingItem = {
    ...existing,
    isBought: nextIsBought,
    quantityPurchased: nextQuantityPurchased,
    boughtAt: nextIsBought ? existing.boughtAt ?? now : null,
    updatedAt: now,
  };

  await database.transaction(
    'rw',
    [database.shoppingItems, database.pendingSync, database.syncBaselines],
    async () => {
      await database.shoppingItems.put(updated);
      await queueEntityUpsert(
        database,
        'shopping_items',
        shoppingSyncEntity,
        updated.id,
        updated as unknown as Record<string, unknown>,
        owner,
        now,
        false
      );
    }
  );

  return updated;
}

export async function deleteShoppingItem(
  original: ShoppingItem,
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction(
    'rw',
    [database.shoppingItems, database.pendingSync, database.syncBaselines],
    async () => {
      await database.shoppingItems.delete(original.id);
      await queueEntityDelete(database, 'shopping_items', original.id, owner, now);
    }
  );
}

export async function clearCompletedShoppingItems(
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<number> {
  const now = new Date().toISOString();
  const all = await database.shoppingItems.toArray();
  const completed = all.filter(
    item => !item.archivedAt && (item.isBought || deriveShoppingState(item) === 'stocked')
  );
  if (!completed.length) return 0;

  await database.transaction(
    'rw',
    [database.shoppingItems, database.pendingSync, database.syncBaselines],
    async () => {
      for (const item of completed) {
        const archived: ShoppingItem = {
          ...item,
          archivedAt: now,
          updatedAt: now,
        };
        await database.shoppingItems.put(archived);
        await queueEntityUpsert(
          database,
          'shopping_items',
          shoppingSyncEntity,
          archived.id,
          archived as unknown as Record<string, unknown>,
          owner,
          now,
          false
        );
      }
    }
  );
  return completed.length;
}

export async function addShortagesFromInventoryToShopping(
  items: InventoryItem[],
  today: string,
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<{ added: number; skipped: number }> {
  const activeShopping = (await database.shoppingItems.toArray()).filter(
    item => !item.archivedAt && deriveShoppingState(item) !== 'stocked'
  );
  const existingSourceIds = new Set(
    activeShopping.map(item => item.sourceInventoryItemId).filter((id): id is string => Boolean(id))
  );
  const existingNames = new Set(activeShopping.map(item => normalizeShoppingKey(item.title)));

  let added = 0;
  let skipped = 0;

  for (const inv of items) {
    const flags = inventoryFlags(inv, today);
    if (!flags.out && !flags.low) continue;

    const normalizedName = normalizeShoppingKey(inv.name);
    if (existingSourceIds.has(inv.id) || existingNames.has(normalizedName)) {
      skipped++;
      continue;
    }

    let quantityNeeded: number | null = null;
    if (inv.lowThreshold !== null && inv.lowThreshold > 0) {
      const currentQty = inv.quantity ?? 0;
      const deficit = Math.round((inv.lowThreshold - currentQty) * 1000) / 1000;
      quantityNeeded = deficit > 0 ? deficit : inv.lowThreshold;
    }

    await saveShoppingItem(
      {
        ...emptyShoppingDraft(),
        title: inv.name,
        category: inv.category || 'pantry',
        storeContext: 'supermarket',
        quantityNeeded,
        unit: inv.unit || '',
        quantityText:
          quantityNeeded === null && inv.packageSize && inv.packageUnit
            ? `عبوة ${inv.packageSize} ${inv.packageUnit}`
            : '',
        priority: flags.out ? 'high' : 'medium',
        sourceType: 'inventory_low',
        sourceInventoryItemId: inv.id,
        notes: `نقص في ${inv.location}`,
      },
      undefined,
      database,
      owner
    );

    existingSourceIds.add(inv.id);
    existingNames.add(normalizedName);
    added++;
  }

  return { added, skipped };
}

export async function addRecipeIngredientsToShopping(
  recipe: Recipe,
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<{ added: number; skipped: number }> {
  const activeShopping = (await database.shoppingItems.toArray()).filter(
    item => !item.archivedAt && deriveShoppingState(item) !== 'stocked'
  );
  const existingNames = new Set(activeShopping.map(item => normalizeShoppingKey(item.title)));

  let added = 0;
  let skipped = 0;

  for (const ingredient of recipe.ingredients) {
    const title = ingredient.name.trim();
    if (!title) continue;
    const key = normalizeShoppingKey(title);
    if (existingNames.has(key)) {
      skipped++;
      continue;
    }
    await saveShoppingItem(
      {
        ...emptyShoppingDraft(),
        title,
        category: 'general',
        storeContext: 'supermarket',
        quantityNeeded: null,
        unit: '',
        quantityText: ingredient.quantity.trim(),
        priority: 'medium',
        sourceType: 'recipe',
        notes: `لوصفة: ${recipe.title}`,
      },
      undefined,
      database,
      owner
    );
    existingNames.add(key);
    added++;
  }

  return { added, skipped };
}

export interface ReceiveShoppingToInventoryInput {
  shoppingItemId: string;
  operationId: string;
  quantityAdded: number;
  unit: string;
  location: string;
  expiresOn?: string | null;
  targetInventoryItemId?: string | null;
  createNewBatch?: boolean;
  note?: string;
}

export interface ReceiveShoppingToInventoryResult {
  receipt: StockReceipt;
  inventoryItem: InventoryItem;
  shoppingItem: ShoppingItem;
  deduplicated: boolean;
}

export async function receiveShoppingToInventory(
  input: ReceiveShoppingToInventoryInput,
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<ReceiveShoppingToInventoryResult> {
  const operationId = input.operationId.trim();
  if (!operationId || operationId.length > 128) {
    throw new Error('معرّف عملية إدخال المخزون مطلوب');
  }
  if (!Number.isFinite(input.quantityAdded) || input.quantityAdded <= 0 || input.quantityAdded > 100_000_000) {
    throw new Error('الكمية المضافة للمخزون يجب أن تكون أكبر من صفر');
  }
  const unit = input.unit.trim();
  if (!unit) {
    throw new Error('حدد وحدة الكمية قبل الإدخال إلى المخزون');
  }
  const location = input.location.trim() || 'غير محدد';
  const expiresOn = input.expiresOn?.trim() ? input.expiresOn.trim() : null;
  const roundedAdded = Math.round(input.quantityAdded * 1000) / 1000;

  return database.transaction(
    'rw',
    [
      database.shoppingItems,
      database.inventoryItems,
      database.stockReceipts,
      database.pendingSync,
      database.syncBaselines,
    ],
    async () => {
      const existingReceipt = await database.stockReceipts
        .where('operationId')
        .equals(operationId)
        .first();
      if (existingReceipt) {
        const existingShopping = await database.shoppingItems.get(existingReceipt.shoppingItemId);
        const existingInventory = await database.inventoryItems.get(existingReceipt.inventoryItemId);
        if (existingShopping && existingInventory) {
          return {
            receipt: existingReceipt,
            inventoryItem: existingInventory,
            shoppingItem: existingShopping,
            deduplicated: true,
          };
        }
      }

      const shoppingItem = await database.shoppingItems.get(input.shoppingItemId);
      if (!shoppingItem) {
        throw new Error('صنف المشتريات غير موجود');
      }

      const now = new Date().toISOString();
      const candidateTargetId =
        input.createNewBatch
          ? null
          : input.targetInventoryItemId !== undefined
            ? input.targetInventoryItemId
            : shoppingItem.sourceInventoryItemId;

      const candidateTarget = candidateTargetId
        ? await database.inventoryItems.get(candidateTargetId)
        : undefined;

      // Batch separation rule: if location or expiry date differs, create a new independent batch!
      const canMergeIntoTarget =
        Boolean(candidateTarget) &&
        !input.createNewBatch &&
        candidateTarget!.location.trim() === location &&
        (candidateTarget!.expiresOn ?? null) === expiresOn;

      let savedInventory: InventoryItem;

      if (candidateTarget && canMergeIntoTarget) {
        if (candidateTarget.quantity === null) {
          throw new Error(
            'الدفعة الحالية في الخزين بكمية غير محددة؛ اختر إنشاء دفعة جديدة أو حدّد كميتها من الجرد أولاً.'
          );
        }
        if (
          candidateTarget.unit.trim() &&
          normalizeShoppingKey(candidateTarget.unit) !== normalizeShoppingKey(unit)
        ) {
          throw new Error(
            `وحدة الشراء (${unit}) تختلف عن وحدة الدفعة الحالية في الخزين (${candidateTarget.unit})؛ اختر إنشاء دفعة جديدة أو وحّد الوحدة.`
          );
        }

        const nextQty = Math.round((candidateTarget.quantity + roundedAdded) * 1000) / 1000;
        const entry: InventoryEntry = {
          id: makeId(),
          at: now,
          kind: 'purchase',
          before: candidateTarget.quantity,
          after: nextQty,
          delta: roundedAdded,
          unit,
          note: input.note?.trim() || 'إدخال من قائمة المشتريات',
        };
        const cleaned = cleanInventory({
          ...candidateTarget,
          quantity: nextQty,
          unit,
          location,
          expiresOn,
          state: 'available',
          approximate: false,
        });
        savedInventory = {
          ...cleaned,
          id: candidateTarget.id,
          lastCountedAt: now,
          history: [entry, ...candidateTarget.history].slice(0, 40),
          createdAt: candidateTarget.createdAt,
          updatedAt: now,
        };
        await database.inventoryItems.put(savedInventory);
        await queueEntityUpsert(
          database,
          'inventory_items',
          inventorySyncEntity,
          savedInventory.id,
          savedInventory as unknown as Record<string, unknown>,
          owner,
          now,
          false
        );
      } else {
        const entry: InventoryEntry = {
          id: makeId(),
          at: now,
          kind: 'purchase',
          before: null,
          after: roundedAdded,
          delta: roundedAdded,
          unit,
          note: input.note?.trim() || 'دفعة جديدة من قائمة المشتريات',
        };
        const cleaned = cleanInventory({
          ...emptyInventory(),
          name: candidateTarget?.name ?? shoppingItem.title,
          category: candidateTarget?.category || shoppingItem.category || '',
          location,
          quantity: roundedAdded,
          unit,
          state: 'available',
          approximate: false,
          packageSize: candidateTarget?.packageSize ?? null,
          packageUnit: candidateTarget?.packageUnit ?? '',
          expiresOn,
          useFirst: false,
          lowThreshold: candidateTarget?.lowThreshold ?? null,
          notes: '',
        });
        savedInventory = {
          ...cleaned,
          id: makeId(),
          lastCountedAt: now,
          history: [entry],
          createdAt: now,
          updatedAt: now,
        };
        await database.inventoryItems.put(savedInventory);
        await queueEntityUpsert(
          database,
          'inventory_items',
          inventorySyncEntity,
          savedInventory.id,
          savedInventory as unknown as Record<string, unknown>,
          owner,
          now,
          true
        );
      }

      const nextStocked = Math.round((shoppingItem.quantityStocked + roundedAdded) * 1000) / 1000;
      const nextPurchased =
        shoppingItem.quantityPurchased !== null
          ? Math.max(shoppingItem.quantityPurchased, nextStocked)
          : shoppingItem.quantityNeeded !== null
            ? Math.max(shoppingItem.quantityNeeded, nextStocked)
            : roundedAdded;

      const updatedShopping: ShoppingItem = {
        ...shoppingItem,
        unit: shoppingItem.unit || unit,
        quantityPurchased: nextPurchased,
        quantityStocked: nextStocked,
        isBought: true,
        boughtAt: shoppingItem.boughtAt ?? now,
        sourceInventoryItemId: shoppingItem.sourceInventoryItemId ?? savedInventory.id,
        updatedAt: now,
      };

      const receipt: StockReceipt = {
        id: makeId(),
        operationId,
        shoppingItemId: updatedShopping.id,
        inventoryItemId: savedInventory.id,
        quantityAdded: roundedAdded,
        unit,
        location,
        expiresOn,
        createdAt: now,
      };
      validateStockReceiptRecord(receipt);

      await database.shoppingItems.put(updatedShopping);
      await database.stockReceipts.put(receipt);

      await queueEntityUpsert(
        database,
        'shopping_items',
        shoppingSyncEntity,
        updatedShopping.id,
        updatedShopping as unknown as Record<string, unknown>,
        owner,
        now,
        false
      );
      await queueEntityUpsert(
        database,
        'stock_receipts',
        receiptSyncEntity,
        receipt.id,
        receipt as unknown as Record<string, unknown>,
        owner,
        now,
        true
      );

      return {
        receipt,
        inventoryItem: savedInventory,
        shoppingItem: updatedShopping,
        deduplicated: false,
      };
    }
  );
}

export async function previewLegacyShoppingTasks(
  database: RoutineDatabase = db
): Promise<LifeTask[]> {
  const homeTasks = await database.tasks.where('spaceId').equals('home').toArray();
  return homeTasks.filter(task => isShoppingTask(task));
}

export async function migrateLegacyShoppingTasks(
  database: RoutineDatabase = db,
  owner = ownerId()
): Promise<{ migrated: number; skipped: number }> {
  const legacyTasks = await previewLegacyShoppingTasks(database);
  if (!legacyTasks.length) return { migrated: 0, skipped: 0 };

  let migrated = 0;
  let skipped = 0;
  const now = new Date().toISOString();

  await database.transaction(
    'rw',
    [database.tasks, database.shoppingItems, database.pendingSync, database.syncBaselines],
    async () => {
      for (const task of legacyTasks) {
        const existing = await database.shoppingItems
          .where('legacyTaskId')
          .equals(task.id)
          .first();
        if (existing) {
          await database.tasks.delete(task.id);
          await queueEntityDelete(database, 'life_tasks', task.id, owner, now);
          skipped++;
          continue;
        }

        const parsed = parseShoppingTitle(task.title);
        if (!parsed.title) {
          skipped++;
          continue;
        }

        const cleaned = cleanShoppingDraft({
          ...emptyShoppingDraft(),
          title: parsed.title,
          category: 'general',
          storeContext: 'any',
          quantityNeeded: null,
          unit: '',
          quantityText: parsed.quantityText,
          quantityPurchased: null,
          isBought: Boolean(task.isCompleted),
          priority: task.priority,
          sourceType: 'legacy_task',
          sourceInventoryItemId: null,
          legacyTaskId: task.id,
          notes: (task.description ?? '').replace(/^مشتريات\s*[-—:]?\s*/, '').trim(),
        });

        const item: ShoppingItem = {
          ...cleaned,
          id: makeId(),
          quantityStocked: 0,
          boughtAt: task.isCompleted ? task.completedAt ?? now : null,
          archivedAt: null,
          createdAt: task.createdAt || now,
          updatedAt: now,
        };

        await database.shoppingItems.put(item);
        await queueEntityUpsert(
          database,
          'shopping_items',
          shoppingSyncEntity,
          item.id,
          item as unknown as Record<string, unknown>,
          owner,
          now,
          true
        );
        await database.tasks.delete(task.id);
        await queueEntityDelete(database, 'life_tasks', task.id, owner, now);
        migrated++;
      }
    }
  );

  return { migrated, skipped };
}
``````

