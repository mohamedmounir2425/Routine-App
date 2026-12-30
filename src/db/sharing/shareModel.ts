export const SHARE_SECTION_SCOPES = [
  { id: 'all', label: 'مساحة المنزل بالكامل', description: 'المخزون + المشتريات + الوصفات + المهام المنزلية + مشاريع المنزل' },
  { id: 'kitchen_inventory', label: 'خزين البيت فقط', description: 'كتالوج الأصناف والدفعات والجرد' },
  { id: 'shopping', label: 'قائمة المشتريات فقط', description: 'إضافة وتأكيد الشراء وإدخال المخزون' },
  { id: 'recipes', label: 'أكلات البيت فقط', description: 'مكتبة الوصفات ومطابقة المخزون' },
  { id: 'home_tasks', label: 'المهام المنزلية فقط', description: 'المهام اليومية والروتين المنزلي' },
  { id: 'home_projects', label: 'مشاريع المنزل فقط', description: 'مشاريع التجديد والتشطيبات ومخطط Gantt' },
] as const;

export type ShareSectionScope = (typeof SHARE_SECTION_SCOPES)[number]['id'];
export type SharePermission = 'view' | 'edit';
export type ShareStatus = 'pending' | 'accepted' | 'declined' | 'revoked';

/** Privacy Guard: Personal spaces that can NEVER be shared via SHARE_GRANT */
export const PRIVACY_GUARDED_SPACES = ['health', 'worship', 'finance', 'marsa', 'today'] as const;

export interface ShareGrant {
  id: string;
  invitedByUserId: string;
  sharedWithUserId: string | null;
  invitedEmail: string | null;
  /** 'home' for household space sharing, or null when sharing a single item */
  userSpaceId: string | null;
  taskId: string | null;
  projectId: string | null;
  goalPlanId: string | null;
  workstreamId?: string | null;
  folderId?: string | null;
  includeChildren?: boolean;
  targetTitle?: string | null;
  sectionScope: ShareSectionScope;
  permission: SharePermission;
  status: ShareStatus;
  invitedAt: string;
  respondedAt: string | null;
  revokedAt: string | null;
  /** Optional display metadata for UI convenience */
  partnerDisplayName?: string | null;
}

export interface CreateShareGrantInput {
  invitedByUserId: string;
  invitedEmail: string;
  userSpaceId?: string | null;
  taskId?: string | null;
  projectId?: string | null;
  goalPlanId?: string | null;
  workstreamId?: string | null;
  folderId?: string | null;
  includeChildren?: boolean;
  targetTitle?: string | null;
  sectionScope: ShareSectionScope;
  permission: SharePermission;
  partnerDisplayName?: string | null;
}

const VALID_SCOPES = new Set<string>(SHARE_SECTION_SCOPES.map(s => s.id));
const VALID_PERMISSIONS = new Set<string>(['view', 'edit']);
const VALID_STATUSES = new Set<string>(['pending', 'accepted', 'declined', 'revoked']);
const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeShareEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function assertSharePrivacyGuard(userSpaceId: string | null | undefined): void {
  if (!userSpaceId) return;
  const normalized = userSpaceId.trim().toLowerCase();
  if ((PRIVACY_GUARDED_SPACES as readonly string[]).includes(normalized)) {
    throw new Error(
      'حارس الخصوصية: مساحات الصحة والعبادة والماليات وبوصلة اليوم شخصية 100% ولا يمكن مشاركتها.'
    );
  }
}

export function validateShareGrantRecord(value: unknown): asserts value is ShareGrant {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('سجل المشاركة غير صالح.');
  }
  const r = value as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id.trim() || r.id.length > 512) {
    throw new Error('معرّف المشاركة غير صالح.');
  }
  if (typeof r.invitedByUserId !== 'string' || !r.invitedByUserId.trim()) {
    throw new Error('معرّف الداعي مطلوب في سجل المشاركة.');
  }
  const sharedWith = typeof r.sharedWithUserId === 'string' && r.sharedWithUserId.trim() ? r.sharedWithUserId.trim() : null;
  const invitedEmail = typeof r.invitedEmail === 'string' && r.invitedEmail.trim() ? normalizeShareEmail(r.invitedEmail) : null;
  if (!sharedWith && !invitedEmail) {
    throw new Error('يجب تحديد البريد الإلكتروني أو معرّف المستخدم المدعو.');
  }
  if (invitedEmail && !SIMPLE_EMAIL_RE.test(invitedEmail)) {
    throw new Error('صيغة البريد الإلكتروني غير صحيحة.');
  }
  if (sharedWith && sharedWith === r.invitedByUserId) {
    throw new Error('لا يمكنك إرسال دعوة مشاركة لنفسك.');
  }
  const userSpaceId = typeof r.userSpaceId === 'string' && r.userSpaceId.trim() ? r.userSpaceId.trim() : null;
  assertSharePrivacyGuard(userSpaceId);

  if (typeof r.sectionScope !== 'string' || !VALID_SCOPES.has(r.sectionScope)) {
    throw new Error('نطاق القسم في المشاركة غير صالح.');
  }
  if (!userSpaceId && r.sectionScope !== 'all') {
    throw new Error('تحديد قسم فرعي متاح فقط عند مشاركة مساحة المنزل.');
  }
  if (typeof r.permission !== 'string' || !VALID_PERMISSIONS.has(r.permission)) {
    throw new Error('مستوى الصلاحية غير صالح (view أو edit).');
  }
  if (typeof r.status !== 'string' || !VALID_STATUSES.has(r.status)) {
    throw new Error('حالة الدعوة غير صالحة.');
  }
  if (typeof r.invitedAt !== 'string' || !Number.isFinite(Date.parse(r.invitedAt))) {
    throw new Error('تاريخ الدعوة غير صالح.');
  }
}

export function getShareScopeLabel(scope: ShareSectionScope): string {
  return SHARE_SECTION_SCOPES.find(s => s.id === scope)?.label ?? scope;
}

export function getShareStatusLabel(status: ShareStatus): string {
  switch (status) {
    case 'pending':
      return 'بانتظار القبول';
    case 'accepted':
      return 'نشطة';
    case 'declined':
      return 'مرفوضة';
    case 'revoked':
      return 'ملغاة';
  }
}
