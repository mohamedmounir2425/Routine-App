import type { SyncConflict } from '../../db/database';

export type ConflictKind =
  | 'edit_vs_edit'
  | 'local_edit_vs_remote_deleted'
  | 'local_deleted_vs_remote_edit';

export type ConflictEntityCategory =
  | 'work'
  | 'settings'
  | 'plans'
  | 'home'
  | 'finance'
  | 'worship'
  | 'health'
  | 'other';

export interface ConflictFieldDiff {
  key: string;
  label: string;
  localValue: string;
  remoteValue: string;
  isChanged: boolean;
}

export interface ConflictAnalysis {
  entityLabel: string;
  entityCategory: ConflictEntityCategory;
  title: string;
  kind: ConflictKind;
  changedFields: ConflictFieldDiff[];
  unchangedFields: ConflictFieldDiff[];
  previewFields: Array<{ key: string; label: string; value: string }>;
  localUpdatedAt: string | null;
  remoteUpdatedAt: string | null;
  newerSide: 'local' | 'remote' | 'equal' | 'unknown';
  summaryAr: string;
}

export interface ConflictAnalyzeOptions {
  currentUserId?: string;
  userNames?: Record<string, string>;
}

const IGNORED_KEYS = new Set([
  'id',
  'user_id',
  'client_data_version',
  'created_at',
  'updated_at',
  'board_order',
  'sort_order',
  'completed_by_user_id',
  'space_id',
  'source_type',
  'source_id',
]);

const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ENTITY_META: Record<
  string,
  { label: string; category: ConflictEntityCategory }
> = {
  life_tasks: { label: 'مهمة', category: 'work' },
  projects: { label: 'قائمة / مشروع', category: 'work' },
  workstreams: { label: 'مساحة عمل', category: 'work' },
  work_folders: { label: 'مجلد', category: 'work' },
  calendar_view_configs: { label: 'إعدادات التقويم', category: 'work' },
  gantt_view_configs: { label: 'إعدادات المخطط الزمني', category: 'work' },
  profiles: { label: 'إعدادات الحساب والمظهر', category: 'settings' },
  day_plans: { label: 'خطة اليوم', category: 'plans' },
  plans: { label: 'خطة / هدف', category: 'plans' },
  plan_milestones: { label: 'محطة في خطة', category: 'plans' },
  learning_items: { label: 'عنصر تعلّم', category: 'plans' },
  learning_logs: { label: 'سجل تعلّم', category: 'plans' },
  recipes: { label: 'وصفة', category: 'home' },
  household_items: { label: 'صنف منزلي', category: 'home' },
  inventory_items: { label: 'عنصر مخزون', category: 'home' },
  shopping_items: { label: 'عنصر تسوّق', category: 'home' },
  stock_receipts: { label: 'إيصال مخزون', category: 'home' },
  share_grants: { label: 'صلاحية مشاركة', category: 'home' },
  finance_profiles: { label: 'الإعدادات المالية', category: 'finance' },
  finance_commitments: { label: 'التزام مالي', category: 'finance' },
  finance_vaults: { label: 'خزنة ادخار', category: 'finance' },
  finance_wishlist: { label: 'قائمة أمنيات', category: 'finance' },
  finance_transactions: { label: 'معاملة مالية', category: 'finance' },
  worship_settings: { label: 'إعدادات العبادة', category: 'worship' },
  prayer_daily_logs: { label: 'سجل الصلاة', category: 'worship' },
  worship_seasons: { label: 'موسم عبادة', category: 'worship' },
  wird_targets: { label: 'هدف ورد', category: 'worship' },
  wird_logs: { label: 'سجل ورد', category: 'worship' },
  quran_hifz_tracker: { label: 'تتبّع الحفظ', category: 'worship' },
  quran_logs: { label: 'سجل القرآن', category: 'worship' },
  azkar_logs: { label: 'سجل الأذكار', category: 'worship' },
  health_records: { label: 'سجل صحي', category: 'health' },
  workout_logs: { label: 'سجل تمرين', category: 'health' },
  custom_routines: { label: 'روتين مخصص', category: 'health' },
  weekly_schedule: { label: 'الجدول الأسبوعي', category: 'health' },
  workout_schedules: { label: 'موعد تمرين', category: 'health' },
};

export const FIELD_LABELS: Record<string, string> = {
  // Common & Work
  title: 'العنوان',
  name: 'الاسم',
  description: 'التفاصيل',
  status: 'الحالة',
  priority: 'الأولوية',
  due_date: 'تاريخ الاستحقاق',
  start_date: 'تاريخ البداية',
  scheduled_time: 'الوقت',
  deadline_at: 'موعد التسليم',
  estimated_minutes: 'المدة المقدرة',
  actual_minutes: 'وقت التركيز',
  is_completed: 'مكتملة',
  completed_at: 'وقت الإكمال',
  steps: 'الخطوات',
  subtasks: 'المهام الفرعية',
  checklists: 'قوائم التحقق',
  attachments: 'المرفقات',
  assignees: 'المسؤولون',
  tags: 'الوسوم',
  focus_sessions: 'جلسات التركيز',
  recurring_completion_dates: 'أيام الإنجاز',
  essential_task_ids: 'أساسيات اليوم',
  depends_on_task_ids: 'المهام المعتمدة عليها',
  workstream_id: 'مساحة العمل',
  folder_id: 'المجلد',
  project_id: 'القائمة / المشروع',
  space_id: 'القسم',
  board_order: 'ترتيب اللوحة',
  sort_order: 'الترتيب',
  is_archived: 'مؤرشفة',
  is_private: 'خاصة',
  is_favorite: 'مفضلة',
  is_all_day: 'طوال اليوم',
  start_at: 'وقت البدء',
  end_at: 'وقت الانتهاء',
  assigned_user_id: 'المسؤول',
  completed_by_user_id: 'أُنجزت بواسطة',
  waiting_context: 'سبب الانتظار',
  include_children: 'تضمين التوابع',
  target_title: 'اسم العنصر المشارك',
  color: 'اللون',
  icon: 'الأيقونة',
  engagement_type: 'نوع المساحة',
  hourly_rate: 'السعر بالساعة',
  weekly_target_hours: 'الهدف الأسبوعي (ساعات)',
  date: 'اليوم',
  available_minutes: 'الوقت المتاح',
  end_time: 'نهاية اليوم',

  // Profile & Settings
  user_name: 'الاسم',
  theme: 'المظهر (فاتح / داكن)',
  today_preferences: 'تفضيلات اليوم',
  enabled_spaces: 'المساحات الظاهرة',
  voice_language: 'لغة الصوت',
  voice_coach_enabled: 'المدرب الصوتي',
  sound_beeps_enabled: 'الأصوات والتنبيهات',
  reminder_enabled: 'التذكير اليومي',
  reminder_time: 'وقت التذكير',
  reminder_days: 'أيام التذكير',
  active_plan_type: 'خطة التمارين',
  current_week_number: 'الأسبوع الحالي',
  current_level_number: 'المستوى الحالي',
  work_break_reminder_enabled: 'تذكير الاستراحة',
  work_break_interval_minutes: 'فاصل الاستراحة (دقيقة)',

  // Home
  location: 'المكان',
  quantity: 'الكمية',
  unit: 'الوحدة',
  state: 'الحالة',
  expires_on: 'الصلاحية',
  use_first: 'استخدم أولاً',
  approximate: 'كمية تقريبية',
  history: 'سجل التغييرات',
  last_counted_at: 'آخر جرد',
  package_size: 'حجم العبوة',
  package_unit: 'وحدة العبوة',
  low_threshold: 'حد النقص',
  category: 'التصنيف',
  meal_types: 'الوجبات',
  ingredients: 'المكونات',
  notes: 'ملاحظات',
  image_url: 'الصورة',
  video_url: 'الفيديو',
  duration_minutes: 'المدة',
  servings: 'الأفراد',
  is_light: 'خفيفة',

  // Finance
  monthly_income: 'الدخل الشهري',
  payday_day: 'يوم القبض',
  currency: 'العملة',
  amount: 'المبلغ',
  due_day: 'يوم الاستحقاق',
  category_id: 'التصنيف',
  cycle_key: 'الدورة المالية',
  estimated_price: 'السعر المتوقع',
  current_amount: 'المبلغ الحالي',
  target_amount: 'الهدف',
  monthly_target: 'الحصة الشهرية',
  payment_method: 'طريقة الدفع',
  custom_categories: 'التصنيفات المخصصة',
  is_impulse: 'شراء اندفاعي',
};

const PREVIEW_KEY_PRIORITY = [
  'status',
  'priority',
  'due_date',
  'start_date',
  'description',
  'tags',
  'subtasks',
  'theme',
  'amount',
  'notes',
];

const VALUE_WORDS: Record<string, string> = {
  high: 'عالية',
  medium: 'متوسطة',
  low: 'منخفضة',
  TODO: 'لم تبدأ',
  IN_PROGRESS: 'قيد التنفيذ',
  WAITING: 'في الانتظار',
  IN_REVIEW: 'قيد المراجعة',
  DONE: 'مكتملة',
  active: 'نشطة',
  paused: 'متوقفة',
  completed: 'مكتملة',
  backlog: 'مؤجلة',
  in_progress: 'قيد التنفيذ',
  waiting: 'في الانتظار',
};

const THEME_WORDS: Record<string, string> = {
  dark: 'داكن',
  light: 'فاتح',
};

const ENUM_VALUE_KEYS = new Set(['status', 'priority', 'state']);

function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value) && value.length === 0) return true;
  if (typeof value === 'object') {
    const vals = Object.values(value as Record<string, unknown>);
    return vals.length === 0 || vals.every((v) => isEmptyValue(v));
  }
  return false;
}

function canonicalizeValue(key: string, value: unknown): unknown {
  if (isEmptyValue(value)) return null;
  if (key === 'attachments' && Array.isArray(value)) {
    return value
      .map((item) => {
        if (!item || typeof item !== 'object') return canonicalizeValue('', item);
        const rec = item as Record<string, unknown>;
        return {
          id: String(rec.id ?? rec.storagePath ?? ''),
          name: String(rec.name ?? rec.fileName ?? ''),
          storagePath: String(rec.storagePath ?? rec.storage_path ?? ''),
          isCover: Boolean(rec.isCover),
        };
      })
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (key === 'assignees' && Array.isArray(value)) {
    return value
      .map((item) => {
        if (!item || typeof item !== 'object') return canonicalizeValue('', item);
        const rec = item as Record<string, unknown>;
        return {
          id: String(rec.id ?? ''),
          name: String(rec.name ?? '').trim(),
        };
      })
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue('', item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort((a, b) =>
      a.localeCompare(b)
    )) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) {
        out[k] = canonicalizeValue(k, v);
      }
    }
    if (Object.values(out).every((v) => v === null)) return null;
    return out;
  }
  if (
    typeof value === 'string' &&
    /(_at|At)$/.test(key) &&
    Number.isFinite(Date.parse(value))
  ) {
    return new Date(value).toISOString();
  }
  return value;
}

export function valuesEqualForDiff(key: string, a: unknown, b: unknown): boolean {
  return (
    JSON.stringify(canonicalizeValue(key, a)) ===
    JSON.stringify(canonicalizeValue(key, b))
  );
}

function extractItemTitle(item: unknown): string {
  if (item && typeof item === 'object') {
    const rec = item as Record<string, unknown>;
    if (typeof rec.title === 'string' && rec.title.trim()) return rec.title.trim();
    if (typeof rec.name === 'string' && rec.name.trim()) return rec.name.trim();
    if (typeof rec.durationMinutes === 'number') return `${rec.durationMinutes} دقيقة`;
  }
  return 'عنصر مسجل';
}

export function formatConflictValue(
  key: string,
  value: unknown,
  options?: ConflictAnalyzeOptions
): string {
  if (isEmptyValue(value)) return 'غير محدد';
  if (typeof value === 'boolean') return value ? 'نعم' : 'لا';

  if (key === 'theme' && typeof value === 'string') {
    return THEME_WORDS[value] ?? value;
  }

  if (key === 'assigned_user_id' && typeof value === 'string') {
    if (options?.currentUserId && value === options.currentUserId) return 'أنا';
    if (options?.userNames?.[value]) return options.userNames[value];
    if (UUID_RE.test(value)) return 'مستخدم مسجل';
    return value;
  }

  if (key === 'subtasks' && Array.isArray(value)) {
    const doneCount = value.filter(
      (item) => item && typeof item === 'object' && (item as Record<string, unknown>).isCompleted === true
    ).length;
    const sample = value
      .slice(0, 3)
      .map(extractItemTitle)
      .join('، ');
    const more = value.length > 3 ? ` (+${value.length - 3})` : '';
    return `${value.length} مهام فرعية (${doneCount} مكتملة)${sample ? `: ${sample}${more}` : ''}`;
  }

  if (key === 'checklists' && Array.isArray(value)) {
    let totalItems = 0;
    let doneItems = 0;
    for (const cl of value) {
      if (cl && typeof cl === 'object') {
        const items = (cl as Record<string, unknown>).items;
        if (Array.isArray(items)) {
          totalItems += items.length;
          doneItems += items.filter(
            (i) => i && typeof i === 'object' && (i as Record<string, unknown>).isDone === true
          ).length;
        }
      }
    }
    return `${value.length} قائمة تحقق (${doneItems}/${totalItems} بنود)`;
  }

  if (key === 'attachments' && Array.isArray(value)) {
    const hasCover = value.some(
      (item) => item && typeof item === 'object' && (item as Record<string, unknown>).isCover === true
    );
    const sample = value
      .slice(0, 2)
      .map((item) => {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          if (typeof rec.fileName === 'string' && rec.fileName.trim()) return rec.fileName.trim();
          if (typeof rec.name === 'string' && rec.name.trim()) return rec.name.trim();
        }
        return 'ملف';
      })
      .join('، ');
    const more = value.length > 2 ? ` +${value.length - 2}` : '';
    const coverHint = hasCover ? ' · مع غلاف' : '';
    return `${value.length} مرفقات${sample ? `: ${sample}${more}` : ''}${coverHint}`;
  }

  if (key === 'assignees' && Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          const id = typeof rec.id === 'string' ? rec.id : '';
          if (options?.currentUserId && id === options.currentUserId) return 'أنا';
          if (typeof rec.name === 'string' && rec.name.trim()) return rec.name.trim();
        }
        return 'مسؤول';
      })
      .join('، ');
  }

  if (key === 'tags' && Array.isArray(value)) {
    return value.map((t) => `#${String(t).replace(/^#/, '')}`).join('، ');
  }

  if (Array.isArray(value)) {
    return value
      .map((item) =>
        typeof item === 'object' && item ? extractItemTitle(item) : String(item)
      )
      .join('، ');
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => !isEmptyValue(v)
    );
    if (entries.length === 0) return 'غير محدد';
    const preview = entries
      .slice(0, 6)
      .map(([k, v]) => `${humanizeFieldKey(k)}: ${formatConflictValue(k, v, options)}`)
      .join('، ');
    const more = entries.length > 6 ? ` (+${entries.length - 6})` : '';
    return `${preview}${more}`;
  }

  const str = String(value);
  if (ISO_DATETIME_RE.test(str) && Number.isFinite(Date.parse(str))) {
    return formatConflictTimestamp(str);
  }
  return ENUM_VALUE_KEYS.has(key) ? (VALUE_WORDS[str] ?? str) : str;
}

export function formatConflictTimestamp(iso: string | null): string {
  if (!iso) return 'غير متوفر';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'غير متوفر';
  try {
    return new Date(ms).toLocaleString('ar-EG', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getUpdatedAt(row: Record<string, unknown> | null): string | null {
  if (!row) return null;
  const candidate = row.updated_at ?? row.completed_at ?? row.created_at;
  return typeof candidate === 'string' && Number.isFinite(Date.parse(candidate))
    ? candidate
    : null;
}

function computeNewerSide(
  localIso: string | null,
  remoteIso: string | null
): 'local' | 'remote' | 'equal' | 'unknown' {
  if (!localIso && !remoteIso) return 'unknown';
  if (localIso && !remoteIso) return 'local';
  if (!localIso && remoteIso) return 'remote';
  const localMs = Date.parse(localIso!);
  const remoteMs = Date.parse(remoteIso!);
  if (!Number.isFinite(localMs) || !Number.isFinite(remoteMs)) return 'unknown';
  if (Math.abs(localMs - remoteMs) < 1000) return 'equal';
  return localMs > remoteMs ? 'local' : 'remote';
}

function humanizeFieldKey(key: string): string {
  return FIELD_LABELS[key] ?? key.replace(/_/g, ' ');
}

function buildRecordTitle(
  table: string,
  local: Record<string, unknown> | null,
  remote: Record<string, unknown> | null,
  entityLabel: string
): string {
  const fromFields =
    local?.title ??
    local?.name ??
    remote?.title ??
    remote?.name ??
    local?.routine_name ??
    remote?.routine_name;
  if (typeof fromFields === 'string' && fromFields.trim()) {
    return fromFields.trim();
  }
  if (table === 'profiles') return 'إعدادات الحساب والمظهر';
  if (table === 'finance_profiles') return 'الإعدادات المالية';
  if (table === 'worship_settings') return 'إعدادات العبادة';
  if (table === 'day_plans') {
    const dateVal = local?.date ?? remote?.date;
    if (typeof dateVal === 'string' && dateVal.trim()) {
      return `خطة يوم ${dateVal.trim()}`;
    }
  }
  return entityLabel;
}

export function analyzeSyncConflict(
  conflict: SyncConflict,
  options?: ConflictAnalyzeOptions
): ConflictAnalysis {
  const meta = ENTITY_META[conflict.table] ?? {
    label: 'سجل بيانات',
    category: 'other' as ConflictEntityCategory,
  };

  const local = conflict.local ?? null;
  const remote = conflict.remoteDeleted ? null : (conflict.remote ?? null);

  const title = buildRecordTitle(conflict.table, local, remote, meta.label);
  const localUpdatedAt = getUpdatedAt(local);
  const remoteUpdatedAt = getUpdatedAt(remote);
  const newerSide = computeNewerSide(localUpdatedAt, remoteUpdatedAt);

  let kind: ConflictKind = 'edit_vs_edit';
  if (local && !remote) kind = 'local_edit_vs_remote_deleted';
  else if (!local && remote) kind = 'local_deleted_vs_remote_edit';

  const changedFields: ConflictFieldDiff[] = [];
  const unchangedFields: ConflictFieldDiff[] = [];
  const previewFields: Array<{ key: string; label: string; value: string }> = [];

  if (kind === 'edit_vs_edit') {
    const keySet = new Set<string>([
      ...Object.keys(local ?? {}),
      ...Object.keys(remote ?? {}),
    ]);
    for (const key of IGNORED_KEYS) keySet.delete(key);

    const orderedKeys = [...keySet].sort((a, b) => {
      const knownA = a in FIELD_LABELS ? 0 : 1;
      const knownB = b in FIELD_LABELS ? 0 : 1;
      if (knownA !== knownB) return knownA - knownB;
      return a.localeCompare(b);
    });

    const hasAssigneesArray =
      (Array.isArray(local?.assignees) && local.assignees.length > 0) ||
      (Array.isArray(remote?.assignees) && remote.assignees.length > 0);
    const sameCompletionState =
      local?.status === remote?.status &&
      Boolean(local?.is_completed) === Boolean(remote?.is_completed);

    for (const key of orderedKeys) {
      if (key === 'assigned_user_id' && hasAssigneesArray) continue;
      if (key === 'completed_at' && sameCompletionState) continue;
      const lv = local?.[key];
      const rv = remote?.[key];
      if (isEmptyValue(lv) && isEmptyValue(rv)) continue;
      const localFormatted = formatConflictValue(key, lv, options);
      const remoteFormatted = formatConflictValue(key, rv, options);
      const semanticallyDifferent = !valuesEqualForDiff(key, lv, rv);
      const isChanged = semanticallyDifferent && localFormatted !== remoteFormatted;
      const entry: ConflictFieldDiff = {
        key,
        label: humanizeFieldKey(key),
        localValue: localFormatted,
        remoteValue: remoteFormatted,
        isChanged,
      };
      if (isChanged) changedFields.push(entry);
      else unchangedFields.push(entry);
    }
  } else {
    const existing = (local ?? remote) ?? {};
    const keys = Object.keys(existing).filter(
      (key) => !IGNORED_KEYS.has(key) && !isEmptyValue(existing[key])
    );
    keys.sort((a, b) => {
      const ia = PREVIEW_KEY_PRIORITY.indexOf(a);
      const ib = PREVIEW_KEY_PRIORITY.indexOf(b);
      const ra = ia === -1 ? 999 : ia;
      const rb = ib === -1 ? 999 : ib;
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b);
    });
    for (const key of keys.slice(0, 6)) {
      previewFields.push({
        key,
        label: humanizeFieldKey(key),
        value: formatConflictValue(key, existing[key], options),
      });
    }
  }

  let summaryAr = '';
  if (kind === 'local_edit_vs_remote_deleted') {
    summaryAr = 'حُذف هذا العنصر من السحابة، لكنه ما زال محفوظاً ومعدّلاً على هذا الجهاز.';
  } else if (kind === 'local_deleted_vs_remote_edit') {
    summaryAr = 'حذفتَ هذا العنصر من هذا الجهاز، وتوجد نسخة معدّلة منه على السحابة.';
  } else if (changedFields.length === 0) {
    summaryAr = 'لا يوجد فرق حقيقي في المحتوى — فقط اختلاف بسيط في وقت الحفظ أو الترتيب.';
  } else {
    const names = changedFields
      .slice(0, 3)
      .map((f) => f.label)
      .join('، ');
    const extra = changedFields.length > 3 ? ` و${changedFields.length - 3} حقول أخرى` : '';
    const newerHint =
      newerSide === 'local'
        ? ' — نسخة جهازك أحدث.'
        : newerSide === 'remote'
        ? ' — نسخة السحابة أحدث.'
        : '.';
    summaryAr = `اختلف: ${names}${extra}${newerHint}`;
  }

  return {
    entityLabel: meta.label,
    entityCategory: meta.category,
    title,
    kind,
    changedFields,
    unchangedFields,
    previewFields,
    localUpdatedAt,
    remoteUpdatedAt,
    newerSide,
    summaryAr,
  };
}
