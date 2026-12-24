import { useEffect, useState } from 'react';
import { Modal } from '../../../components/common/Modal';
import { healthRows, migrateHealth, routineForSession, putHealth, newId, localToday } from '../../health/public';
import { Routine } from '../../../types';
import { useTranslation } from '../../../i18n';

export function TodayWorkoutModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { language } = useTranslation();
  const ar = language === 'ar';
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [routineId, setRoutineId] = useState('');
  const [time, setTime] = useState('18:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    migrateHealth().then(async()=> (await healthRows('plan')).filter(p=>!p.archived).flatMap(p=>p.sessions.map(s=>({...routineForSession(p,s),id:s.id})))).then(items => {
      if (active) { setRoutines(items); setRoutineId(items[0]?.id || ''); }
    }).catch(() => { if (active) setError(ar ? 'تعذر تحميل الروتينات.' : 'Could not load routines.'); });
    return () => { active = false; };
  }, [ar]);
  return <Modal isOpen onClose={onClose} title={ar ? 'أضف تمريناً إلى جدولك' : 'Schedule a workout'} maxWidth="max-w-md">
    <form className="space-y-4" onSubmit={async event => {
      event.preventDefault(); if (saving) return;
      const routine = routines.find(item => item.id === routineId);
      if (!routine) return;
      setSaving(true); setError('');
      try {
        await putHealth('run',{id:newId(),planId:routine.trainingPlanId!,effectiveFrom:localToday(),startDate:localToday(),rules:[{id:newId(),sessionId:routine.planSessionId!,day:new Date().getDay(),time:time||undefined}],pauses:[]});
        onSaved(); onClose();
      } catch { setError(ar ? 'تعذر حفظ الموعد. حاول مرة أخرى.' : 'Could not save the schedule. Please retry.'); }
      finally { setSaving(false); }
    }}>
      <p className="text-sm text-text-muted">{ar ? 'سيظهر في اليوم، ويتكرر أسبوعياً في نفس اليوم. يمكنك إدارة مواعيدك من مخطط الصحة.' : 'Appears in Today and repeats on this weekday. Manage your sessions in the Health planner.'}</p>
      {error && <p role="alert" className="text-danger-text text-sm font-bold">{error}</p>}
      <fieldset disabled={saving} className="space-y-4">
        <label className="block text-sm text-text-secondary space-y-2"><span>{ar ? 'الروتين' : 'Routine'}</span><select required value={routineId} onChange={e => setRoutineId(e.target.value)} className="w-full min-h-11 p-3 rounded-xl bg-bg-subtle border border-border-default text-text-primary focus:outline-none focus:border-space-primary">{routines.map(routine => <option key={routine.id} value={routine.id}>{routine.name} · {routine.totalEstimatedMinutes} {ar ? 'دقيقة' : 'min'}</option>)}</select></label>
        <label className="block text-sm text-text-secondary space-y-2"><span>{ar ? 'وقت التمرين' : 'Time'}</span><input type="time" value={time} onChange={e => setTime(e.target.value)} className="w-full min-h-11 p-3 rounded-xl bg-bg-subtle border border-border-default text-text-primary focus:outline-none focus:border-space-primary" /></label>
        <button disabled={!routineId || saving} className="today-primary w-full" type="submit">{saving ? (ar ? 'جاري الحفظ...' : 'Saving…') : (ar ? 'حفظ الموعد' : 'Save schedule')}</button>
      </fieldset>
    </form>
  </Modal>;
}
