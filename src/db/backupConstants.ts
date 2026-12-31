// Authentication tokens and the device/account-specific sync queue are never portable data.
export const BACKUP_TABLES = {
  healthRecords: 'healthRecords', exercises: 'exercises', routines: 'routines', logs: 'workoutLogs', schedule: 'weeklySchedule',
  settings: 'settings', azkarLogs: 'azkarLogs', tasks: 'tasks', projects: 'projects',
  plans: 'plans', planMilestones: 'planMilestones', goalTargets: 'goalTargets', goalCheckins: 'goalCheckins', workoutSchedules: 'workoutSchedules',
  dayPlans: 'dayPlans', recipes: 'recipes', householdItems: 'householdItems', inventoryItems: 'inventoryItems',
  shoppingItems: 'shoppingItems', stockReceipts: 'stockReceipts', shareGrants: 'shareGrants',
  worshipSettings: 'worshipSettings', prayerDailyLogs: 'prayerDailyLogs',
  worshipSeasons: 'worshipSeasons', wirdTargets: 'wirdTargets',
  wirdLogs: 'wirdLogs', quranHifzTracker: 'quranHifzTracker',
  quranLogs: 'quranLogs', learningItems: 'learningItems',
  learningLogs: 'learningLogs', workstreams: 'workstreams', workFolders: 'workFolders',
  calendarViewConfigs: 'calendarViewConfigs', ganttViewConfigs: 'ganttViewConfigs',
  financeProfile: 'financeProfile',
  financeCommitments: 'financeCommitments',
  financeTransactions: 'financeTransactions',
  financeVaults: 'financeVaults',
  financeWishlist: 'financeWishlist',
  marsaVaultItems: 'marsaVaultItems',
  marsaRestSessions: 'marsaRestSessions',
  marsaGoodDayLetters: 'marsaGoodDayLetters',
  marsaPreferences: 'marsaPreferences',
  quickNotes: 'quickNotes',
} as const;

export const isPortableKey = (key: string) =>
  /^(routine_(prayers_\d{4}-\d{2}-\d{2}(_nawafil)?|quran_.*|tasbeeh_.*|prayer_(city|coords)|today_preferences|app_lang)|life_focus_sessions|movecare_theme|lifeos_plan_rewards_v1|lifeos_daily_shutdown_logs_v1|lifeos_posture_breaks_v1|worship_courses_in_today_v1|azkar_(auto_advance|continuous_autoscroll|cycle_muawwidhat|focus_mode|companion_dhikr|tahlil_count|include_istighfar|session_theme))$/.test(key);
