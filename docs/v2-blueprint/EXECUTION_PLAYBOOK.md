# دليل التنفيذ والبرومبتات الجاهزة (v2 Execution Playbook)

هذا الملف هو **نقطة البداية الثابتة** لكل محادثة جديدة عند تنفيذ شرائح v2 في مشروع `routine-app`، لضمان أعلى جودة تصميم (UI/UX) والتزام كامل بالـ ERD وبمعمارية Offline-First PWA **بأقل استهلاك Quota وبدون إعادة شرح**.

---

## 1. الثوابت الهندسية الإلزامية لكل شريحة (Non-Negotiable Rules)

1. **معمارية Offline-First PWA:**
   - القراءة والكتابة أولاً في **Dexie (IndexedDB)** داخل `src/db/database.ts` عبر **إصدار `version(N)` جديد فقط** (ممنوع تعديل أو حذف الإصدارات `1..12` القديمة لحماية بيانات المستخدم).
   - ربط كل جدول جديد بمحرك المزامنة الحالي (`src/db/syncEntities.ts`, `src/db/cloudMappers.ts`, `src/db/backup.ts`) + **Supabase Migration** جديد يدعم RLS و CAS (`apply_sync_mutation` و `read_sync_snapshot`) لضمان المزامنة بين الموبايل واللابتوب.
   - لا تبنِ باك اند `.NET` هنا (مؤجل لتطبيق المستخدم الشخصي أثناء المذاكرة).
2. **حدود المساحات وجودة الكود:**
   - لا تعدّل ملفات مساحات أخرى خارج نطاق الشريحة المطلوبة.
   - حافظ على حدود المساحات (`npm run check:boundaries`)، وتأكد من نجاح `npm run build` و `npm test` قبل إنهاء الشريحة.
3. **جودة التصميم (UI/UX):**
   - واجهة عربية RTL هادئة بدون زحمة بصرية، متوافقة مع **الثيم الداكن والفاتح (Dark/Light)** و**الموبايل أولاً** (أهداف لمس ≥ 44px).
   - التزم حرفياً بتجربة المستخدم الموصوفة في `docs/v2-blueprint/product_ux_and_smart_features_spec.md` والنماذج التفاعلية الـ HTML المرفقة (مع دمجها في نظام التصميم الحالي للمشروع).
4. **أسلوب العمل (لتقليل الـ Quota ومنع اللف والدوران):**
   - اقرأ **فقط** الملفات والأقسام المحددة في برومبت الشريحة (لا تفحص المشروع كله).
   - قدّم **خطة تنفيذ مختصرة في شاشة واحدة** (Dexie + Sync/Migration + UI Components) وانتظر موافقة المستخدم قبل تعديل أي كود.

---

## 2. برومبتات الشرائح الـ 6 (انسخ برومبت الشريحة في محادثة جديدة نظيفة)

### شريحة 1: مساحة العبادة (`/worship`) — *الأولوية الأولى لرجب وشعبان ورمضان*
```text
عايز ننفذ الشريحة 1: تطوير مساحة العبادة (/worship) بالكامل.

اقرأ فقط الملفات والأقسام دي (لا تفحص باقي المشروع):
1. قواعد التنفيذ في docs/v2-blueprint/EXECUTION_PLAYBOOK.md
2. الجروب 5 فقط من docs/v2-blueprint/erd_master_design.md
3. قسم العبادة فقط من docs/v2-blueprint/product_ux_and_smart_features_spec.md
4. المرجع البصري والتفاعلي في docs/v2-blueprint/worship_space_prototype.html
5. الملفات الحالية في src/features/worship/ و src/db/database.ts

قدملي أولاً خطة تنفيذ مختصرة في شاشة واحدة (Dexie version جديد + ترحيل بيانات localStorage القديمة بدون فقدها + Supabase migration & sync + شاشات العبادة والسبحة بملء الشاشة وحفظ القرآن والمواسم والدورات) وانتظر موافقتي قبل تعديل أي كود.
```

---

### شريحة 2: بوصلة اليوم الذكية (`/today`)
```text
عايز ننفذ الشريحة 2: تطوير بوصلة اليوم الذكية (/today) مع وضع "أنقذ يومي" وشريط المتابعات والصيانة (On My Radar + Snooze).

اقرأ فقط الملفات والأقسام دي (لا تفحص باقي المشروع):
1. قواعد التنفيذ في docs/v2-blueprint/EXECUTION_PLAYBOOK.md
2. الجروب 6 وتحديثات TASK و USER_SPACE فقط من docs/v2-blueprint/erd_master_design.md
3. قسم بوصلة اليوم فقط من docs/v2-blueprint/product_ux_and_smart_features_spec.md
4. المرجع البصري والتفاعلي في docs/v2-blueprint/today_smart_compass_prototype.html
5. الملفات الحالية في src/features/today/ و src/db/database.ts

قدملي أولاً خطة تنفيذ مختصرة في شاشة واحدة (تحديث Dexie + Sync/Migration + محرك البوصلة والواجهات) وانتظر موافقتي قبل تعديل أي كود.
```

---

### شريحة 3: تبسيط الأهداف والخطط (`/plans`)
```text
عايز ننفذ الشريحة 3: تطوير وتبسيط مساحة الأهداف والخطط (/plans) بنظام التركيز والقياس الـ 3 (milestones / numeric / habit) والأهداف الهرمية ورادار الـ 7 أيام.

اقرأ فقط الملفات والأقسام دي (لا تفحص باقي المشروع):
1. قواعد التنفيذ في docs/v2-blueprint/EXECUTION_PLAYBOOK.md
2. الجروب 2 فقط من docs/v2-blueprint/erd_master_design.md
3. قسم الأهداف والخطط فقط من docs/v2-blueprint/product_ux_and_smart_features_spec.md
4. الملفات الحالية في src/features/plans/ و src/db/database.ts

قدملي أولاً خطة تنفيذ مختصرة في شاشة واحدة (تحديث Dexie + Sync/Migration + الواجهة المبسطة) وانتظر موافقتي قبل تعديل أي كود.
```

---

### شريحة 4: مساحة الماليات والميزانية والادخار (`/finance`)
```text
عايز ننفذ الشريحة 4: إضافة مساحة الماليات والميزانية والادخار (/finance) كمساحة سادسة، مربوطة بأهداف الادخار والمطبخ والصدقات وبوصلة اليوم.

اقرأ فقط الملفات والأقسام دي (لا تفحص باقي المشروع):
1. قواعد التنفيذ في docs/v2-blueprint/EXECUTION_PLAYBOOK.md
2. الجروب 8 فقط من docs/v2-blueprint/erd_master_design.md
3. قسم الماليات فقط من docs/v2-blueprint/product_ux_and_smart_features_spec.md
4. المرجع البصري والتفاعلي في docs/v2-blueprint/finance_smart_space_prototype.html
5. ملفات إعداد المساحات src/config/spacesConfig.ts و src/db/database.ts

قدملي أولاً خطة تنفيذ مختصرة في شاشة واحدة (Dexie + Sync/Migration + الشاشات والـ Safe-to-Spend) وانتظر موافقتي قبل تعديل أي كود.
```

---

### شريحة 5: ترقية المطبخ والمشاركة الزوجية (`/home` + `Sharing`)
```text
عايز ننفذ الشريحة 5: ترقية المطبخ والمخزون (فصل HOUSEHOLD_ITEM عن INVENTORY_BATCH ومطابقة الوصفات 70%+ والـ Par Level) + تفعيل المشاركة الزوجية والصلاحيات (SHARE_GRANT) بـ RLS حقيقي.

اقرأ فقط الملفات والأقسام دي (لا تفحص باقي المشروع):
1. قواعد التنفيذ في docs/v2-blueprint/EXECUTION_PLAYBOOK.md
2. الجروب 3 والجروب 7 فقط من docs/v2-blueprint/erd_master_design.md
3. قسم المنزل والمشاركة فقط من docs/v2-blueprint/product_ux_and_smart_features_spec.md
4. الملفات الحالية في src/features/home/ و src/db/database.ts

قدملي أولاً خطة تنفيذ مختصرة في شاشة واحدة (ترحيل بيانات المخزون الحالي بدون فقدها + Sync/RLS + واجهة المطبخ والمشاركة) وانتظر موافقتي قبل تعديل أي كود.
```

---

### شريحة 6: تبسيط الصحة والتمارين (`/health`)
```text
عايز ننفذ الشريحة 6: تبسيط وتوحيد مساحة الصحة والتمارين والتغذية (/health) وفق التصميم المعتمد.

اقرأ فقط الملفات والأقسام دي (لا تفحص باقي المشروع):
1. قواعد التنفيذ في docs/v2-blueprint/EXECUTION_PLAYBOOK.md
2. الجروب 4 فقط من docs/v2-blueprint/erd_master_design.md
3. قسم الصحة فقط من docs/v2-blueprint/product_ux_and_smart_features_spec.md
4. الملفات الحالية في src/features/health/ و src/db/database.ts

قدملي أولاً خطة تنفيذ مختصرة في شاشة واحدة (تحديث البيانات بدون فقد سجل التمارين القديم + الواجهة المبسطة) وانتظر موافقتي قبل تعديل أي كود.
```
