import React from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Brain,
  Briefcase,
  Bug,
  Building2,
  Calendar,
  Camera,
  ClipboardList,
  Clock,
  Cloud,
  Code2,
  Coffee,
  Compass,
  Cpu,
  CreditCard,
  Crown,
  Database,
  DollarSign,
  Feather,
  FileText,
  Flag,
  Flame,
  FlaskConical,
  Folder,
  GitBranch,
  Globe,
  GraduationCap,
  Handshake,
  Headphones,
  Heart,
  Home,
  Image,
  Kanban,
  KeyRound,
  Layers,
  ListChecks,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Milestone,
  Monitor,
  Music,
  Newspaper,
  Package,
  Palette,
  PenTool,
  Phone,
  PieChart,
  Puzzle,
  Receipt,
  Rocket,
  Scale,
  Server,
  Settings,
  Shapes,
  Shield,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Target,
  Terminal,
  Timer,
  TrendingUp,
  Trophy,
  Truck,
  UserCheck,
  Users,
  Video,
  Wallet,
  Webhook,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export type WorkIconCategory = 'all' | 'work' | 'tech' | 'design' | 'business' | 'ops' | 'life';

export const WORK_ICON_CATEGORIES: Array<{ key: WorkIconCategory; labelEn: string; labelAr: string }> = [
  { key: 'all', labelEn: 'All', labelAr: 'الكل' },
  { key: 'work', labelEn: 'Work', labelAr: 'العمل' },
  { key: 'tech', labelEn: 'Tech', labelAr: 'تقنية' },
  { key: 'design', labelEn: 'Design', labelAr: 'تصميم' },
  { key: 'business', labelEn: 'Business', labelAr: 'أعمال' },
  { key: 'ops', labelEn: 'Ops', labelAr: 'تشغيل' },
  { key: 'life', labelEn: 'Life', labelAr: 'عام' },
];

export interface WorkIconEntry {
  key: string;
  label: string;
  category: Exclude<WorkIconCategory, 'all'>;
  keywords: string;
  Icon: LucideIcon;
}

export const WORK_ICON_CATALOG: WorkIconEntry[] = [
  // Work & Projects
  { key: 'building', label: 'Company', category: 'work', keywords: 'company office building work corp شركة مكتب عمل', Icon: Building2 },
  { key: 'briefcase', label: 'Business', category: 'work', keywords: 'briefcase business job client شغل عمل عميل', Icon: Briefcase },
  { key: 'rocket', label: 'Launch', category: 'work', keywords: 'rocket launch startup ship project إطلاق مشروع ناشئ', Icon: Rocket },
  { key: 'target', label: 'Goals', category: 'work', keywords: 'target goal focus okr هدف تركيز خطة', Icon: Target },
  { key: 'flag', label: 'Priority', category: 'work', keywords: 'flag priority milestone مهم أولوية راية', Icon: Flag },
  { key: 'milestone', label: 'Milestone', category: 'work', keywords: 'milestone phase checkpoint مرحلة معلم', Icon: Milestone },
  { key: 'kanban', label: 'Board', category: 'work', keywords: 'kanban board agile columns لوحة كانبان مهام', Icon: Kanban },
  { key: 'list-checks', label: 'Checklist', category: 'work', keywords: 'list checks todo tasks قائمة مهام فحص', Icon: ListChecks },
  { key: 'clipboard', label: 'Backlog', category: 'work', keywords: 'clipboard backlog notes plan خطة مهام', Icon: ClipboardList },
  { key: 'award', label: 'Award', category: 'work', keywords: 'award achievement quality إنجاز جائزة', Icon: Award },
  { key: 'trophy', label: 'Wins', category: 'work', keywords: 'trophy win champion نجاح فوز', Icon: Trophy },
  { key: 'crown', label: 'Leadership', category: 'work', keywords: 'crown vip exec leader قيادة إدارة', Icon: Crown },

  // Tech & Dev
  { key: 'code', label: 'Engineering', category: 'tech', keywords: 'laptop code dev software engineering برمجة تطوير كود', Icon: Code2 },
  { key: 'terminal', label: 'CLI / DevOps', category: 'tech', keywords: 'terminal shell script cli devops أوامر برمجة', Icon: Terminal },
  { key: 'cpu', label: 'Hardware / AI', category: 'tech', keywords: 'cpu chip hardware ai compute معالج ذكاء', Icon: Cpu },
  { key: 'database', label: 'Database', category: 'tech', keywords: 'database sql storage data قاعدة بيانات تخزين', Icon: Database },
  { key: 'server', label: 'Backend', category: 'tech', keywords: 'server backend infra host سيرفر خادم استضافة', Icon: Server },
  { key: 'git-branch', label: 'Git / Release', category: 'tech', keywords: 'git branch version pr repo فرع إصدار', Icon: GitBranch },
  { key: 'bug', label: 'Bugs / QA', category: 'tech', keywords: 'bug issue fix defect خطأ خلل إصلاح', Icon: Bug },
  { key: 'webhook', label: 'API / Hooks', category: 'tech', keywords: 'webhook api integration connect ربط واجهة', Icon: Webhook },
  { key: 'cloud', label: 'Cloud', category: 'tech', keywords: 'cloud aws vercel hosting سحابة استضافة', Icon: Cloud },
  { key: 'smartphone', label: 'Mobile', category: 'tech', keywords: 'phone mobile app ios android موبايل تطبيق', Icon: Smartphone },
  { key: 'monitor', label: 'Web App', category: 'tech', keywords: 'monitor desktop web screen شاشة ويب', Icon: Monitor },
  { key: 'shield', label: 'Security', category: 'tech', keywords: 'shield security auth safe أمان حماية', Icon: Shield },

  // Design & Content
  { key: 'palette', label: 'Design', category: 'design', keywords: 'art design ui ux creative تصميم واجهة إبداع', Icon: Palette },
  { key: 'pen-tool', label: 'Vector / UI', category: 'design', keywords: 'pen tool vector figma draw رسم تصميم', Icon: PenTool },
  { key: 'shapes', label: 'Components', category: 'design', keywords: 'shapes ui kit components نظام تصميم مكونات', Icon: Shapes },
  { key: 'image', label: 'Assets', category: 'design', keywords: 'image photo media gallery صور وسائط', Icon: Image },
  { key: 'video', label: 'Video', category: 'design', keywords: 'video youtube film edit فيديو مونتاج', Icon: Video },
  { key: 'music', label: 'Audio', category: 'design', keywords: 'music audio podcast sound صوت موسيقى', Icon: Music },
  { key: 'file-text', label: 'Docs', category: 'design', keywords: 'note docs writing content blog مستندات كتابة محتوى', Icon: FileText },
  { key: 'book-open', label: 'Wiki', category: 'design', keywords: 'books library wiki docs مكتبة مرجع شرح', Icon: BookOpen },
  { key: 'newspaper', label: 'Blog / News', category: 'design', keywords: 'news article blog press مقال أخبار', Icon: Newspaper },
  { key: 'sparkles', label: 'Ideas', category: 'design', keywords: 'sparkles idea creative magic أفكار إبداع', Icon: Sparkles },
  { key: 'camera', label: 'Photo', category: 'design', keywords: 'camera shoot studio تصوير كاميرا', Icon: Camera },
  { key: 'feather', label: 'Copywriting', category: 'design', keywords: 'feather write copy edit كتابة تحرير', Icon: Feather },

  // Business & Finance
  { key: 'wallet', label: 'Finance', category: 'business', keywords: 'money billing finance invoice مالية فواتير ميزانية', Icon: Wallet },
  { key: 'credit-card', label: 'Billing', category: 'business', keywords: 'card payment billing subscription دفع اشتراك', Icon: CreditCard },
  { key: 'dollar-sign', label: 'Revenue', category: 'business', keywords: 'dollar money revenue profit إيراد أرباح', Icon: DollarSign },
  { key: 'trending-up', label: 'Growth', category: 'business', keywords: 'growth trend kpi scale نمو زيادة مؤشر', Icon: TrendingUp },
  { key: 'bar-chart', label: 'Analytics', category: 'business', keywords: 'chart analytics data metrics bi بيانات تحليلات تقارير', Icon: BarChart3 },
  { key: 'pie-chart', label: 'Reports', category: 'business', keywords: 'pie chart report summary تقرير إحصائيات', Icon: PieChart },
  { key: 'handshake', label: 'Freelance', category: 'business', keywords: 'handshake client partner freelance فريلانس عميل شريك', Icon: Handshake },
  { key: 'megaphone', label: 'Marketing', category: 'business', keywords: 'megaphone marketing growth sales تسويق مبيعات نمو', Icon: Megaphone },
  { key: 'shopping-bag', label: 'E-commerce', category: 'business', keywords: 'shop ecommerce order store متجر مبيعات', Icon: ShoppingBag },
  { key: 'store', label: 'Brand / Store', category: 'business', keywords: 'store branch retail محل فرع', Icon: Store },
  { key: 'receipt', label: 'Invoices', category: 'business', keywords: 'receipt invoice tax bill فاتورة إيصال', Icon: Receipt },
  { key: 'scale', label: 'Legal', category: 'business', keywords: 'legal contract policy law قانون عقود', Icon: Scale },

  // Ops & Team
  { key: 'wrench', label: 'Operations', category: 'ops', keywords: 'tools fix maintenance ops infra صيانة أدوات عمليات', Icon: Wrench },
  { key: 'package', label: 'Product', category: 'ops', keywords: 'box product package release منتج حزمة إصدار', Icon: Package },
  { key: 'truck', label: 'Logistics', category: 'ops', keywords: 'truck shipping delivery شحن توصيل', Icon: Truck },
  { key: 'settings', label: 'Systems', category: 'ops', keywords: 'gear settings system config إعدادات نظام', Icon: Settings },
  { key: 'users', label: 'Team', category: 'ops', keywords: 'users team people hr فريق موظفين', Icon: Users },
  { key: 'user-check', label: 'Clients / HR', category: 'ops', keywords: 'client onboard recruit hiring توظيف عملاء', Icon: UserCheck },
  { key: 'headphones', label: 'Support', category: 'ops', keywords: 'support audio podcast helpdesk دعم صوت', Icon: Headphones },
  { key: 'mail', label: 'Email', category: 'ops', keywords: 'mail inbox email newsletter بريد إيميل', Icon: Mail },
  { key: 'message-square', label: 'Comms', category: 'ops', keywords: 'chat message feedback محادثة تواصل', Icon: MessageSquare },
  { key: 'bell', label: 'Alerts', category: 'ops', keywords: 'bell notification alert تنبيه إشعار', Icon: Bell },
  { key: 'phone', label: 'Calls', category: 'ops', keywords: 'phone call meeting contact اتصال مكالمة', Icon: Phone },
  { key: 'globe', label: 'Web', category: 'ops', keywords: 'globe web remote internet cloud ويب موقع عن بعد', Icon: Globe },

  // Time, Docs & Life
  { key: 'clock', label: 'Part-time', category: 'life', keywords: 'timer clock part time hours وقت جزئي ساعات بارت', Icon: Clock },
  { key: 'calendar', label: 'Schedule', category: 'life', keywords: 'calendar event schedule plan تقويم جدول', Icon: Calendar },
  { key: 'timer', label: 'Time Track', category: 'life', keywords: 'timer stopwatch sprint مؤقت تتبع', Icon: Timer },
  { key: 'zap', label: 'Sprint', category: 'life', keywords: 'bolt fast sprint energy quick سريع سبرنت طاقة', Icon: Zap },
  { key: 'flame', label: 'Urgent', category: 'life', keywords: 'fire urgent hot priority عاجل مهم', Icon: Flame },
  { key: 'activity', label: 'Pulse', category: 'life', keywords: 'activity health pulse monitor نشاط نبض', Icon: Activity },
  { key: 'star', label: 'Featured', category: 'life', keywords: 'star featured favorite top مميز مفضل', Icon: Star },
  { key: 'heart', label: 'Personal', category: 'life', keywords: 'heart personal love care شخصي رعاية', Icon: Heart },
  { key: 'home', label: 'Home', category: 'life', keywords: 'home house personal family بيت منزل شخصي', Icon: Home },
  { key: 'compass', label: 'Strategy', category: 'life', keywords: 'compass strategy roadmap direction استراتيجية خارطة', Icon: Compass },
  { key: 'map-pin', label: 'Location', category: 'life', keywords: 'pin location map place مكان موقع', Icon: MapPin },
  { key: 'brain', label: 'Research', category: 'life', keywords: 'brain ai research study learning بحث دراسة تعلم', Icon: Brain },
  { key: 'flask', label: 'QA / Lab', category: 'life', keywords: 'lab test qa experiment اختبار تجربة جودة', Icon: FlaskConical },
  { key: 'folder', label: 'Archive', category: 'life', keywords: 'folder archive organize index مجلد أرشيف', Icon: Folder },
  { key: 'layers', label: 'Workspace', category: 'life', keywords: 'layers stack workspace مساحة طبقات', Icon: Layers },
  { key: 'lock', label: 'Private', category: 'life', keywords: 'lock security private admin خاص أمان إدارة', Icon: Lock },
  { key: 'key', label: 'Access', category: 'life', keywords: 'key access password مفتاح وصول', Icon: KeyRound },
  { key: 'puzzle', label: 'Integrations', category: 'life', keywords: 'puzzle plugin integration api تكامل إضافة', Icon: Puzzle },
  { key: 'graduation-cap', label: 'Learning', category: 'life', keywords: 'study course learn education تعليم كورس', Icon: GraduationCap },
  { key: 'coffee', label: 'Side Project', category: 'life', keywords: 'coffee break side chill مشروع جانبي', Icon: Coffee },
];

const ICON_BY_KEY = new Map<string, WorkIconEntry>(WORK_ICON_CATALOG.map((e) => [e.key, e]));

/** Maps legacy stored emoji strings to semantic Lucide icon keys with ZERO DB migration. */
const LEGACY_EMOJI_TO_ICON_KEY: Record<string, string> = {
  '🏢': 'building',
  '💼': 'briefcase',
  '🚀': 'rocket',
  '💻': 'code',
  '⚡': 'zap',
  '⏱️': 'clock',
  '⏱': 'clock',
  '🎯': 'target',
  '🛠️': 'wrench',
  '🛠': 'wrench',
  '📦': 'package',
  '🎨': 'palette',
  '📊': 'bar-chart',
  '🧠': 'brain',
  '📝': 'file-text',
  '📣': 'megaphone',
  '🤝': 'handshake',
  '💰': 'wallet',
  '🏠': 'home',
  '🌐': 'globe',
  '🔒': 'lock',
  '⚙️': 'settings',
  '⚙': 'settings',
  '📱': 'smartphone',
  '🧪': 'flask',
  '📚': 'book-open',
  '🌟': 'star',
  '⭐': 'star',
  '🧩': 'puzzle',
  '🔥': 'flame',
  '🗂️': 'folder',
  '🗂': 'folder',
  '📁': 'folder',
  '🎧': 'headphones',
};

export function resolveWorkIconEntry(icon?: string): WorkIconEntry | undefined {
  if (!icon) return undefined;
  const trimmed = icon.trim();
  if (!trimmed) return undefined;
  const direct = ICON_BY_KEY.get(trimmed);
  if (direct) return direct;
  const mappedKey = LEGACY_EMOJI_TO_ICON_KEY[trimmed];
  return mappedKey ? ICON_BY_KEY.get(mappedKey) : undefined;
}

interface WorkEntityIconProps {
  icon?: string;
  fallbackLetter?: string;
  className?: string;
  strokeWidth?: number;
}

export const WorkEntityIcon: React.FC<WorkEntityIconProps> = ({
  icon,
  fallbackLetter,
  className = 'w-3.5 h-3.5',
  strokeWidth = 2,
}) => {
  const entry = resolveWorkIconEntry(icon);
  if (entry) {
    const Icon = entry.Icon;
    return <Icon className={className} strokeWidth={strokeWidth} />;
  }
  if (fallbackLetter) {
    return <span className="leading-none font-bold">{fallbackLetter}</span>;
  }
  return <Layers className={className} strokeWidth={strokeWidth} />;
};
