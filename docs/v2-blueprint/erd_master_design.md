# وثيقة تصميم قاعدة البيانات الكاملة (Master ERD Design)
## مشروع Routine App (LifeOS) — Backend Database

---

## الجروب 1: الهوية والحساب والثيمات والمساحات ✅ (معتمد)

### قرارات التصميم المطبّقة
1. **Composite Attribute → Simple Attributes:** تم تقسيم `full_name` إلى `first_name` و `last_name` في جدول `USER` (ويبقى `full_name` قيمة مشتقة لا تُخزن).
2. **علاقة `1:1` (Shared PK):** فصل `USER` عن `USER_SETTINGS` باستخدام `user_id` كمفتاح أساسي وأجنبي معاً.
3. **نظام الثيمات القابل للتوسع (Lookup + Override Pattern):**
   - جدول مستقل **`THEME`** يسمح بإضافة أي ثيمات جديدة مستقبلاً.
   - `USER_SETTINGS.primary_theme_id` يحدد الثيم الأساسي للتطبيق (`NOT NULL`).
   - `USER_SPACE.override_theme_id` اختياري (`NULLABLE`)؛ إذا كان `NULL` يرث الثيم الأساسي، وإذا حُدِّد يستبدل الثيم داخل تلك المساحة فقط.
4. **المساحات القابلة للتوسع:** جدول `SPACE` للنظام (`is_system = true`) يشمل المساحات الـ 6 (`work`, `home`, `health`, `worship`, `plans`, `finance`) مع `USER_SPACE` كجدول وسيط بـ `Surrogate PK (id)` وقيد `UNIQUE (user_id, space_id)` لتسهيل المشاركة لاحقاً.

### رسمة الـ ERD — الجروب 1

```mermaid
erDiagram
    USER {
        uuid id PK
        varchar first_name
        varchar last_name
        varchar username UK
        varchar email UK
        text password_hash
        varchar phone
        text avatar_url
        timestamptz email_verified_at
        boolean is_active
        timestamptz last_login_at
        timestamptz created_at
        timestamptz updated_at
    }

    THEME {
        smallint id PK
        varchar code UK
        varchar name_ar
        varchar name_en
        boolean is_active
    }

    USER_SETTINGS {
        uuid user_id PK, FK
        smallint primary_theme_id FK
        varchar language
        varchar timezone
        boolean has_completed_onboarding
        boolean reminder_enabled
        time reminder_time
        boolean work_break_reminder_enabled
        int work_break_interval_minutes
        boolean screen_wake_lock
        timestamptz updated_at
    }

    SPACE {
        smallint id PK
        varchar code UK
        varchar name_ar
        varchar name_en
        varchar icon
        int default_order
        boolean is_system
    }

    USER_SPACE {
        uuid id PK
        uuid user_id FK
        smallint space_id FK
        smallint override_theme_id FK
        boolean is_enabled
        boolean show_in_today
        int display_order
        timestamptz created_at
    }

    USER ||--|| USER_SETTINGS : "has (1:1)"
    THEME ||--o{ USER_SETTINGS : "primary_theme (1:N)"
    USER ||--o{ USER_SPACE : "configures (1:N)"
    SPACE ||--o{ USER_SPACE : "assigned_in (1:N)"
    THEME |o--o{ USER_SPACE : "overrides_theme (0..1:N)"
```

---

## الجروب 2: المهام والمشاريع والخطط والأهداف ✅ (معتمد)

### قرارات التصميم المطبّقة
1. **الأهداف الهرمية (Self-Referencing `1:N`):** إضافة `parent_goal_id` في `GOAL_PLAN` لدعم أهداف فرعية تحت هدف أكبر (مثل: *سورة البقرة* ← *حفظ المصحف*) مع قيد `CHECK (parent_goal_id <> id)`.
2. **طرق القياس الـ 3 وحالات التركيز:** دعم `status ('active','later','paused','completed','archived')` و `tracking_mode ('milestones','numeric','habit')` + حقول القياس الرقمي (`target_value`, `current_value`, `unit`) + جدول `GOAL_PROGRESS_LOG` لتسجيل كل تقدم رقمي وتغذية رادار النشاط (`last_activity_at`).
3. **ربط المشاريع بالأهداف وفصل التفاصيل التقنية:** إضافة `plan_id` اختياري في `PROJECT`، وفصل خطوات المشروع في `PROJECT_STEP` (`1:N`)، وتفاصيل مشاريع العمل البرمجية في `WORK_PROJECT_DETAILS` (`1:1` Subtype).
4. **المهام الموحدة في 3NF:** فصل الاعتماديات في `TASK_DEPENDENCY` (Self-Referencing `M:N`)، وجلسات التركيز في `FOCUS_SESSION` (`1:N` لحساب الوقت الفعلي كـ Derived)، وسجل الروتين المتكرر في `TASK_COMPLETION_LOG` (`UNIQUE(task_id, completed_date)`).

### التعديلات الجديدة على `GOAL_PLAN` و `PROJECT` و `GOAL_PROGRESS_LOG`
- **`GOAL_PLAN`**: أضيف `parent_goal_id (FK -> GOAL_PLAN.id, NULLABLE)`، `status` شمل `later` و `archived`، `tracking_mode ('milestones'|'numeric'|'habit')`، `target_value`, `current_value`, `unit`، `last_activity_at`.
- **`GOAL_PROGRESS_LOG`** *(جديد للقياسات الرقمية)*: `id (PK)`, `plan_id (FK -> GOAL_PLAN.id)`, `delta_value (NUMERIC)`, `note (TEXT)`, `logged_at (TIMESTAMPTZ)`.
- **`PROJECT`**: أضيف `plan_id (FK -> GOAL_PLAN.id, NULLABLE)` لربط المشاريع بالأهداف مباشرة.

### رسمة الـ ERD — الجروب 2

```mermaid
erDiagram
    GOAL_PLAN {
        uuid id PK
        uuid user_id FK
        uuid parent_goal_id FK
        varchar title
        varchar category
        text description
        varchar status
        varchar tracking_mode
        numeric target_value
        numeric current_value
        varchar unit
        date target_date
        timestamptz last_activity_at
        varchar color
        varchar icon
        timestamptz created_at
        timestamptz updated_at
    }

    PLAN_MILESTONE {
        uuid id PK
        uuid plan_id FK
        varchar title
        int sort_order
        boolean is_completed
        date target_date
        timestamptz completed_at
    }

    GOAL_PROGRESS_LOG {
        uuid id PK
        uuid plan_id FK
        numeric delta_value
        text note
        timestamptz logged_at
    }

    PROJECT {
        uuid id PK
        uuid user_space_id FK
        uuid plan_id FK
        varchar title
        text description
        varchar status
        uuid next_action_step_id FK
        date target_date
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }

    PROJECT_STEP {
        uuid id PK
        uuid project_id FK
        varchar title
        int sort_order
        boolean is_completed
        timestamptz completed_at
    }

    WORK_PROJECT_DETAILS {
        uuid project_id PK, FK
        text repository_url
        text dev_url
        text api_url
        varchar branch
        varchar run_command
        boolean requires_vpn
        text setup_notes
    }

    TASK {
        uuid id PK
        uuid user_space_id FK
        uuid project_id FK
        uuid plan_id FK
        uuid milestone_id FK
        varchar title
        text description
        varchar status
        varchar priority
        varchar commitment
        varchar cognitive_load
        varchar first_tiny_step
        boolean is_pinned_radar
        date snoozed_until
        varchar source_type
        date due_date
        time scheduled_time
        timestamptz deadline_at
        int estimated_minutes
        boolean is_recurring
        varchar recurrence_rule
        varchar waiting_for_person
        text waiting_reason
        uuid assigned_to_user_id FK
        uuid completed_by_user_id FK
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }

    TASK_DEPENDENCY {
        uuid task_id PK, FK
        uuid depends_on_task_id PK, FK
    }

    FOCUS_SESSION {
        uuid id PK
        uuid task_id FK
        uuid user_id FK
        timestamptz started_at
        timestamptz ended_at
        numeric duration_minutes
        text interruption_reason
        varchar operation_id UK
    }

    TASK_COMPLETION_LOG {
        uuid id PK
        uuid task_id FK
        date completed_date
        timestamptz completed_at
    }

    USER ||--o{ GOAL_PLAN : "owns"
    GOAL_PLAN |o--o{ GOAL_PLAN : "parent_of (0..1:N)"
    GOAL_PLAN ||--o{ PLAN_MILESTONE : "has_milestones"
    GOAL_PLAN ||--o{ GOAL_PROGRESS_LOG : "logs_numeric_progress"

    USER_SPACE ||--o{ PROJECT : "contains"
    GOAL_PLAN |o--o{ PROJECT : "has_projects"
    PROJECT ||--o{ PROJECT_STEP : "has_steps"
    PROJECT ||--o| WORK_PROJECT_DETAILS : "work_meta (0..1)"

    USER_SPACE ||--o{ TASK : "contains"
    PROJECT |o--o{ TASK : "groups"
    GOAL_PLAN |o--o{ TASK : "linked_to"
    PLAN_MILESTONE |o--o{ TASK : "linked_to"

    TASK ||--o{ TASK_DEPENDENCY : "blocked_by"
    TASK ||--o{ TASK_DEPENDENCY : "blocks"

    TASK ||--o{ FOCUS_SESSION : "tracked_in"
    USER ||--o{ FOCUS_SESSION : "runs"

    TASK ||--o{ TASK_COMPLETION_LOG : "completed_on"
```

---

## الجروب 3: المنزل والمطبخ (`Home & Kitchen`) ✅ (معتمد)

### قرارات التصميم المطبّقة
1. **فصل الكتالوج عن الدفعات (`3NF`):** فصل **`HOUSEHOLD_ITEM`** (الصنف العام: اسم فريد داخل المساحة `UNIQUE(user_space_id, lower(name))`، تصنيف، وحدة افتراضية، حد نقص، كمية مستهدفة، سعر تقديري) عن **`INVENTORY_BATCH`** (الدفعة الفعلية: الماركة `brand`، المكان، الكمية، الصلاحية، `use_first`).
2. **تفعيل ربط الوصفات بالمخزون (70%+ Matching):** ربط `RECIPE_INGREDIENT` اختيارياً بـ `household_item_id` مع `is_essential` (مع إبقاء `name` نصياً لعدم تعطيل إضافة مكونات نادرة).
3. **الجاهزية لمساحة الماليات مستقبلاً:** إضافة `estimated_unit_price` في `HOUSEHOLD_ITEM` و `total_cost` في `STOCK_RECEIPT`.
4. **الجاهزية للمشاركة الأسرية:** ربط الكيانات الرئيسية بـ `user_space_id` + تتبع `performed_by_user_id` و `received_by_user_id`.

### رسمة الـ ERD — الجروب 3

```mermaid
erDiagram
    HOUSEHOLD_ITEM {
        uuid id PK
        uuid user_space_id FK
        varchar name UK
        varchar category
        varchar default_unit
        numeric low_threshold
        numeric target_quantity
        numeric estimated_unit_price
        timestamptz created_at
        timestamptz updated_at
    }

    INVENTORY_BATCH {
        uuid id PK
        uuid household_item_id FK
        varchar brand
        varchar location
        numeric quantity
        varchar unit
        varchar state
        boolean is_approximate
        numeric package_size
        varchar package_unit
        date expires_on
        boolean use_first
        text notes
        timestamptz last_counted_at
        timestamptz created_at
        timestamptz updated_at
    }

    INVENTORY_HISTORY {
        uuid id PK
        uuid inventory_batch_id FK
        uuid performed_by_user_id FK
        varchar kind
        numeric quantity_before
        numeric quantity_after
        numeric delta
        varchar unit
        text note
        timestamptz recorded_at
    }

    RECIPE {
        uuid id PK
        uuid user_space_id FK
        varchar title
        text notes
        text image_url
        text video_url
        int duration_minutes
        int servings
        boolean is_favorite
        boolean is_light
        timestamptz created_at
        timestamptz updated_at
    }

    RECIPE_MEAL_TYPE {
        uuid recipe_id PK, FK
        varchar meal_type PK
    }

    RECIPE_INGREDIENT {
        uuid id PK
        uuid recipe_id FK
        uuid household_item_id FK
        varchar name
        varchar quantity_text
        boolean is_essential
        int sort_order
    }

    RECIPE_STEP {
        uuid id PK
        uuid recipe_id FK
        int step_order
        text instruction
    }

    SHOPPING_ITEM {
        uuid id PK
        uuid user_space_id FK
        uuid household_item_id FK
        uuid source_recipe_id FK
        varchar title
        varchar category
        varchar store_context
        varchar priority
        varchar source_type
        numeric quantity_needed
        varchar unit
        varchar quantity_text
        numeric quantity_purchased
        numeric quantity_stocked
        boolean is_bought
        uuid bought_by_user_id FK
        timestamptz bought_at
        text notes
        timestamptz archived_at
        timestamptz created_at
        timestamptz updated_at
    }

    STOCK_RECEIPT {
        uuid id PK
        uuid user_space_id FK
        uuid shopping_item_id FK
        uuid inventory_batch_id FK
        uuid received_by_user_id FK
        varchar operation_id UK
        numeric quantity_added
        varchar unit
        varchar location
        date expires_on
        numeric total_cost
        timestamptz created_at
    }

    USER_SPACE ||--o{ HOUSEHOLD_ITEM : "defines_catalog"
    HOUSEHOLD_ITEM ||--o{ INVENTORY_BATCH : "has_batches"
    INVENTORY_BATCH ||--o{ INVENTORY_HISTORY : "logs_changes"
    USER |o--o{ INVENTORY_HISTORY : "performed_by"

    USER_SPACE ||--o{ RECIPE : "contains"
    RECIPE ||--o{ RECIPE_MEAL_TYPE : "tagged_as"
    RECIPE ||--o{ RECIPE_INGREDIENT : "has_ingredients"
    HOUSEHOLD_ITEM |o--o{ RECIPE_INGREDIENT : "matches_item (0..1)"
    RECIPE ||--o{ RECIPE_STEP : "has_steps"

    USER_SPACE ||--o{ SHOPPING_ITEM : "contains"
    HOUSEHOLD_ITEM |o--o{ SHOPPING_ITEM : "for_item (0..1)"
    RECIPE |o--o{ SHOPPING_ITEM : "suggested_by (0..1)"

    USER_SPACE ||--o{ STOCK_RECEIPT : "contains"
    SHOPPING_ITEM ||--o{ STOCK_RECEIPT : "stocked_via"
    INVENTORY_BATCH ||--o{ STOCK_RECEIPT : "receives"
    USER |o--o{ STOCK_RECEIPT : "received_by"
```

---

## الجروب 4: الصحة واللياقة والتغذية (`Health, Training & Nutrition`) ✅ (معتمد)

### قرارات التصميم المطبّقة
1. **خصوصية كاملة للحساب:** كل كيانات الصحة والتغذية مرتبطة بـ `user_id` مباشرة (لا تُشارك تلقائياً مع الأسرة).
2. **التبسيط الذكي (بدون `TrainingRun / Pauses / Occurrence`):**
   - دمج تشغيل الخطة وفترتها داخل `TRAINING_PLAN` (`status`, `start_date`, `end_date`) مع جدول بسيط `PLAN_SCHEDULE` (يدعم `week_number` اختياري).
   - دمج الموعد والتنفيذ في `WORKOUT_LOG` واحد مع `rescheduled_to_date` وحالة `deferred` للتأجيل + `operation_id (UNIQUE)` لمنع التكرار + `ON DELETE SET NULL` لحماية تاريخ التمارين.
3. **إضافات التصميم الجديد:** `HEALTH_SETTINGS (1:1)`، `USER_FAVORITE_EXERCISE`، `TRAINING_SESSION.is_mini_rescue`، `NUTRITION_PLAN.target_weight` و `is_archived`، وحقول وسائط التمارين الجديدة (`gif_url`, `thumbnail_url`, `media_id`, `dataset_id`)، وربط `NUTRITION_MEAL` اختيارياً بـ `RECIPE` في المطبخ بدون نسخ.

### رسمة الـ ERD — الجروب 4

```mermaid
erDiagram
    HEALTH_SETTINGS {
        uuid user_id PK, FK
        boolean voice_coach_enabled
        varchar voice_language
        boolean sound_beeps_enabled
        int default_rest_seconds
        boolean video_autoplay
        boolean video_muted
        boolean video_loop
        varchar default_view_mode
        timestamptz updated_at
    }

    EXERCISE {
        uuid id PK
        uuid user_id FK
        varchar name
        varchar arabic_name
        varchar category
        int duration_seconds
        int reps
        int rest_after_seconds
        text instructions
        text precautions
        text target_muscles
        text video_url
        text youtube_url
        varchar animation_slug
        text gif_url
        text thumbnail_url
        varchar media_id
        varchar dataset_id
        boolean is_system
        timestamptz created_at
    }

    USER_FAVORITE_EXERCISE {
        uuid user_id PK, FK
        uuid exercise_id PK, FK
    }

    TRAINING_PLAN {
        uuid id PK
        uuid user_id FK
        varchar name
        text description
        varchar status
        date start_date
        date end_date
        boolean pain_tracking
        boolean is_template
        timestamptz updated_at
    }

    TRAINING_SESSION {
        uuid id PK
        uuid plan_id FK
        varchar name
        int week_number
        boolean is_mini_rescue
        int sort_order
    }

    SESSION_EXERCISE {
        uuid id PK
        uuid session_id FK
        uuid exercise_id FK
        int sort_order
        int sets
        int reps
        int duration_seconds
        int hold_seconds
        boolean is_bilateral
        int rest_between_sets_seconds
        int rest_after_seconds
    }

    PLAN_SCHEDULE {
        uuid id PK
        uuid plan_id FK
        uuid session_id FK
        smallint day_of_week
        time scheduled_time
        int week_number
        boolean is_enabled
    }

    WORKOUT_LOG {
        uuid id PK
        uuid user_id FK
        uuid plan_id FK
        uuid session_id FK
        varchar session_name_snapshot
        date scheduled_date
        date rescheduled_to_date
        varchar status
        timestamptz completed_at
        int duration_minutes
        int exercises_completed
        int total_exercises
        smallint pre_pain_score
        smallint post_pain_score
        varchar difficulty_rating
        text notes
        varchar operation_id UK
    }

    NUTRITION_PLAN {
        uuid id PK
        uuid user_id FK
        varchar name
        text description
        varchar mode
        text free_text
        text notes
        date start_date
        date end_date
        numeric target_weight
        boolean tracking_enabled
        boolean weight_tracking_enabled
        boolean is_active
        boolean is_archived
        timestamptz updated_at
    }

    NUTRITION_MEAL {
        uuid id PK
        uuid nutrition_plan_id FK
        uuid recipe_id FK
        varchar recipe_title_snapshot
        varchar name
        text meal_text
        varchar portion
        text alternatives
        text notes
        int sort_order
    }

    NUTRITION_LOG {
        uuid id PK
        uuid nutrition_plan_id FK
        date log_date
        varchar status
        text note
    }

    WEIGHT_MEASUREMENT {
        uuid id PK
        uuid user_id FK
        uuid nutrition_plan_id FK
        date measured_date
        numeric weight_value
        varchar unit
    }

    USER ||--|| HEALTH_SETTINGS : "has (1:1)"
    USER |o--o{ EXERCISE : "creates_custom"
    USER ||--o{ USER_FAVORITE_EXERCISE : "favorites"
    EXERCISE ||--o{ USER_FAVORITE_EXERCISE : "favorited_by"

    USER ||--o{ TRAINING_PLAN : "owns"
    TRAINING_PLAN ||--o{ TRAINING_SESSION : "contains"
    TRAINING_SESSION ||--o{ SESSION_EXERCISE : "prescribes"
    EXERCISE ||--o{ SESSION_EXERCISE : "used_in"

    TRAINING_PLAN ||--o{ PLAN_SCHEDULE : "scheduled_by"
    TRAINING_SESSION ||--o{ PLAN_SCHEDULE : "assigned_to"

    USER ||--o{ WORKOUT_LOG : "logs"
    TRAINING_PLAN |o--o{ WORKOUT_LOG : "from_plan (0..1)"
    TRAINING_SESSION |o--o{ WORKOUT_LOG : "from_session (0..1)"

    USER ||--o{ NUTRITION_PLAN : "owns"
    NUTRITION_PLAN ||--o{ NUTRITION_MEAL : "defines"
    RECIPE |o--o{ NUTRITION_MEAL : "references (0..1)"
    NUTRITION_PLAN ||--o{ NUTRITION_LOG : "tracks_daily"
    USER ||--o{ WEIGHT_MEASUREMENT : "records"
    NUTRITION_PLAN |o--o{ WEIGHT_MEASUREMENT : "linked_to (0..1)"
```

---

## الجروب 5: العبادة (`Worship`) ✅ (معتمد)

### قرارات التصميم المطبّقة
1. **تحقيق 3NF الكامل في الصلاة:** إزالة `is_fard` من `PRAYER_DAILY_LOG` لأنها قيمة مشتقة من `prayer_code`، مع قيد `UNIQUE (user_id, log_date, prayer_code)`.
2. **منظومة الأوراد الموحدة (`WIRD_TARGET` + `WIRD_LOG`):** دمج الأذكار والسبحة الذكية والصدقات وأعمال الخير والصيام في نموذج واحد مرتب بأوقات اليوم (`time_slot`)، مع `min_target <= target_count` لحماية الاستمرارية في الأيام المزدحمة، و `charity_amount` اختياري مخفي افتراضياً (وجاهز لمساحة الماليات مستقبلاً).
3. **المواسم الإيمانية (`WORSHIP_SEASON`):** تفعيل أوراد وختمات رجب/شعبان/رمضان/ذي الحجة أثناء الموسم فقط دون زحمة باقي السنة.
4. **حفظ القرآن بالمراجعة المتباعدة (`QURAN_HIFZ_TRACKER` + `QURAN_LOG`):** تتبع المسارات الثلاثة (`hifz`, `revision`, `tilawah`) مع خوارزمية `Spaced Repetition` (`strength_level`, `interval_days`, `next_review_date`).
5. **الدورات والكتب وكشكول الفوائد (`LEARNING_ITEM` + `LEARNING_LOG`):** ربط `LEARNING_ITEM` بـ `user_space_id` (و `goal_plan_id` اختيارياً) ليخدم الدورات والكتب الشرعية في العبادة، وكورسات وكتب العمل في نفس الجدول بدون تكرار!

### الجداول الـ 9 والصفات الرئيسية

| الجدول | المفتاح الأساسي والروابط | أهم الصفات والقيود |
|---|---|---|
| **`WORSHIP_SETTINGS`** | `user_id` (**PK + FK → `USER.id`** CASCADE) | `prayer_city`, `prayer_latitude`, `prayer_longitude`, `calculation_method ('Egyptian')`, `quran_daily_goal_pages (>0)`, `quran_current_surah (1..114)`, `quran_current_ayah`, `quran_current_page (1..604)`, `tasbeeh_fullscreen_tap (true)`, `tasbeeh_vibrate_every (33)`, `hide_charity_amounts (true)`, `streak_freeze_count (0)`, `updated_at` |
| **`PRAYER_DAILY_LOG`** | `id` (**PK**), `user_id` (**FK** CASCADE) | `log_date`, `prayer_code ('fajr'\|'dhuhr'\|'asr'\|'maghrib'\|'isha'\|'sunnah_*'\|'duha'\|'witr'\|'qiyam'\|'taraweeh')`, `status ('in_jamaah'\|'on_time'\|'late'\|'missed')`, `completed_at`, **UNIQUE(`user_id`, `log_date`, `prayer_code`)** |
| **`WORSHIP_SEASON`** | `id` (**PK**), `user_id` (**FK** CASCADE) | `name`, `season_type ('rajab'\|'shaban'\|'ramadan'\|'dhul_hijjah'\|'custom')`, `start_date`, `end_date (CHECK >= start_date)`, `khatma_target_count (1)`, `is_active (false)`, `created_at` |
| **`WIRD_TARGET`** | `id` (**PK**), `user_id` (**FK** CASCADE), `season_id` (**FK** NULLABLE CASCADE) | `kind ('azkar_pack'\|'tasbeeh'\|'charity'\|'good_deed'\|'fasting')`, `code_or_key`, `title`, `time_slot ('fajr_morning'\|'daytime'\|'before_maghrib'\|'evening_night'\|'anytime')`, `schedule_scope ('daily'\|'friday'\|'mon_thu'\|'white_days'\|'season_only')`, `target_count (>0)`, `min_target (<= target_count)`, `sort_order`, `is_active` |
| **`WIRD_LOG`** | `id` (**PK**), `user_id` (**FK** CASCADE), `wird_id` (**FK** NULLABLE SET NULL) | `log_date`, `completed_count (>=0)`, `duration_seconds (>=0)`, `charity_amount (>0 NULLABLE)`, `note`, `operation_id` (**UNIQUE(`user_id`, `operation_id`)**), `completed_at` |
| **`QURAN_HIFZ_TRACKER`** | `id` (**PK**), `user_id` (**FK** CASCADE) | `surah_number (1..114)`, `from_ayah`, `to_ayah`, `from_page (1..604)`, `to_page (1..604 & >= from_page)`, `strength_level (1..5)`, `interval_days (>0)`, `last_reviewed_at`, `next_review_date`, `memorized_at` |
| **`QURAN_LOG`** | `id` (**PK**), `user_id` (**FK** CASCADE), `season_id` (**FK** NULLABLE SET NULL), `hifz_tracker_id` (**FK** NULLABLE SET NULL) | `log_date`, `activity_type ('hifz'\|'revision'\|'tilawah')`, `surah_number (1..114)`, `from_ayah`, `to_ayah`, `from_page`, `to_page`, `pages_count (>=0)`, `quality_rating ('solid'\|'good'\|'needs_review')`, `note`, `created_at` |
| **`LEARNING_ITEM`** | `id` (**PK**), `user_space_id` (**FK** CASCADE), `goal_plan_id` (**FK** NULLABLE SET NULL) | `item_type ('course'\|'book')`, `title`, `author_or_teacher`, `total_units (>0)`, `completed_units (<= total_units)`, `unit_label ('lesson'\|'lecture'\|'page'\|'chapter')`, `status ('active'\|'later'\|'completed'\|'archived')`, `target_daily_units`, `last_studied_at`, `created_at`, `updated_at` |
| **`LEARNING_LOG`** | `id` (**PK**), `learning_item_id` (**FK** CASCADE) | `log_date`, `units_completed (>0)`, `reflection_note`, `logged_at` |

### رسمة الـ ERD — الجروب 5

```mermaid
erDiagram
    WORSHIP_SETTINGS {
        uuid user_id PK, FK
        varchar prayer_city
        numeric prayer_latitude
        numeric prayer_longitude
        varchar calculation_method
        int quran_daily_goal_pages
        smallint quran_current_surah
        int quran_current_ayah
        int quran_current_page
        boolean tasbeeh_fullscreen_tap
        int tasbeeh_vibrate_every
        boolean hide_charity_amounts
        int streak_freeze_count
        timestamptz updated_at
    }

    PRAYER_DAILY_LOG {
        uuid id PK
        uuid user_id FK
        date log_date
        varchar prayer_code
        varchar status
        timestamptz completed_at
    }

    WORSHIP_SEASON {
        uuid id PK
        uuid user_id FK
        varchar name
        varchar season_type
        date start_date
        date end_date
        int khatma_target_count
        boolean is_active
        timestamptz created_at
    }

    WIRD_TARGET {
        uuid id PK
        uuid user_id FK
        uuid season_id FK
        varchar kind
        varchar code_or_key
        varchar title
        varchar time_slot
        varchar schedule_scope
        int target_count
        int min_target
        int sort_order
        boolean is_active
    }

    WIRD_LOG {
        uuid id PK
        uuid user_id FK
        uuid wird_id FK
        date log_date
        int completed_count
        int duration_seconds
        numeric charity_amount
        text note
        varchar operation_id UK
        timestamptz completed_at
    }

    QURAN_HIFZ_TRACKER {
        uuid id PK
        uuid user_id FK
        smallint surah_number
        int from_ayah
        int to_ayah
        int from_page
        int to_page
        smallint strength_level
        int interval_days
        timestamptz last_reviewed_at
        date next_review_date
        date memorized_at
    }

    QURAN_LOG {
        uuid id PK
        uuid user_id FK
        uuid season_id FK
        uuid hifz_tracker_id FK
        date log_date
        varchar activity_type
        smallint surah_number
        int from_ayah
        int to_ayah
        int from_page
        int to_page
        numeric pages_count
        varchar quality_rating
        text note
        timestamptz created_at
    }

    LEARNING_ITEM {
        uuid id PK
        uuid user_space_id FK
        uuid goal_plan_id FK
        varchar item_type
        varchar title
        varchar author_or_teacher
        int total_units
        int completed_units
        varchar unit_label
        varchar status
        numeric target_daily_units
        timestamptz last_studied_at
        timestamptz created_at
        timestamptz updated_at
    }

    LEARNING_LOG {
        uuid id PK
        uuid learning_item_id FK
        date log_date
        int units_completed
        text reflection_note
        timestamptz logged_at
    }

    USER ||--|| WORSHIP_SETTINGS : "has (1:1)"
    USER ||--o{ PRAYER_DAILY_LOG : "logs_prayers"

    USER ||--o{ WORSHIP_SEASON : "activates_season"
    USER ||--o{ WIRD_TARGET : "customizes_wird"
    WORSHIP_SEASON |o--o{ WIRD_TARGET : "seasonal_wird (0..1)"
    WIRD_TARGET |o--o{ WIRD_LOG : "completed_in (0..1)"
    USER ||--o{ WIRD_LOG : "logs_wird_and_charity"

    USER ||--o{ QURAN_HIFZ_TRACKER : "tracks_memorized"
    USER ||--o{ QURAN_LOG : "logs_quran"
    WORSHIP_SEASON |o--o{ QURAN_LOG : "season_khatma (0..1)"
    QURAN_HIFZ_TRACKER |o--o{ QURAN_LOG : "reviews_segment (0..1)"

    USER_SPACE ||--o{ LEARNING_ITEM : "courses_and_books"
    GOAL_PLAN |o--o{ LEARNING_ITEM : "serves_goal (0..1)"
    LEARNING_ITEM ||--o{ LEARNING_LOG : "progress_and_reflections"
```

---

## الجروب 6: التخطيط اليومي — بوصلة اليوم الذكية (`Today / Personal Day Plan`) ✅ (معتمد)

### قرارات التصميم المطبّقة
1. **Exclusive Arc (أعمدة FK حقيقية + `ON DELETE CASCADE`):** استخدام 7 أعمدة FK اختيارية (`task_id`, `training_session_id`, `wird_id`, `learning_item_id`, `quran_hifz_id`, `shopping_item_id`, `recurring_commitment_id`) مع قيد `CHECK` يضمن أن عموداً واحداً فقط `NOT NULL` + فهارس `Partial UNIQUE` لمنع تكرار نفس العنصر في نفس اليوم، لضمان **Referential Integrity 100%** في SQL.
2. **تحديثات خفيفة على الجروبات السابقة:** إضافة `show_in_today (BOOLEAN DEFAULT true)` في `USER_SPACE` (الجروب 1)، و `cognitive_load ('deep'|'medium'|'light')` + `first_tiny_step` + `is_pinned_radar (BOOLEAN DEFAULT false)` + `snoozed_until (DATE NULLABLE)` في `TASK` (الجروب 2) لدعم شريط المتابعات والصيانة ("تحت عيني / On My Radar") والتأجيل الذكي (`Snooze`).
3. **بوصلة اليوم ومضاد التشتت والهروب (Smart Compass + Overwhelm Rescue):**
   - `energy_mode ('high'|'normal'|'low_energy'|'overwhelmed_rescue')` + `rescue_activated_at` + `max_top_outcomes (1..5, DEFAULT 3)` + طقس قفلة اليوم (`highlight_win`, `shutdown_at`).
   - نوافذ الصلوات (`time_window`) + `importance ('top_3'|'window_fit'|'bonus_hidden')` + فصل نصيب اليوم (`allocated_minutes`, `micro_step_title`, `status_in_day`, `auto_rollover`) عن إغلاق المهمة الكبيرة.

### رسمة الـ ERD — الجروب 6

```mermaid
erDiagram
    DAY_PLAN {
        uuid id PK
        uuid user_id FK
        date plan_date
        int available_minutes
        time end_time
        varchar energy_mode
        timestamptz rescue_activated_at
        smallint max_top_outcomes
        text daily_note
        text highlight_win
        timestamptz shutdown_at
        timestamptz created_at
        timestamptz updated_at
    }

    DAY_PLAN_ITEM {
        uuid id PK
        uuid day_plan_id FK
        uuid task_id FK
        uuid training_session_id FK
        uuid wird_id FK
        uuid learning_item_id FK
        uuid quran_hifz_id FK
        uuid shopping_item_id FK
        uuid recurring_commitment_id FK
        int position
        varchar time_window
        time planned_start_time
        varchar importance
        int allocated_minutes
        varchar micro_step_title
        varchar status_in_day
        boolean auto_rollover
        timestamptz added_at
    }

    USER ||--o{ DAY_PLAN : "plans_day"
    DAY_PLAN ||--o{ DAY_PLAN_ITEM : "contains"
    TASK |o--o{ DAY_PLAN_ITEM : "scheduled_in (0..1)"
    TRAINING_SESSION |o--o{ DAY_PLAN_ITEM : "scheduled_in (0..1)"
    WIRD_TARGET |o--o{ DAY_PLAN_ITEM : "scheduled_in (0..1)"
    LEARNING_ITEM |o--o{ DAY_PLAN_ITEM : "scheduled_in (0..1)"
    QURAN_HIFZ_TRACKER |o--o{ DAY_PLAN_ITEM : "scheduled_in (0..1)"
    SHOPPING_ITEM |o--o{ DAY_PLAN_ITEM : "scheduled_in (0..1)"
    RECURRING_COMMITMENT |o--o{ DAY_PLAN_ITEM : "reminds_in_today (0..1)"
```

---

## الجروب 7: المشاركة والصلاحيات (`Sharing & Permissions`) ✅ (معتمد)

### قرارات التصميم المطبّقة
1. **تحقيق 3NF الكامل (`invited_by_user_id`):** استبدال `owner_user_id` بـ `invited_by_user_id (FK -> USER.id CASCADE)` لعدم تكرار ملكية المورد الموجودة أصلاً في جدوله، مع قيد `CHECK (invited_by_user_id IS DISTINCT FROM shared_with_user_id)`.
2. **الدعوة بالإيميل قبل إنشاء الحساب + أمان التوثيق:** جعل `shared_with_user_id` اختيارياً (`NULLABLE`) وإضافة `invited_email (VARCHAR NULLABLE)` مع قيد `CHECK (shared_with_user_id IS NOT NULL OR invited_email IS NOT NULL)`. **قاعدة أمان:** ربط الدعوة بحساب المستخدم الجديد تلقائياً يشترط توثيق البريد الإلكتروني أولاً (`USER.email_verified_at IS NOT NULL`).
3. **دورة حياة الدعوة الكاملة:** `status ('pending' | 'accepted' | 'declined' | 'revoked' DEFAULT 'pending')`.
4. **تقسيم الصلاحيات على مستوى القسم (`section_scope`):**
   - القيم: `('all' | 'kitchen_inventory' | 'shopping' | 'recipes' | 'home_tasks' DEFAULT 'all')`.
   - قيد منطقي: `CHECK (user_space_id IS NOT NULL OR section_scope = 'all')`.
   - فهرس `Partial UNIQUE` لمشاركة المساحة يشمل `(user_space_id, shared_with_user_id, section_scope)` لدعم صلاحيات مختلفة لكل قسم مع نفس الشخص.
5. **تتبع الفاعل في العناصر المشتركة (Actor Tracking):**
   - أُضيف في **`TASK`** (الجروب 2): `assigned_to_user_id` و `completed_by_user_id` (`FK -> USER.id NULLABLE ON DELETE SET NULL`).
   - أُضيف في **`SHOPPING_ITEM`** (الجروب 3): `bought_by_user_id` (`FK -> USER.id NULLABLE ON DELETE SET NULL`).
6. **حارس الخصوصية (Privacy Guard — قاعدة عمل إلزامية في الباك اند):**
   - يُمنع إنشاء مشاركة لـ `user_space_id` من نوع `health` أو `worship` أو `finance` (المرتب والمدخرات شخصية 100% افتراضياً).
   - تظل خطة اليوم (`DAY_PLAN` و `DAY_PLAN_ITEM`) شخصية 100% ولا تُشارك أبداً.
7. **إشعارات التعاون الذكية المحفوظة للـ Offline (`COLLAB_NOTIFICATION`):**
   - فصل الإشعارات الدائمة عن البث اللحظي (`Realtime Broadcast`) لضمان وصول الإشعارات المهمة والملخصات حتى لو كان الشريك غير متصل (`Offline`).
   - تصنيف 3 مستويات: **`urgent`** (يحتاج إجراء/دعوة/نفاد/عاجل — يُحفظ 30 يوماً)، **`milestone`** (إنجازات/شراء/قبول — يُحفظ 14 يوماً)، **`ambient`** (نشاط روتيني صامت — يُحفظ 24 ساعة ويُنظف تلقائياً بدون إزعاج `Toast`).
   - عمود `group_key` يدعم التجميع الذكي (`Coalescing`) للأحداث المتتالية خلال 5 دقائق (مثل شراء 5 أصناف في رسالة واحدة).

### رسمة الـ ERD — الجروب 7

```mermaid
erDiagram
    SHARE_GRANT {
        uuid id PK
        uuid invited_by_user_id FK
        uuid shared_with_user_id FK
        varchar invited_email
        uuid user_space_id FK
        uuid task_id FK
        uuid project_id FK
        uuid goal_plan_id FK
        varchar section_scope
        varchar permission
        varchar status
        timestamptz invited_at
        timestamptz responded_at
        timestamptz revoked_at
    }

    COLLAB_NOTIFICATION {
        uuid id PK
        uuid recipient_user_id FK
        uuid actor_user_id FK
        uuid room_owner_id FK
        varchar event_kind
        varchar tier
        varchar entity_type
        text entity_id
        varchar group_key
        varchar title
        text detail
        jsonb payload
        boolean is_read
        boolean is_pinned
        timestamptz created_at
        timestamptz expires_at
    }

    USER ||--o{ SHARE_GRANT : "sends_invite"
    USER |o--o{ SHARE_GRANT : "receives_invite (0..1)"
    USER_SPACE |o--o{ SHARE_GRANT : "shared_space (0..1)"
    TASK |o--o{ SHARE_GRANT : "shared_task (0..1)"
    PROJECT |o--o{ SHARE_GRANT : "shared_project (0..1)"
    GOAL_PLAN |o--o{ SHARE_GRANT : "shared_goal (0..1)"

    USER ||--o{ COLLAB_NOTIFICATION : "receives_notification"
    USER |o--o{ COLLAB_NOTIFICATION : "triggers_notification"
    USER ||--o{ COLLAB_NOTIFICATION : "scopes_room"
```

---

## الجروب 8: الماليات والميزانية والادخار (`Finance, Budgeting & Savings`) ✅ (معتمد)

### قرارات التصميم المطبّقة
1. **المساحة السادسة (`SPACE.code = 'finance'`) بخصوصية كاملة:** كل الجداول مرتبطة بـ `user_id` مباشرة ومشمولة في حارس الخصوصية (`SHARE_GRANT`).
2. **الدورة المالية حسب يوم القبض + `Safe-to-Spend`:** `month_start_day (1..28)` في `FINANCE_SETTINGS` + عزل حسابات الادخار (`is_included_in_spendable = false`) في `FINANCE_ACCOUNT` عشان فلوس التوفير متتصرفش بالغلط.
3. **أظرف الميزانية ورادار سرعة الصرف + كاشف الشراء الاندفاعي:** `CATEGORY_BUDGET` (`UNIQUE(user_id, category_id, cycle_start_date)`) + `is_impulse_spend` في `FINANCE_TRANSACTION`.
4. **صفر إدخال مزدوج مع باقي المساحات:**
   - ربط `SAVINGS_VAULT.goal_plan_id` بـ `GOAL_PLAN` (الجروب 2 — مثل هدف شراء العربية).
   - ربط `FINANCE_TRANSACTION.stock_receipt_id (UNIQUE)` بـ `STOCK_RECEIPT` (الجروب 3) و `wird_log_id (UNIQUE)` بـ `WIRD_LOG` (الجروب 5).
   - ربط `RECURRING_COMMITMENT` بـ `DAY_PLAN_ITEM.recurring_commitment_id` (الجروب 6) للتذكير بالفواتير والأقساط يوم استحقاقها.

### الجداول الـ 7 والصفات الرئيسية

| الجدول | المفتاح الأساسي والروابط | أهم الصفات والقيود |
|---|---|---|
| **`FINANCE_SETTINGS`** | `user_id` (**PK + FK → `USER.id`** CASCADE) | `default_currency ('EGP')`, `month_start_day (1..28, DEFAULT 1)`, `target_savings_rate_pct (0..100, DEFAULT 20)`, `hide_balances_by_default (false)`, `updated_at` |
| **`FINANCE_ACCOUNT`** | `id` (**PK**), `user_id` (**FK** CASCADE) | `name`, `account_type ('bank'\|'cash'\|'ewallet'\|'savings_only'\|'credit')`, `currency ('EGP')`, `opening_balance (0)`, `is_included_in_spendable (true)`, `is_archived (false)`, `created_at` |
| **`FINANCE_CATEGORY`** | `id` (**PK**), `user_id` (**FK** NULLABLE CASCADE) | `name_ar`, `name_en`, `kind ('income'\|'expense')`, `group_type ('income'\|'needs_fixed'\|'wants_flexible'\|'savings_giving')`, `icon`, `color`, `is_system (false)`, `is_archived (false)` |
| **`CATEGORY_BUDGET`** | `id` (**PK**), `user_id` (**FK** CASCADE), `category_id` (**FK** CASCADE) | `cycle_start_date`, `limit_amount (>=0)`, `alert_threshold_pct (1..100, DEFAULT 80)`, **UNIQUE(`user_id`, `category_id`, `cycle_start_date`)** |
| **`SAVINGS_VAULT`** | `id` (**PK**), `user_id` (**FK** CASCADE), `goal_plan_id` (**FK** NULLABLE SET NULL), `linked_account_id` (**FK** NULLABLE SET NULL) | `title`, `target_amount (>0)`, `monthly_contribution_target (>=0 NULLABLE)`, `target_date`, `status ('active'\|'completed'\|'archived')`, `created_at`, `updated_at` |
| **`RECURRING_COMMITMENT`** | `id` (**PK**), `user_id` (**FK** CASCADE), `category_id` (**FK** RESTRICT), `default_account_id` (**FK** NULLABLE SET NULL), `vault_id` (**FK** NULLABLE SET NULL) | `kind ('salary_income'\|'fixed_bill'\|'installment_or_gameya'\|'auto_saving')`, `title`, `amount (>0)`, `frequency ('weekly'\|'monthly'\|'yearly')`, `due_day (1..31)`, `next_due_date`, `auto_remind_in_today (true)`, `is_active (true)` |
| **`FINANCE_TRANSACTION`** | `id` (**PK**), `user_id` (**FK** CASCADE), `account_id` (**FK** RESTRICT), `to_account_id` (**FK** NULLABLE RESTRICT), `category_id` (**FK** NULLABLE SET NULL), `vault_id` (**FK** NULLABLE SET NULL), `stock_receipt_id` (**FK** NULLABLE SET NULL UK), `wird_log_id` (**FK** NULLABLE SET NULL UK), `recurring_commitment_id` (**FK** NULLABLE SET NULL) | `tx_type ('income'\|'expense'\|'transfer'\|'vault_deposit'\|'vault_withdraw')`, `amount (>0)`, `tx_date`, `title_or_merchant`, `note`, `is_impulse_spend (false)`, `operation_id` (**UNIQUE(`user_id`, `operation_id`)**), `CHECK (account_id IS DISTINCT FROM to_account_id)`, `created_at` |

### رسمة الـ ERD — الجروب 8

```mermaid
erDiagram
    FINANCE_SETTINGS {
        uuid user_id PK, FK
        varchar default_currency
        smallint month_start_day
        numeric target_savings_rate_pct
        boolean hide_balances_by_default
        timestamptz updated_at
    }

    FINANCE_ACCOUNT {
        uuid id PK
        uuid user_id FK
        varchar name
        varchar account_type
        varchar currency
        numeric opening_balance
        boolean is_included_in_spendable
        boolean is_archived
        timestamptz created_at
    }

    FINANCE_CATEGORY {
        uuid id PK
        uuid user_id FK
        varchar name_ar
        varchar name_en
        varchar kind
        varchar group_type
        varchar icon
        varchar color
        boolean is_system
        boolean is_archived
    }

    CATEGORY_BUDGET {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        date cycle_start_date
        numeric limit_amount
        smallint alert_threshold_pct
    }

    SAVINGS_VAULT {
        uuid id PK
        uuid user_id FK
        uuid goal_plan_id FK
        uuid linked_account_id FK
        varchar title
        numeric target_amount
        numeric monthly_contribution_target
        date target_date
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }

    RECURRING_COMMITMENT {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        uuid default_account_id FK
        uuid vault_id FK
        varchar kind
        varchar title
        numeric amount
        varchar frequency
        smallint due_day
        date next_due_date
        boolean auto_remind_in_today
        boolean is_active
    }

    FINANCE_TRANSACTION {
        uuid id PK
        uuid user_id FK
        uuid account_id FK
        uuid to_account_id FK
        uuid category_id FK
        uuid vault_id FK
        uuid stock_receipt_id FK, UK
        uuid wird_log_id FK, UK
        uuid recurring_commitment_id FK
        varchar tx_type
        numeric amount
        date tx_date
        varchar title_or_merchant
        text note
        boolean is_impulse_spend
        varchar operation_id UK
        timestamptz created_at
    }

    USER ||--|| FINANCE_SETTINGS : "has (1:1)"
    USER ||--o{ FINANCE_ACCOUNT : "owns_wallets"
    USER |o--o{ FINANCE_CATEGORY : "custom_or_system"
    USER ||--o{ CATEGORY_BUDGET : "sets_limits"
    FINANCE_CATEGORY ||--o{ CATEGORY_BUDGET : "capped_by"

    USER ||--o{ SAVINGS_VAULT : "saves_in"
    GOAL_PLAN |o--o{ SAVINGS_VAULT : "funds_goal (0..1)"
    FINANCE_ACCOUNT |o--o{ SAVINGS_VAULT : "held_in (0..1)"

    USER ||--o{ RECURRING_COMMITMENT : "schedules"
    FINANCE_CATEGORY ||--o{ RECURRING_COMMITMENT : "categorized_as"
    FINANCE_ACCOUNT |o--o{ RECURRING_COMMITMENT : "default_wallet (0..1)"
    SAVINGS_VAULT |o--o{ RECURRING_COMMITMENT : "auto_funds (0..1)"

    USER ||--o{ FINANCE_TRANSACTION : "records"
    FINANCE_ACCOUNT ||--o{ FINANCE_TRANSACTION : "from_account"
    FINANCE_ACCOUNT |o--o{ FINANCE_TRANSACTION : "transfer_to (0..1)"
    FINANCE_CATEGORY |o--o{ FINANCE_TRANSACTION : "classified_as (0..1)"
    SAVINGS_VAULT |o--o{ FINANCE_TRANSACTION : "moves_vault (0..1)"
    STOCK_RECEIPT |o--o| FINANCE_TRANSACTION : "auto_kitchen_expense (0..1)"
    WIRD_LOG |o--o| FINANCE_TRANSACTION : "auto_charity_expense (0..1)"
    RECURRING_COMMITMENT |o--o{ FINANCE_TRANSACTION : "fulfilled_by (0..1)"
```

---

## الملخص المعماري الشامل (Master Architecture Summary) 🏆

تم اكتمال تصميم قاعدة البيانات الكاملة لمشروع **Routine App (LifeOS)** بـ **56 جدولاً منظماً في `3NF`** موزعة على **8 جروبات متكاملة** (+ طبقة التقدم والإحصائيات `Progress` كطبقة استعلامات مشتقة بدون جداول تخزين).

### 1. إحصائيات الجداول حسب كل جروب

| # | الجروب | عدد الجداول | الجداول المعتمدة | الخصوصية والمشاركة |
|---|---|---|---|---|
| **1** | الهوية والحساب والثيمات والمساحات | **5** | `USER`, `THEME`, `USER_SETTINGS`, `SPACE` (6 مساحات), `USER_SPACE` | أساس الملكية (`USER` + `USER_SPACE`) |
| **2** | المهام والمشاريع والخطط والأهداف | **10** | `GOAL_PLAN`, `PLAN_MILESTONE`, `GOAL_PROGRESS_LOG`, `PROJECT`, `PROJECT_STEP`, `WORK_PROJECT_DETAILS`, `TASK`, `TASK_DEPENDENCY`, `FOCUS_SESSION`, `TASK_COMPLETION_LOG` | قابلة للمشاركة (مهمة / مشروع / هدف) |
| **3** | المنزل والمطبخ | **9** | `HOUSEHOLD_ITEM`, `INVENTORY_BATCH`, `INVENTORY_HISTORY`, `RECIPE`, `RECIPE_MEAL_TYPE`, `RECIPE_INGREDIENT`, `RECIPE_STEP`, `SHOPPING_ITEM`, `STOCK_RECEIPT` | قابلة للمشاركة كمساحة أو أقسام عبر `user_space_id` |
| **4** | الصحة واللياقة والتغذية | **12** | `HEALTH_SETTINGS`, `EXERCISE`, `USER_FAVORITE_EXERCISE`, `TRAINING_PLAN`, `TRAINING_SESSION`, `SESSION_EXERCISE`, `PLAN_SCHEDULE`, `WORKOUT_LOG`, `NUTRITION_PLAN`, `NUTRITION_MEAL`, `NUTRITION_LOG`, `WEIGHT_MEASUREMENT` | **شخصي 100%** (`user_id` فقط) |
| **5** | العبادة والمواسم والدورات | **9** | `WORSHIP_SETTINGS`, `PRAYER_DAILY_LOG`, `WORSHIP_SEASON`, `WIRD_TARGET`, `WIRD_LOG`, `QURAN_HIFZ_TRACKER`, `QURAN_LOG`, `LEARNING_ITEM`, `LEARNING_LOG` | **شخصي 100%** (و `LEARNING_ITEM` يخدم كل المساحات عبر `user_space_id`) |
| **6** | التخطيط اليومي — بوصلة اليوم | **2** | `DAY_PLAN`, `DAY_PLAN_ITEM` | **شخصي 100%** (يربط العناصر بـ Exclusive Arc بدون نسخ) |
| **7** | المشاركة والصلاحيات | **2** | `SHARE_GRANT`, `COLLAB_NOTIFICATION` | يدير الدعوات والصلاحيات (`view`/`edit`) وإشعارات التعاون الذكية للـ Offline |
| **8** | الماليات والميزانية والادخار | **7** | `FINANCE_SETTINGS`, `FINANCE_ACCOUNT`, `FINANCE_CATEGORY`, `CATEGORY_BUDGET`, `SAVINGS_VAULT`, `RECURRING_COMMITMENT`, `FINANCE_TRANSACTION` | **شخصي 100%** (`user_id` فقط، ومربوط تلقائياً بالأهداف والمطبخ والصدقات واليوم) |
| — | **الإجمالي الكلي** | **56 جدول** | *(+ طبقة `Progress` مشتقة = 0 جداول)* | جاهز للتنفيذ بـ **PostgreSQL / SQL Server + .NET EF Core** |

---

### 2. خريطة الربط الكلية بين الـ 8 جروبات

```mermaid
flowchart TD
    G1["جروب 1: الهوية والثيمات والمساحات (5 جداول)<br/>USER · THEME · USER_SETTINGS · SPACE · USER_SPACE"]

    G2["جروب 2: المهام والمشاريع والأهداف (10 جداول)<br/>GOAL_PLAN · PROJECT · TASK · FOCUS_SESSION"]
    G3["جروب 3: المنزل والمطبخ (9 جداول)<br/>HOUSEHOLD_ITEM · INVENTORY_BATCH · RECIPE · SHOPPING · STOCK_RECEIPT"]
    G4["جروب 4: الصحة والتغذية (12 جدول)<br/>EXERCISE · TRAINING_PLAN · WORKOUT_LOG · NUTRITION_PLAN · WEIGHT"]
    G5["جروب 5: العبادة والمواسم والدورات (9 جداول)<br/>PRAYER · WORSHIP_SEASON · WIRD · QURAN_HIFZ · LEARNING"]
    G8["جروب 8: الماليات والميزانية والادخار (7 جداول)<br/>ACCOUNT · CATEGORY · BUDGET · SAVINGS_VAULT · RECURRING · TX"]

    G6["جروب 6: بوصلة اليوم (2 جدول)<br/>DAY_PLAN · DAY_PLAN_ITEM (Exclusive Arc)"]
    G7["جروب 7: المشاركة والإشعارات (2 جدول)<br/>SHARE_GRANT · COLLAB_NOTIFICATION"]

    G1 -->|"user_id & user_space_id"| G2
    G1 -->|"user_space_id"| G3
    G1 -->|"user_id فقط (خاص)"| G4
    G1 -->|"user_id & user_space_id"| G5
    G1 -->|"user_id فقط (خاص)"| G8
    G1 -->|"user_id فقط (خاص)"| G6
    G1 -->|"invited_by / shared_with"| G7

    G3 -.->|"NUTRITION_MEAL.recipe_id"| G4
    G2 -.->|"LEARNING_ITEM.goal_plan_id"| G5

    G2 -.->|"SAVINGS_VAULT.goal_plan_id"| G8
    G3 -.->|"STOCK_RECEIPT → TX (1:1)"| G8
    G5 -.->|"WIRD_LOG → TX (1:1)"| G8

    G2 -.->|"task_id"| G6
    G3 -.->|"shopping_item_id"| G6
    G4 -.->|"training_session_id"| G6
    G5 -.->|"wird · learning · quran_hifz"| G6
    G8 -.->|"recurring_commitment_id"| G6

    G7 -.->|"user_space_id (home/work)"| G1
    G7 -.->|"task · project · goal"| G2
    G7 -.->|"عبر user_space_id + section_scope"| G3
```

---

### 3. أهم أنماط قواعد البيانات (DB Design Patterns) المطبّقة في هذا المشروع
- **Shared Primary Key (`1:1`):** `USER_SETTINGS`, `HEALTH_SETTINGS`, `WORSHIP_SETTINGS`, `FINANCE_SETTINGS`, `WORK_PROJECT_DETAILS`.
- **Composite → Simple + Derived Attributes:** تقسيم `first_name` + `last_name`، وحساب `actual_minutes` و `is_fard` و `Safe-to-Spend` و `Progress` كقيم مشتقة.
- **Lookup + Nullable Override Pattern:** `THEME` + `USER_SETTINGS.primary_theme_id` + `USER_SPACE.override_theme_id`.
- **Self-Referencing (`1:N` Hierarchy & `M:N` Graph):** `GOAL_PLAN.parent_goal_id` و `TASK_DEPENDENCY`.
- **Catalog vs. Physical Batch (`3NF`):** `HOUSEHOLD_ITEM` vs `INVENTORY_BATCH`.
- **Exclusive Arc with Referential Integrity:** `DAY_PLAN_ITEM` (7 مراجع) و `SHARE_GRANT` (4 مراجع) بـ FKs حقيقية + `ON DELETE CASCADE` + `CHECK` + `Partial UNIQUE`.
- **Zero-Duplicate Cross-Domain Integration (`1:1` Optional FK + UNIQUE):** `FINANCE_TRANSACTION.stock_receipt_id` و `wird_log_id` للربط التلقائي مع المطبخ والصدقات بدون إدخال مزدوج.
- **Idempotency & History Protection:** `operation_id (UNIQUE)` في `FOCUS_SESSION`, `STOCK_RECEIPT`, `WORKOUT_LOG`, `WIRD_LOG`, `FINANCE_TRANSACTION`، وحفظ التاريخ بـ `ON DELETE SET NULL` و `*_snapshot`.
