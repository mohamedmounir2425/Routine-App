import React, { useState } from 'react';
import { Drawer } from 'antd';
import { Lightbulb, AlertTriangle, Video, X, CheckCircle2, Info, Activity, BookOpen, Clock } from 'lucide-react';
import { HealthUIProvider } from '../../../components/common/HealthUIProvider';
import { Exercise, SessionExerciseItem } from '../../../types';
import { buildWorkoutVideoUrl } from '../../../utils/youtube';
import { MuscleAnatomyDiagram } from '../../../components/player/MuscleAnatomyDiagram';
import { useHealthThemeColor } from '../../health/healthTheme';

interface ExerciseGuidanceDrawerProps {
  open: boolean;
  onClose: () => void;
  exercise: Exercise;
  sessionItem?: SessionExerciseItem;
}

export const ExerciseGuidanceDrawer: React.FC<ExerciseGuidanceDrawerProps> = ({
  open,
  onClose,
  exercise,
  sessionItem,
}) => {
  const [activeTab, setActiveTab] = useState<'how-to' | 'muscle' | 'video'>('how-to');
  const { isBlue } = useHealthThemeColor();

  return (
    <HealthUIProvider>
      <Drawer
        open={open}
        onClose={onClose}
        placement="bottom"
        size="85vh"
        zIndex={160}
        rootClassName="health-portal health-drawer"
        className="health-exercise-guidance-drawer"
        styles={{
          body: {
            padding: '16px 20px',
            backgroundColor: '#0b1329',
            color: '#f8fafc',
            overflowY: 'auto',
          },
          header: {
            backgroundColor: '#070d1e',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            padding: '14px 20px',
          },
        }}
        title={
          <div className="flex items-center justify-between w-full text-right" dir="rtl">
            <div className="flex items-center gap-2.5">
              <span className={`w-9 h-9 rounded-xl ${isBlue ? 'bg-blue-600/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'} flex items-center justify-center`}>
                <Lightbulb className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-black text-white m-0 font-['Tajawal']">
                  {exercise.arabicName || exercise.name}
                </h3>
                <p className="text-xs text-slate-400 m-0 uppercase tracking-wider font-sans font-bold">{exercise.name}</p>
              </div>
            </div>
          </div>
        }
        closeIcon={<X className="w-5 h-5 text-slate-400 hover:text-white" />}
      >
        <div className="space-y-4 text-right font-['Tajawal'] max-w-xl mx-auto" dir="rtl">
          {/* Pill Segmented Tabs (Video | Muscle | How to do) as in Leap Fitness */}
          <div className="flex items-center justify-center p-1 bg-slate-900 rounded-2xl border border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('video')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'video'
                  ? isBlue ? 'bg-blue-600 text-white shadow-md' : 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>فيديو (Video)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('muscle')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'muscle'
                  ? isBlue ? 'bg-blue-600 text-white shadow-md' : 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>العضلات (Muscle)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('how-to')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'how-to'
                  ? isBlue ? 'bg-blue-600 text-white shadow-md' : 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>طريقة الأداء (How to do)</span>
            </button>
          </div>

          {/* TAB 1: HOW TO DO */}
          {activeTab === 'how-to' && (
            <div className="space-y-4 animate-fadeIn">
              {/* Duration Banner */}
              <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/10 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-blue-400" />
                  <span>المدة التقديرية (DURATION)</span>
                </span>
                <span className="text-sm font-black text-white font-mono">
                  {sessionItem?.durationSeconds || exercise.durationSeconds || 30} ثانية
                </span>
              </div>

              {/* Session Notes if any */}
              {(sessionItem?.notes || exercise.description) && (
                <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-200 text-xs leading-relaxed flex items-start gap-2.5">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />
                  <div>
                    <span className="font-bold block mb-0.5 text-white">إرشاد الحركة:</span>
                    <span>{sessionItem?.notes || exercise.description}</span>
                  </div>
                </div>
              )}

              {/* Instructions */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5 m-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>خطوات الأداء (INSTRUCTIONS)</span>
                </h4>
                <div className="space-y-2">
                  {(exercise.instructions && exercise.instructions.length > 0 ? exercise.instructions : [
                    'ابدأ في الوضعية المناسبة مع الحفاظ على استقامة العمود الفقري والكتفين.',
                    'قم بالحركة ببطء وتركيز مع التحكم في التنفس.',
                    'اثبت في أقصى نقطة لثانية ثم عد ببطء لنقطة البداية.'
                  ]).map((step, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-slate-900/80 border border-white/5 flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed"
                    >
                      <span className={`w-5 h-5 rounded-full ${isBlue ? 'bg-blue-600 text-white' : 'bg-emerald-500 text-slate-950'} font-bold flex items-center justify-center shrink-0 text-[11px]`}>
                        {i + 1}
                      </span>
                      <span className="flex-1">{step}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Common Mistakes */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5 m-0">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>أخطاء شائعة يجب تفاديها (COMMON MISTAKES)</span>
                </h4>
                <div className="space-y-2">
                  {[
                    'عدم إشراك عضلات الجذع والبطن طوال مدة الحركة.',
                    'ثني الرقبة للأعلى أو للأسفل بشكل زائد بدلاً من إبقائها مع استقامة الظهر.',
                    'حبس الأنفاس أثناء الضغط أو الإطالة.'
                  ].map((mistake, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed"
                    >
                      <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-300 font-bold flex items-center justify-center shrink-0 text-[11px]">
                        {i + 1}
                      </span>
                      <span className="flex-1">{mistake}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Breathing Tips */}
              <div className="p-3.5 rounded-2xl bg-cyan-950/40 border border-cyan-500/30 text-xs text-cyan-200 space-y-1.5">
                <div className="font-bold text-cyan-300 flex items-center gap-1.5">
                  <Activity className="w-4 h-4" />
                  <span>نصائح التنفس (BREATHING TIPS):</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-300 pr-1">
                  <li>خذ شهيقاً عميقاً عند الاستعداد أو فتح القفص الصدري.</li>
                  <li>أخرج الزفير مع بذل الجهد أو الضغط.</li>
                  <li>تنفس ببطء وبإيقاع ثابت طوال مدة التمرين.</li>
                </ul>
              </div>
            </div>
          )}

          {/* TAB 2: MUSCLE ANATOMY */}
          {activeTab === 'muscle' && (
            <div className="space-y-3 animate-fadeIn">
              <MuscleAnatomyDiagram
                targetMuscles={exercise.targetMuscles}
                category={exercise.category}
              />
            </div>
          )}

          {/* TAB 3: VIDEO */}
          {activeTab === 'video' && (
            <div className="space-y-3 animate-fadeIn">
              {exercise.videoUrl ? (
                <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/10 shadow-xl">
                  <iframe
                    src={buildWorkoutVideoUrl(exercise.videoUrl, { autoplay: true, mute: false })}
                    title={exercise.name}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="p-8 rounded-3xl bg-slate-900 border border-white/10 text-center space-y-3">
                  <Video className="w-10 h-10 text-slate-500 mx-auto" />
                  <p className="text-xs text-slate-400">
                    يمكنك تشغيل الرسوم التوضيحية المتحركة أو ربط فيديو يوتيوب من شاشة تعديل التمرين.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Close button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={onClose}
              className={`w-full py-3.5 px-4 rounded-2xl ${
                isBlue ? 'bg-blue-600 hover:bg-blue-500 text-white' : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              } font-black text-sm transition-all active:scale-[0.98] shadow-lg`}
            >
              إغلاق ومواصلة التمرين
            </button>
          </div>
        </div>
      </Drawer>
    </HealthUIProvider>
  );
};
