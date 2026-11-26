import { workspaceStorage } from '../db/workspaceScope';
import { useEffect, useRef } from 'react';
import { UserSettings } from '../types';
import { sendLocalNotification, getNotificationPermission } from '../utils/reminderService';
import { getLocalDateString } from '../utils/dateUtils';
import { getDayHealthScheduleStatus } from '../db/healthPlanService';

export function useReminderScheduler(
  settings: UserSettings,
  hasWorkedOutToday: boolean,
  onOpenDeskBreak?: () => void
) {
  const lastBreakNotifRef = useRef<number>(Date.now());

  useEffect(() => {
    const checkReminders = async () => {
      const perm = getNotificationPermission();
      if (perm !== 'granted') return;

      const now = new Date();
      const currentHours = String(now.getHours()).padStart(2, '0');
      const currentMinutes = String(now.getMinutes()).padStart(2, '0');
      const currentTimeStr = `${currentHours}:${currentMinutes}`;
      const todayDateStr = getLocalDateString(now);

      // 1. Daily Workout Reminder Check (respects unified schedule & paused plans)
      if (settings.reminderEnabled) {
        const lastNotifDate = workspaceStorage.getItem('routine_last_workout_notif_date');
        if (!hasWorkedOutToday && lastNotifDate !== todayDateStr) {
          try {
            const dayStatus = await getDayHealthScheduleStatus(todayDateStr);
            const dueList = dayStatus.dueOccurrences;
            if (dueList.length > 0 && !dayStatus.isPlannedRestDay) {
              const matchingTimedOcc = dueList.find(o => o.scheduledTime === currentTimeStr);
              const matchesGlobalTime = settings.reminderTime && currentTimeStr === settings.reminderTime;
              if (matchingTimedOcc || matchesGlobalTime) {
                const targetOcc = matchingTimedOcc || dueList[0];
                sendLocalNotification(`🏋️ وقت جلستك اليوم: ${targetOcc.routineName}`, {
                  body: 'جلستك المجدولة جاهزة للبدء الآن.',
                  tag: 'daily-workout-reminder',
                });
                workspaceStorage.setItem('routine_last_workout_notif_date', todayDateStr);
              }
            }
          } catch {
            // ignore DB read errors during background check
          }
        }
      }

      // 2. Work Break Reminder Check
      if (settings.workBreakReminderEnabled) {
        const intervalMins = settings.workBreakIntervalMinutes || 45;
        const intervalMs = intervalMins * 60 * 1000;
        const elapsed = Date.now() - lastBreakNotifRef.current;

        if (elapsed >= intervalMs) {
          sendLocalNotification('🪑 استراحة المكتب والتمدد (60 ثانية)', {
            body: 'قف وتحرك لبضع ثوانٍ لتنشيط دورتك الدموية وتخفيف الضغط عن فقرات ظهرك.',
            tag: 'desk-break-reminder',
          });
          lastBreakNotifRef.current = Date.now();
          if (onOpenDeskBreak) {
            onOpenDeskBreak();
          }
        }
      }
    };

    void checkReminders();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkReminders();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const timer = setInterval(() => {
      void checkReminders();
    }, 45000);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [settings, hasWorkedOutToday, onOpenDeskBreak]);
}
