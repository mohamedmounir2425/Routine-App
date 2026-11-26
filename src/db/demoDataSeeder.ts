import { RoutineDatabase, db } from './database';
import { getLocalDateString } from '../utils/dateUtils';
import { resolveExerciseMedia } from '../utils/exerciseMedia';
import type { Recipe } from '../features/home/recipes/recipeModel';
import type { InventoryItem } from '../features/home/inventory/inventoryModel';
import {
  Routine,
  Exercise,
  WorkoutScheduleEntry,
  WorkoutLog,
  LifeTask,
} from '../types';
import {
  NutritionPlan,
  NutritionMealSlot,
  NutritionDailyLog,
  WeightLog,
} from '../types/nutrition';

export async function seedHealthAndHomeDemoData(database: RoutineDatabase = db): Promise<{
  exercisesCount: number;
  plansCount: number;
  schedulesCount: number;
  logsCount: number;
  nutritionPlansCount: number;
  recipesCount: number;
  inventoryCount: number;
  tasksCount: number;
}> {
  const today = new Date();
  const todayStr = getLocalDateString(today);
  const currentDayOfWeek = today.getDay(); // 0 (Sunday) to 6 (Saturday)
  const nowIso = new Date().toISOString();

  // 1. Core Health Exercises
  const demoExercises: Exercise[] = [
    {
      id: 'ex-pushup',
      name: 'Push-up',
      arabicName: 'تمرين الضغط الكلاسيكي',
      durationSeconds: 40,
      reps: 15,
      restAfterSeconds: 30,
      category: 'core',
      gifUrl: resolveExerciseMedia('ex-pushup')?.gifUrl,
      thumbnailUrl: resolveExerciseMedia('ex-pushup')?.thumbnailUrl,
      description: 'تمرين أساسي لبناء وتقوية عضلات الصدر والكتفين والترايسبس واستقرار الجذع.',
      instructions: [
        'ضع يديك على الأرض باتساع أكبر قليلاً من عرض الكتفين.',
        'حافظ على استقامة ظهرك وجسمك في خط مستقيم من الرأس حتى الكعبين.',
        'اهبط بصدرك نحو الأرض ببطء حتى يقترب من لمس الأرض، ثم ادفع للأعلى بقوة.',
      ],
      precautions: ['تجنب هبوط الحوض للأسفل أو تقوس أسفل الظهر.'],
      targetMuscles: ['الصدر', 'الكتف الأمامي', 'الترايسبس', 'عضلات الجذع'],
      isFavorite: true,
      createdAt: nowIso,
    },
    {
      id: 'ex-squat',
      name: 'Bodyweight Squat',
      arabicName: 'تمرين القرفصاء (السكوات)',
      durationSeconds: 45,
      reps: 15,
      restAfterSeconds: 40,
      category: 'legs',
      gifUrl: resolveExerciseMedia('ex-squat')?.gifUrl,
      thumbnailUrl: resolveExerciseMedia('ex-squat')?.thumbnailUrl,
      description: 'تمرين مركب لتقوية عضلات الفخذين والأرداف وأوتار الركبة وتحسين التوازن الحركي.',
      instructions: [
        'قف مع مباعدة قدميك باتساع الكتفين وتوجيه أصابع القدمين للخارج قليلاً.',
        'انزل بحوضك للخلف وللأسفل كأنك تجلس على كرسي غير مرئي، مع إبقاء الصدر مرفوعاً.',
        'انزل حتى تصبح الفخذان موازيتين للأرض، ثم ادفع بكعبيك للعودة لوضع البداية.',
      ],
      precautions: ['لا تسمح للركبتين بالانحناء للداخل أثناء الصعود والنزول.'],
      targetMuscles: ['العضلة الرباعية', 'الأرداف', 'أوتار الركبة'],
      isFavorite: true,
      createdAt: nowIso,
    },
    {
      id: 'ex-plank',
      name: 'Forearm Plank',
      arabicName: 'تمرين البلانك على الساعدين',
      durationSeconds: 45,
      restAfterSeconds: 30,
      category: 'core',
      gifUrl: resolveExerciseMedia('ex-plank')?.gifUrl,
      thumbnailUrl: resolveExerciseMedia('ex-plank')?.thumbnailUrl,
      description: 'تمرين ثبات أيزومتري لتقوية عضلات البطن العميقة وحماية أسفل الظهر وتحسين القوام.',
      instructions: [
        'استند على ساعديك وأصابع قدميك مع وضع المرفقين تحت الكتفين مباشرة.',
        'شد عضلات البطن والأرداف للحفاظ على استقامة الجسم في خط واحد.',
        'تنفس بهدوء وبانتظام طوال فترة الثبات دون حبس الأنفاس.',
      ],
      precautions: ['لا ترفع الحوض عالياً ولا تدعه يهبط نحو الأرض.'],
      targetMuscles: ['عضلات البطن المستقيمة والعميقة', 'أسفل الظهر', 'الكتفين'],
      isFavorite: true,
      createdAt: nowIso,
    },
    {
      id: 'ex-glute-bridge',
      name: 'Glute Bridge',
      arabicName: 'جسر الحوض (جلوت بريدج)',
      durationSeconds: 40,
      reps: 15,
      restAfterSeconds: 30,
      category: 'legs',
      gifUrl: resolveExerciseMedia('ex-glute-bridge')?.gifUrl,
      thumbnailUrl: resolveExerciseMedia('ex-glute-bridge')?.thumbnailUrl,
      description: 'تمرين فعال لتنشيط وتقوية عضلات المؤخرة وتخفيف ضغط الجلوس الطويل على الفقرات القطنية.',
      instructions: [
        'استلقِ على ظهرك مع ثني الركبتين وتثبيت القدمين على الأرض باتساع الحوض.',
        'ادفع بكعبيك وارفع حوضك للأعلى حتى يستقيم الفخذ مع الجذع.',
        'اعصر عضلات المؤخرة في أعلى نقطة لثانية واحدة، ثم انزل ببطء وتحكم.',
      ],
      precautions: ['لا تبالغ في رفع الحوض بشكل يقوس فقرات الظهر.'],
      targetMuscles: ['عضلات المؤخرة (الجلوتس)', 'أوتار الركبة', 'أسفل الظهر'],
      isFavorite: false,
      createdAt: nowIso,
    },
    {
      id: 'ex-cat-cow',
      name: 'Cat & Cow Stretch',
      arabicName: 'إطالة القطة والجمل (Cat & Cow)',
      durationSeconds: 45,
      restAfterSeconds: 15,
      category: 'mobility',
      gifUrl: resolveExerciseMedia('ex-cat-cow')?.gifUrl,
      thumbnailUrl: resolveExerciseMedia('ex-cat-cow')?.thumbnailUrl,
      description: 'حركة استشفائية رائعة لتحريك العمود الفقري وتحسين تدفق الدم وتخفيف التيبس الصباحي.',
      instructions: [
        'ابدأ في وضعية الارتكاز على اليدين والركبتين.',
        'شهيق: أنزل بطنك نحو الأرض وارفع رأسك وصدرك للأعلى (وضعية البقرة).',
        'زفير: قوّس ظهرك نحو السقف واسحب ذقنك نحو صدرك (وضعية القطة).',
      ],
      precautions: ['تحرك بسلاسة مع التنفس وتجنب الحركات المفاجئة السريعة.'],
      targetMuscles: ['العمود الفقري', 'الرقبة', 'عضلات الجذع'],
      isFavorite: true,
      createdAt: nowIso,
    },
    {
      id: 'ex-cobra',
      name: 'Gentle Cobra',
      arabicName: 'إطالة الكوبرا الخفيفة',
      durationSeconds: 35,
      restAfterSeconds: 20,
      category: 'mobility',
      gifUrl: resolveExerciseMedia('ex-cobra')?.gifUrl,
      thumbnailUrl: resolveExerciseMedia('ex-cobra')?.thumbnailUrl,
      description: 'إطالة لطيفة لتمديد عضلات الصدر والبطن وإعادة التوازن للعمود الفقري بعد ساعات العمل المكتبي.',
      instructions: [
        'استلقِ على بطنك مع وضع يديك تحت كتفيك مباشرة ومرفقيك ملامسين لجانبي جسمك.',
        'اضغط برفق بكفيك لرفع الصدر عن الأرض قليلاً مع إبقاء الحوض ثابتاً.',
        'اثبت مع تنفس هادئ وعميق دون التسبب بأي ألم في أسفل الظهر.',
      ],
      precautions: ['توقف فوراً إذا شعرت بضغط أو ألم حاد في فقرات الظهر.'],
      targetMuscles: ['الصدر', 'البطن', 'عضلات الظهر الباسطة'],
      isFavorite: false,
      createdAt: nowIso,
    },
  ];

  for (const ex of demoExercises) {
    await database.exercises.put(ex);
  }

  // 2. Realistic Workout Plans (Routines)
  const strengthPlan: Routine = {
    id: 'plan-demo-strength',
    name: 'خطة القوة واللياقة الأسبوعية (Push / Mobility)',
    description: 'برنامج تدريبي متوازن لتنشيط العضلات وبناء القوة والتحمل مع مرونة واستشفاء ذكي.',
    healthGoal: 'زيادة اللياقة وبناء القوة العضلية وتحسين القوام',
    tag: 'قوة ولياقة',
    level: 'moderate',
    isCustom: true,
    totalEstimatedMinutes: 25,
    painTrackingEnabled: true,
    exerciseIds: ['ex-pushup', 'ex-squat', 'ex-plank', 'ex-glute-bridge', 'ex-cat-cow', 'ex-cobra'],
    sessions: [
      {
        id: 'sess-push-core',
        name: 'جلسة القوة والتحمل (Push & Core)',
        estimatedMinutes: 22,
        items: [
          {
            itemId: 'item-demo-push-1',
            exerciseId: 'ex-pushup',
            sets: 3,
            mode: 'reps',
            reps: 12,
            restSeconds: 45,
            notes: 'مجموعات قوة رئيسية مع تركيز على النزول الكامل والتحكم',
          },
          {
            itemId: 'item-demo-sq-1',
            exerciseId: 'ex-squat',
            sets: 3,
            mode: 'reps',
            reps: 15,
            restSeconds: 45,
            notes: 'نزول بطيء في ثانيتين وصعود ديناميكي مستمر',
          },
          {
            itemId: 'item-demo-plank-1',
            exerciseId: 'ex-plank',
            sets: 3,
            mode: 'duration',
            durationSeconds: 40,
            restSeconds: 30,
            notes: 'ثبات محكم للجذع مع تنفس متوازن',
          },
          {
            itemId: 'item-demo-push-hold',
            exerciseId: 'ex-pushup',
            sets: 1,
            mode: 'duration',
            durationSeconds: 25,
            restSeconds: 60,
            notes: 'مجموعة إضافية: ثبات في منتصف المسافة لاختبار قوة التحمل',
          },
        ],
      },
      {
        id: 'sess-mobility-back',
        name: 'جلسة الاستشفاء والمرونة (Mobility & Back)',
        estimatedMinutes: 12,
        items: [
          {
            itemId: 'item-demo-cat-1',
            exerciseId: 'ex-cat-cow',
            sets: 2,
            mode: 'duration',
            durationSeconds: 45,
            restSeconds: 15,
            notes: 'حركة بطيئة متزامنة مع الشهيق والزفير',
          },
          {
            itemId: 'item-demo-bridge-1',
            exerciseId: 'ex-glute-bridge',
            sets: 3,
            mode: 'reps',
            reps: 15,
            restSeconds: 30,
            notes: 'ضغط قوي على عضلات المؤخرة في القمة',
          },
          {
            itemId: 'item-demo-cobra-1',
            exerciseId: 'ex-cobra',
            sets: 2,
            mode: 'duration',
            durationSeconds: 30,
            restSeconds: 20,
            notes: 'تمديد مريح للصدر وأسفل الظهر',
          },
        ],
      },
    ],
    enrollment: {
      enrollmentId: 'enr-demo-active',
      startedAt: '2026-11-01',
      status: 'active',
    },
  };

  const backCarePlan: Routine = {
    id: 'plan-demo-back-care',
    name: 'برنامج صحة الظهر المكتبي السريع',
    description: 'عشر دقائق يومية مخصصة لتخفيف تيبس الجلوس المكتبي وإعادة المرونة للعمود الفقري.',
    healthGoal: 'تخفيف آلام الظهر وتحسين المرونة اليومية',
    tag: 'استشفاء',
    level: 'gentle',
    isCustom: true,
    totalEstimatedMinutes: 10,
    painTrackingEnabled: true,
    exerciseIds: ['ex-cat-cow', 'ex-cobra', 'ex-glute-bridge'],
    sessions: [
      {
        id: 'sess-back-desk',
        name: 'جلسة الإطالة السريعة',
        estimatedMinutes: 10,
        items: [
          {
            itemId: 'item-desk-cat',
            exerciseId: 'ex-cat-cow',
            sets: 2,
            mode: 'duration',
            durationSeconds: 45,
            restSeconds: 15,
          },
          {
            itemId: 'item-desk-cobra',
            exerciseId: 'ex-cobra',
            sets: 2,
            mode: 'duration',
            durationSeconds: 30,
            restSeconds: 20,
          },
          {
            itemId: 'item-desk-bridge',
            exerciseId: 'ex-glute-bridge',
            sets: 2,
            mode: 'reps',
            reps: 12,
            restSeconds: 25,
          },
        ],
      },
    ],
  };

  await database.routines.put(strengthPlan);
  await database.routines.put(backCarePlan);

  // 3. Authorized Unified Schedules (workoutSchedules)
  const demoSchedules: WorkoutScheduleEntry[] = [
    {
      id: 'ws-demo-today-morning',
      dayOfWeek: currentDayOfWeek,
      routineId: 'plan-demo-strength',
      sessionId: 'sess-push-core',
      sessionName: 'جلسة القوة والتحمل (Push & Core)',
      scheduledTime: '08:30',
      durationMinutes: 22,
      isEnabled: true,
      isRestDay: false,
      enrollmentId: 'enr-demo-active',
    },
    {
      id: 'ws-demo-today-evening',
      dayOfWeek: currentDayOfWeek,
      routineId: 'plan-demo-strength',
      sessionId: 'sess-mobility-back',
      sessionName: 'جلسة الاستشفاء والمرونة (Mobility & Back)',
      scheduledTime: '20:00',
      durationMinutes: 12,
      isEnabled: true,
      isRestDay: false,
      enrollmentId: 'enr-demo-active',
    },
    {
      id: 'ws-demo-rest-day',
      dayOfWeek: (currentDayOfWeek + 1) % 7,
      routineId: '',
      sessionName: 'يوم راحة مخطط',
      scheduledTime: '00:00',
      durationMinutes: 0,
      isEnabled: true,
      isRestDay: true,
      restReason: 'راحة عضلية ونوم مبكر واستشفاء',
    },
    {
      id: 'ws-demo-tue',
      dayOfWeek: (currentDayOfWeek + 2) % 7,
      routineId: 'plan-demo-strength',
      sessionId: 'sess-push-core',
      sessionName: 'جلسة القوة والتحمل (Push & Core)',
      scheduledTime: '08:30',
      durationMinutes: 22,
      isEnabled: true,
      isRestDay: false,
      enrollmentId: 'enr-demo-active',
    },
    {
      id: 'ws-demo-wed',
      dayOfWeek: (currentDayOfWeek + 3) % 7,
      routineId: '',
      sessionName: 'يوم راحة ومشي خفيف',
      scheduledTime: '00:00',
      durationMinutes: 0,
      isEnabled: true,
      isRestDay: true,
      restReason: 'مشي خفيف وإطالات سريعة',
    },
    {
      id: 'ws-demo-thu',
      dayOfWeek: (currentDayOfWeek + 4) % 7,
      routineId: 'plan-demo-strength',
      sessionId: 'sess-push-core',
      sessionName: 'جلسة القوة والتحمل (Push & Core)',
      scheduledTime: '08:30',
      durationMinutes: 22,
      isEnabled: true,
      isRestDay: false,
      enrollmentId: 'enr-demo-active',
    },
    {
      id: 'ws-demo-fri',
      dayOfWeek: (currentDayOfWeek + 5) % 7,
      routineId: 'plan-demo-back-care',
      sessionId: 'sess-back-desk',
      sessionName: 'جلسة الإطالة السريعة',
      scheduledTime: '10:00',
      durationMinutes: 10,
      isEnabled: true,
      isRestDay: false,
    },
    {
      id: 'ws-demo-sat',
      dayOfWeek: (currentDayOfWeek + 6) % 7,
      routineId: 'plan-demo-strength',
      sessionId: 'sess-mobility-back',
      sessionName: 'جلسة الاستشفاء والمرونة (Mobility & Back)',
      scheduledTime: '11:00',
      durationMinutes: 12,
      isEnabled: true,
      isRestDay: false,
      enrollmentId: 'enr-demo-active',
    },
  ];

  for (const s of demoSchedules) {
    await database.workoutSchedules.put(s);
  }

  // 4. Workout Logs History
  const calcPastIso = (daysAgo: number, timeStr = '08:45:00'): string => {
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    const dateStr = getLocalDateString(d);
    return `${dateStr}T${timeStr}Z`;
  };

  const demoWorkoutLogs: WorkoutLog[] = [
    {
      id: 'log-demo-yesterday',
      routineId: 'plan-demo-strength',
      routineName: 'خطة القوة واللياقة الأسبوعية (Push / Mobility)',
      sessionName: 'جلسة الاستشفاء والمرونة (Mobility & Back)',
      completedAt: calcPastIso(1, '20:15:00'),
      durationMinutes: 14,
      exercisesCompleted: 3,
      totalExercises: 3,
      status: 'completed',
      enrollmentId: 'enr-demo-active',
      prePainScore: 1,
      postPainScore: 1,
      difficultyRating: 'easy',
      notes: 'جلسة خفيفة ومريحة جداً لعضلات الظهر بعد العمل.',
      snapshot: {
        routineName: 'خطة القوة واللياقة الأسبوعية',
        sessionName: 'جلسة الاستشفاء والمرونة',
        items: [
          { itemId: 'item-demo-cat-1', exerciseId: 'ex-cat-cow', name: 'إطالة القطة والجمل', sets: 2, mode: 'duration', durationSeconds: 45 },
          { itemId: 'item-demo-bridge-1', exerciseId: 'ex-glute-bridge', name: 'جسر الحوض', sets: 3, mode: 'reps', reps: 15 },
          { itemId: 'item-demo-cobra-1', exerciseId: 'ex-cobra', name: 'إطالة الكوبرا الخفيفة', sets: 2, mode: 'duration', durationSeconds: 30 },
        ],
      },
    },
    {
      id: 'log-demo-3days-ago',
      routineId: 'plan-demo-strength',
      routineName: 'خطة القوة واللياقة الأسبوعية (Push / Mobility)',
      sessionName: 'جلسة القوة والتحمل (Push & Core)',
      completedAt: calcPastIso(3, '08:55:00'),
      durationMinutes: 24,
      exercisesCompleted: 4,
      totalExercises: 4,
      status: 'completed',
      enrollmentId: 'enr-demo-active',
      prePainScore: 2,
      postPainScore: 1,
      difficultyRating: 'moderate',
      notes: 'أداء ممتاز في تمرين الضغط، شعور بطاقة عالية.',
      snapshot: {
        routineName: 'خطة القوة واللياقة الأسبوعية',
        sessionName: 'جلسة القوة والتحمل',
        items: [
          { itemId: 'item-demo-push-1', exerciseId: 'ex-pushup', name: 'تمرين الضغط', sets: 3, mode: 'reps', reps: 12 },
          { itemId: 'item-demo-sq-1', exerciseId: 'ex-squat', name: 'تمرين السكوات', sets: 3, mode: 'reps', reps: 15 },
          { itemId: 'item-demo-plank-1', exerciseId: 'ex-plank', name: 'تمرين البلانك', sets: 3, mode: 'duration', durationSeconds: 40 },
          { itemId: 'item-demo-push-hold', exerciseId: 'ex-pushup', name: 'تمرين الضغط (ثبات)', sets: 1, mode: 'duration', durationSeconds: 25 },
        ],
      },
    },
    {
      id: 'log-demo-5days-ago',
      routineId: 'plan-demo-strength',
      routineName: 'خطة القوة واللياقة الأسبوعية (Push / Mobility)',
      sessionName: 'جلسة القوة والتحمل (Push & Core)',
      completedAt: calcPastIso(5, '09:00:00'),
      durationMinutes: 26,
      exercisesCompleted: 4,
      totalExercises: 4,
      status: 'completed',
      enrollmentId: 'enr-demo-active',
      prePainScore: 2,
      postPainScore: 1,
      difficultyRating: 'moderate',
      notes: 'بداية الأسبوع التدريبي بحماس.',
    },
  ];

  for (const log of demoWorkoutLogs) {
    await database.workoutLogs.put(log);
  }

  // 5. Home Recipes (Structured, Realistic & Delicious)
  const demoRecipes: Recipe[] = [
    {
      id: 'rec-demo-oats',
      title: 'شوفان بالتوت والمكسرات والعسل',
      mealTypes: ['breakfast'],
      servings: 1,
      durationMinutes: 10,
      isLight: true,
      isFavorite: true,
      notes: 'وجبة إفطار صباحية مثالية غنية بالألياف ومضادات الأكسدة وتمنح طاقة مستدامة طوال الصباح.',
      ingredients: [
        { name: 'شوفان الحبة الكاملة', quantity: '50 جم' },
        { name: 'حليب لوز غير محلى', quantity: '200 مل' },
        { name: 'توت أزرق طازج', quantity: '30 جم' },
        { name: 'مكسرات مشكلة نيئة (لوز وجوز)', quantity: '15 جم' },
        { name: 'عسل نحل طبيعي', quantity: '1 ملعقة صغيرة' },
      ],
      steps: [
        'ضع الشوفان وحليب اللوز في قدر صغير على نار متوسطة لمدة 4-5 دقائق مع التقليب حتى يثقل القوام.',
        'اسكب الشوفان في وعاء الإفطار المفضل لديك.',
        'زيّن الوجه بحبات التوت الأزرق والمكسرات المجروشة.',
        'أضف ملعقة العسل فوق الشوفان وقدمه دافئاً.',
      ],
      imageUrl: '',
      videoUrl: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec-demo-chicken-quinoa',
      title: 'صدر دجاج مشوي مع كينوا وخضار سوتيه',
      mealTypes: ['lunch'],
      servings: 1,
      durationMinutes: 25,
      isLight: false,
      isFavorite: true,
      notes: 'وجبة غداء رياضية متكاملة توفر أكثر من 45 جم بروتين نقي مع دهون صحية وكربوهيدرات بطيئة الامتصاص.',
      ingredients: [
        { name: 'صدر دجاج طازج متبل', quantity: '200 جم' },
        { name: 'كينوا عضوية مسلوقة', quantity: '120 جم' },
        { name: 'بروكلي وكوسة مشوحة', quantity: '120 جم' },
        { name: 'زيت زيتون بكر ممتاز', quantity: '1 ملعقة طعام' },
        { name: 'عصير نصف ليمونة وزعتر بري', quantity: 'حسب الرغبة' },
      ],
      steps: [
        'سخّن شواية أو مقلاة غير لاصقة على نار متوسطة مع دهنها بملعقة زيت الزيتون.',
        'اشوِ صدر الدجاج لمدة 6-7 دقائق لكل جانب حتى ينضج ويصبح ذهبي اللون.',
        'في مقلاة أخرى، شوّح قطع البروكلي والكوسة لمدة 4 دقائق للحفاظ على قرمشتها وفائدتها.',
        'رتّب الكينوا الدافئة في طبق التقديم، وضع بجانبها صدر الدجاج والخضار السوتيه.',
      ],
      imageUrl: '',
      videoUrl: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec-demo-protein-shake',
      title: 'سموذي البروتين بالموز وزبدة الفول السوداني',
      mealTypes: ['breakfast', 'snack'],
      servings: 1,
      durationMinutes: 5,
      isLight: true,
      isFavorite: true,
      notes: 'سناك سريع ممتاز بعد التمارين الرياضية لتسريع الاستشفاء العضلي وتزويد الجسم بالبوتاسيوم والبروتين.',
      ingredients: [
        { name: 'مسحوق بروتين الفانيليا (واي)', quantity: '1 مكيال (30 جم)' },
        { name: 'موزة ناضجة مجمدة', quantity: '1 حبة' },
        { name: 'زبدة فول سوداني طبيعية 100%', quantity: '1 ملعقة طعام' },
        { name: 'ماء مثلج أو حليب قليل الدسم', quantity: '250 مل' },
        { name: 'قرفة مطحونة', quantity: 'رشة خفيفة' },
      ],
      steps: [
        'ضع الموزة المجمدة مع مكيال البروتين وزبدة الفول السوداني في وعاء الخلاط.',
        'أضف الحليب أو الماء ورشة القرفة.',
        'اخلط المزيج على سرعة عالية لمدة 40 ثانية حتى يصبح قوام السموذي مخملياً وناعماً.',
      ],
      imageUrl: '',
      videoUrl: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec-demo-greek-salad',
      title: 'سلطة يونانية كلاسيكية بجبن الفيتا وزيت الزيتون',
      mealTypes: ['dinner', 'lunch'],
      servings: 1,
      durationMinutes: 10,
      isLight: true,
      isFavorite: false,
      notes: 'وجبة عشاء خفيفة منعشة ومريحة للهضم غنية بالألياف والمعادن والدهون الصحية غير المشبعة.',
      ingredients: [
        { name: 'خيار طازج مقطع مكعبات', quantity: '1 حبة كبيرة' },
        { name: 'طماطم كرزية مقطعة نصفين', quantity: '100 جم' },
        { name: 'جبن فيتا قليل الملوحة', quantity: '60 جم' },
        { name: 'زيتون كالاماتا يوناني', quantity: '6 حبات' },
        { name: 'زيت زيتون بكر وأوريجانو مجفف', quantity: '1 ملعقة طعام' },
      ],
      steps: [
        'في وعاء السلطة، اخلط مكعبات الخيار والطماطم الكرزية والزيتون.',
        'فتت جبن الفيتا فوق الخضار بنعومة.',
        'رش الأوريجانو وزيت الزيتون البكر على الوجه وقدمها طازجة ومقرمشة.',
      ],
      imageUrl: '',
      videoUrl: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec-demo-baked-salmon',
      title: 'فيليه سلمون مشوي بالفرن مع بطاطا حلوة',
      mealTypes: ['dinner'],
      servings: 1,
      durationMinutes: 30,
      isLight: false,
      isFavorite: true,
      notes: 'عشاء فاخر غني بأحماض أوميغا-3 ومضادات الالتهاب الطبيعية الداعمة لصحة المفاصل والقلب.',
      ingredients: [
        { name: 'فيليه سلمون طازج', quantity: '180 جم' },
        { name: 'بطاطا حلوة مقطعة أصابع', quantity: '150 جم' },
        { name: 'هليون طازج', quantity: '80 جم' },
        { name: 'ثوم مفروم وروزماري وليمون', quantity: 'حسب الرغبة' },
      ],
      steps: [
        'سخّن الفرن إلى 200 درجة مئوية، واشوِ البطاطا الحلوة أولاً لمدة 15 دقيقة.',
        'أضف فيليه السلمون والهليون إلى الصينية وتبّل بالثوم والليمون والروزماري.',
        'أعد الصينية للفرن لمدة 12-14 دقيقة حتى يصبح السلمون طرياً ويتفتت بالشوكة بسهولة.',
      ],
      imageUrl: '',
      videoUrl: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  for (const r of demoRecipes) {
    await database.recipes.put(r);
  }

  // 6. Home Inventory Items
  const demoInventory: InventoryItem[] = [
    {
      id: 'inv-demo-chicken',
      name: 'صدر دجاج طازج مقطع',
      category: 'لحوم ودواجن',
      location: 'الديب فريزر',
      state: 'available',
      quantity: 2.0,
      unit: 'كجم',
      approximate: false,
      packageSize: null,
      packageUnit: '',
      expiresOn: null,
      useFirst: false,
      lowThreshold: 0.5,
      notes: 'شراء وتخزين أسبوعي',
      lastCountedAt: nowIso,
      history: [
        {
          id: 'ent-1',
          at: nowIso,
          kind: 'count',
          before: null,
          after: 2.0,
          unit: 'كجم',
          delta: null,
          note: 'جرد أسبوعي مبدئي',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'inv-demo-oats',
      name: 'شوفان الحبة الكاملة',
      category: 'حبوب وبقوليات',
      location: 'التموين',
      state: 'available',
      quantity: 1.0,
      unit: 'كجم',
      approximate: false,
      packageSize: null,
      packageUnit: '',
      expiresOn: null,
      useFirst: false,
      lowThreshold: 0.25,
      notes: '',
      lastCountedAt: nowIso,
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'inv-demo-olive-oil',
      name: 'زيت زيتون بكر ممتاز عصره أولى',
      category: 'زيوت ودهون',
      location: 'الثلاجة',
      state: 'available',
      quantity: 750,
      unit: 'مل',
      approximate: false,
      packageSize: null,
      packageUnit: '',
      expiresOn: null,
      useFirst: false,
      lowThreshold: 200,
      notes: '',
      lastCountedAt: nowIso,
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'inv-demo-eggs',
      name: 'بيض بلدي طازج',
      category: 'ألبان وبيض',
      location: 'الثلاجة',
      state: 'available',
      quantity: 12,
      unit: 'حبة',
      approximate: false,
      packageSize: null,
      packageUnit: '',
      expiresOn: getLocalDateString(new Date(Date.now() + 4 * 24 * 3600 * 1000)),
      useFirst: true,
      lowThreshold: 4,
      notes: 'تنبيه: اقتراب انتهاء الصلاحية خلال 4 أيام',
      lastCountedAt: nowIso,
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'inv-demo-feta',
      name: 'جبن فيتا قليل الدسم',
      category: 'ألبان وبيض',
      location: 'الثلاجة',
      state: 'available',
      quantity: 250,
      unit: 'جم',
      approximate: false,
      packageSize: null,
      packageUnit: '',
      expiresOn: null,
      useFirst: false,
      lowThreshold: 100,
      notes: '',
      lastCountedAt: nowIso,
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'inv-demo-nuts',
      name: 'مكسرات مشكلة نيئة (لوز وكاجو وجوز)',
      category: 'مكسرات ومسليات',
      location: 'التموين',
      state: 'low',
      quantity: 50,
      unit: 'جم',
      approximate: false,
      packageSize: null,
      packageUnit: '',
      expiresOn: null,
      useFirst: false,
      lowThreshold: 150,
      notes: 'كمية منخفضة بحاجة للشراء قريباً',
      lastCountedAt: nowIso,
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'inv-demo-protein',
      name: 'مسحوق بروتين الفانيليا (Whey Isolate)',
      category: 'مكملات رياضية',
      location: 'التموين',
      state: 'available',
      quantity: 900,
      unit: 'جم',
      approximate: false,
      packageSize: null,
      packageUnit: '',
      expiresOn: null,
      useFirst: false,
      lowThreshold: 200,
      notes: '',
      lastCountedAt: nowIso,
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  for (const inv of demoInventory) {
    await database.inventoryItems.put(inv);
  }

  // 7. Home Tasks
  const demoHomeTasks: LifeTask[] = [
    {
      id: 'task-home-groceries',
      title: 'شراء المكسرات والخضار الطازجة من المتجر',
      description: 'نقص المكسرات المشكلة، وشراء توت أزرق وبروكلي طازج للوجبات.',
      spaceId: 'home',
      priority: 'high',
      status: 'TODO',
      isCompleted: false,
      dueDate: todayStr,
      scheduledTime: '16:30',
      estimatedMinutes: 30,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'task-home-fridge-clean',
      title: 'جرد وتنظيم الثلاجة والتأكد من تواريخ الصلاحية',
      spaceId: 'home',
      priority: 'medium',
      status: 'TODO',
      isCompleted: false,
      dueDate: todayStr,
      estimatedMinutes: 15,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  for (const t of demoHomeTasks) {
    await database.tasks.put(t);
  }

  // 8. Personal Nutrition Plan
  const calcPastDateStr = (daysAgo: number): string => {
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    return getLocalDateString(d);
  };

  const demoMealSlots: NutritionMealSlot[] = [
    {
      id: 'slot-breakfast',
      label: 'الإفطار الصحي (08:00)',
      items: [
        {
          id: 'item-nut-oats',
          text: 'طبق شوفان بالتوت والمكسرات والعسل',
          recipeId: 'rec-demo-oats',
          recipeTitleSnapshot: 'شوفان بالتوت والمكسرات والعسل',
          personalQuantity: 'طبق متوسط (حوالي 420 سعرة)',
        },
        {
          id: 'item-nut-eggs',
          text: '2 بيضة مسلوقة',
          personalQuantity: '2 حبة متوسطة',
        },
      ],
    },
    {
      id: 'slot-lunch',
      label: 'الغداء المتكامل (14:00)',
      items: [
        {
          id: 'item-nut-chicken',
          text: 'صدر دجاج مشوي مع كينوا وخضار سوتيه',
          recipeId: 'rec-demo-chicken-quinoa',
          recipeTitleSnapshot: 'صدر دجاج مشوي مع كينوا وخضار سوتيه',
          personalQuantity: '200 جم دجاج + 120 جم كينوا',
        },
      ],
    },
    {
      id: 'slot-snack',
      label: 'سناك بعد التمرين (17:00)',
      items: [
        {
          id: 'item-nut-shake',
          text: 'سموذي البروتين بالموز وزبدة الفول السوداني',
          recipeId: 'rec-demo-protein-shake',
          recipeTitleSnapshot: 'سموذي البروتين بالموز وزبدة الفول السوداني',
          personalQuantity: 'كوب كبير بارد (حوالي 320 سعرة)',
        },
      ],
    },
    {
      id: 'slot-dinner',
      label: 'العشاء الخفيف (20:30)',
      items: [
        {
          id: 'item-nut-salad',
          text: 'سلطة يونانية كلاسيكية بالفيتا وزيت الزيتون',
          recipeId: 'rec-demo-greek-salad',
          recipeTitleSnapshot: 'سلطة يونانية كلاسيكية بجبن الفيتا وزيت الزيتون',
          personalQuantity: 'طبق سلطة كبير مشبع',
        },
      ],
    },
  ];

  const demoDailyLogs: NutritionDailyLog[] = [
    { id: 'log-nut-5', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(5), status: 'adhered', note: 'التزام كامل بجميع الوجبات وشرب 3.5 لتر ماء.', updatedAt: nowIso },
    { id: 'log-nut-4', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(4), status: 'adhered', note: 'يوم ممتاز وطاقة عالية في التمرين.', updatedAt: nowIso },
    { id: 'log-nut-3', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(3), status: 'partial', note: 'أكلت تمر إضافي مع القهوة العصر.', updatedAt: nowIso },
    { id: 'log-nut-2', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(2), status: 'adhered', note: 'التزام دقيق وتناول الوجبات في أوقاتها.', updatedAt: nowIso },
    { id: 'log-nut-1', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(1), status: 'adhered', note: 'شبع وراحة في الهضم بدون أي خمول.', updatedAt: nowIso },
  ];

  const demoWeightLogs: WeightLog[] = [
    { id: 'w-log-1', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(14), weight: 79.5, unit: 'kg', note: 'بداية الالتزام بالخطة', updatedAt: nowIso },
    { id: 'w-log-2', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(10), weight: 79.1, unit: 'kg', updatedAt: nowIso },
    { id: 'w-log-3', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(6), weight: 78.6, unit: 'kg', updatedAt: nowIso },
    { id: 'w-log-4', planId: 'plan-demo-nutrition-active', date: calcPastDateStr(2), weight: 78.1, unit: 'kg', updatedAt: nowIso },
    { id: 'w-log-5', planId: 'plan-demo-nutrition-active', date: todayStr, weight: 77.8, unit: 'kg', note: 'نزول 1.7 كجم دهون وصحة ممتازة', updatedAt: nowIso },
  ];

  const demoNutritionPlan: NutritionPlan = {
    id: 'plan-demo-nutrition-active',
    name: 'نظام التنشيف وبناء العضلات المتوازن (2000 سعرة)',
    description: 'خطة غذائية متوازنة عالية البروتين لتغذية العضلات والمساعدة على خسارة الدهون تدريجياً.',
    displayMode: 'meals',
    isActive: true,
    isArchived: false,
    trackingEnabled: true,
    weightTrackingEnabled: true,
    meals: demoMealSlots,
    writtenContent: `نظام التنشيف وبناء العضلات المتوازن (2000 سعرة):
- الإفطار: طبق شوفان بحليب اللوز مع التوت والمكسرات + بيضتان مسلوقتان.
- الغداء: 200 جم صدر دجاج مشوي مع كينوا مسلوقة وخضار سوتيه.
- سناك بعد التمرين: سموذي بروتين بموزة وزبدة فول سوداني طبيعية.
- العشاء: سلطة يونانية منعشة بجبن الفيتا وزيت الزيتون البكر.
- إرشادات عامة: شرب ما لا يقل عن 3.5 لتر ماء على مدار اليوم، والابتعاد عن السكر المكرر والمشروبات الغازية.`,
    rulesAndNotes: 'الالتزام بشرب الماء الكافي وتقسيم الوجبات كل 3-4 ساعات لثبات معدل الأيض.',
    dailyLogs: demoDailyLogs,
    weightLogs: demoWeightLogs,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const demoKetoPlan: NutritionPlan = {
    id: 'plan-demo-keto-alternate',
    name: 'نظام الكيتو دايت السريع (نظام مكتوب تجريبي)',
    description: 'نظام عالي الدهون ومنخفض الكربوهيدرات لإعادة تنشيط حرق الدهون.',
    displayMode: 'written',
    isActive: false,
    isArchived: false,
    trackingEnabled: true,
    weightTrackingEnabled: true,
    meals: [],
    writtenContent: `نظام الكيتو التجريبي:
- الهدف: إبقاء الكربوهيدرات الصافية أقل من 25 جم يومياً.
- التركيز على: البيض، زيت الزيتون، الأفوكادو، المكسرات، لحم البقر، وسمك السلمون.
- الممنوعات: الخبز، الأرز، السكر، والحلويات.
- شرب ماء كافٍ مع إضافة أملاح إلكترولايت طبيعية.`,
    rulesAndNotes: 'مراقبة مستوى الكيتونات وتناول المغنيسيوم والبوتاسيوم.',
    dailyLogs: [],
    weightLogs: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await database.nutritionPlans.put(demoNutritionPlan);
  await database.nutritionPlans.put(demoKetoPlan);

  // 9. Health Tasks
  const demoHealthTasks: LifeTask[] = [
    {
      id: 'task-hlth-water',
      title: 'شرب 3.5 لتر ماء على مدار اليوم',
      description: 'توزيع شرب الماء: كوبين كل ساعتين للحفاظ على ترطيب الجسم والنشاط.',
      spaceId: 'health',
      priority: 'high',
      status: 'TODO',
      isCompleted: false,
      dueDate: todayStr,
      isRecurring: true,
      recurrenceRule: 'daily',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'task-hlth-vitamins',
      title: 'تناول فيتامين د وأوميغا 3 بعد وجبة الإفطار',
      spaceId: 'health',
      priority: 'medium',
      status: 'TODO',
      isCompleted: false,
      dueDate: todayStr,
      scheduledTime: '08:45',
      estimatedMinutes: 5,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'task-hlth-walk',
      title: 'المشي الخفيف في الهواء الطلق لمدة 20 دقيقة بعد الغداء',
      spaceId: 'health',
      priority: 'medium',
      status: 'TODO',
      isCompleted: false,
      dueDate: todayStr,
      scheduledTime: '15:00',
      estimatedMinutes: 20,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  for (const t of demoHealthTasks) {
    await database.tasks.put(t);
  }

  return {
    exercisesCount: demoExercises.length,
    plansCount: 2,
    schedulesCount: demoSchedules.length,
    logsCount: demoWorkoutLogs.length,
    nutritionPlansCount: 2,
    recipesCount: demoRecipes.length,
    inventoryCount: demoInventory.length,
    tasksCount: demoHomeTasks.length + demoHealthTasks.length,
  };
}
