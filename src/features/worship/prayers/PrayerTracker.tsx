import { workspaceStorage } from '../../../db/workspaceScope';
import React, { useState, useEffect } from 'react';
import { Check, Sparkles, Moon, Sun, Sunrise, Sunset, Award, MapPin, Navigation, Clock } from 'lucide-react';
import confetti from 'canvas-confetti';
import { getTodayDateString } from '../../../db/worshipQueries';
import { 
  calculatePrayerTimes, 
  formatPrayerTime, 
  getNextPrayerInfo, 
  PRESET_CITIES, 
  getSavedLocation, 
  saveLocation, 
  CityOption, 
  NextPrayerInfo, 
  PrayerTimesResult 
} from './prayerTimesEngine';

interface PrayerItem {
  id: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  name: string;
  icon: React.ReactNode;
  timeHint: string;
  sunnahHint: string;
}

const PRAYERS: PrayerItem[] = [
  { id: 'fajr', name: 'الفجر', icon: <Sunrise className="w-4 h-4 text-warning-text" />, timeHint: 'الفجر الصادق', sunnahHint: 'ركعتان قبل الفجر (خير من الدنيا)' },
  { id: 'dhuhr', name: 'الظهر', icon: <Sun className="w-4 h-4 text-warning-base" />, timeHint: 'زوال الشمس', sunnahHint: '٤ ركعات قبلها + ٢ بعدها' },
  { id: 'asr', name: 'العصر', icon: <Sun className="w-4 h-4 text-warning-text" />, timeHint: 'ظل كل شيء مثله', sunnahHint: '٤ ركعات قبلها مستحبة' },
  { id: 'maghrib', name: 'المغرب', icon: <Sunset className="w-4 h-4 text-danger-text" />, timeHint: 'غروب الشمس', sunnahHint: 'ركعتان بعدها' },
  { id: 'isha', name: 'العشاء', icon: <Moon className="w-4 h-4 text-info-text" />, timeHint: 'مغيب الشفق الأحمر', sunnahHint: 'ركعتان بعدها + الشفع والوتر' },
];

const NAWAFIL = [
  { id: 'duha', name: 'صلاة الضحى', description: 'صلاة الأوابين (ركعتان إلى ٨ ركعات)' },
  { id: 'witr', name: 'الشفع والوتر', description: 'خاتمة صلاة الليل' },
  { id: 'qiyam', name: 'قيام الليل', description: 'شرف المؤمن وخلوته بربه' },
];

export const PrayerTracker: React.FC = () => {
  const today = getTodayDateString();
  const storageKey = `routine_prayers_${today}`;

  // Location & Astronomical calculations
  const [locationState, setLocationState] = useState<{ city: CityOption; coords: { latitude: number; longitude: number } }>(
    getSavedLocation
  );
  const [prayerTimes, setPrayerTimes] = useState<PrayerTimesResult>(() =>
    calculatePrayerTimes(locationState.coords, new Date(), locationState.city.method)
  );
  const [nextPrayer, setNextPrayer] = useState<NextPrayerInfo>(() =>
    getNextPrayerInfo(locationState.coords, locationState.city.method)
  );
  const [isLocating, setIsLocating] = useState(false);

  // Prayer state: Record<prayerId, { fard: boolean; jamaah: boolean; sunnah: boolean }>
  const [prayerState, setPrayerState] = useState<Record<string, { fard: boolean; jamaah: boolean; sunnah: boolean }>>(() => {
    try {
      const saved = workspaceStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [nawafilState, setNawafilState] = useState<Record<string, boolean>>(() => {
    try {
      const saved = workspaceStorage.getItem(`${storageKey}_nawafil`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Re-calculate times when location changes
  useEffect(() => {
    const times = calculatePrayerTimes(locationState.coords, new Date(), locationState.city.method);
    const next = getNextPrayerInfo(locationState.coords, locationState.city.method);
    setPrayerTimes(times);
    setNextPrayer(next);
  }, [locationState]);

  // Periodic update for next prayer countdown every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setNextPrayer(getNextPrayerInfo(locationState.coords, locationState.city.method));
    }, 30000);
    return () => clearInterval(interval);
  }, [locationState]);

  useEffect(() => {
    workspaceStorage.setItem(storageKey, JSON.stringify(prayerState));
  }, [prayerState, storageKey]);

  useEffect(() => {
    workspaceStorage.setItem(`${storageKey}_nawafil`, JSON.stringify(nawafilState));
  }, [nawafilState, storageKey]);

  const handleCityChange = (cityId: string) => {
    const found = PRESET_CITIES.find(c => c.id === cityId);
    if (found) {
      saveLocation(cityId);
      setLocationState({ city: found, coords: { latitude: found.latitude, longitude: found.longitude } });
    }
  };

  const handleDetectGPS = () => {
    if (!navigator.geolocation) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          cityName: 'موقعي الحالي',
        };
        saveLocation('custom', coords);
        setLocationState({
          city: {
            id: 'custom',
            name: 'موقعي الحالي',
            country: '',
            latitude: coords.latitude,
            longitude: coords.longitude,
            method: 'Egyptian',
          },
          coords,
        });
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
      },
      { timeout: 8000 }
    );
  };

  const toggleFard = (id: string) => {
    setPrayerState((prev) => {
      const current = prev[id] || { fard: false, jamaah: false, sunnah: false };
      const nextFard = !current.fard;
      const updated = {
        ...prev,
        [id]: {
          ...current,
          fard: nextFard,
          jamaah: nextFard ? current.jamaah : false,
        },
      };

      const allDone = PRAYERS.every((p) => (p.id === id ? nextFard : prev[p.id]?.fard));
      if (allDone) {
        try {
          confetti({
            particleCount: 70,
            spread: 70,
            origin: { y: 0.6 },
          });
        } catch {}
      }

      return updated;
    });
  };

  const toggleJamaah = (id: string) => {
    setPrayerState((prev) => {
      const current = prev[id] || { fard: false, jamaah: false, sunnah: false };
      return {
        ...prev,
        [id]: {
          ...current,
          fard: true,
          jamaah: !current.jamaah,
        },
      };
    });
  };

  const toggleSunnah = (id: string) => {
    setPrayerState((prev) => {
      const current = prev[id] || { fard: false, jamaah: false, sunnah: false };
      return {
        ...prev,
        [id]: {
          ...current,
          sunnah: !current.sunnah,
        },
      };
    });
  };

  const toggleNafl = (id: string) => {
    setNawafilState((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const fardCompletedCount = PRAYERS.filter((p) => prayerState[p.id]?.fard).length;
  const jamaahCompletedCount = PRAYERS.filter((p) => prayerState[p.id]?.jamaah).length;

  return (
    <div className="max-w-2xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xl">🕌</span>
            <h1 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal']">
              متابعة الصلوات الخمس والسنن
            </h1>
          </div>
          <p className="text-xs text-text-muted">
            «إن الصلاة كانت على المؤمنين كتاباً موقوتاً» - حساب فلكي دقيق وفق التوقيت المحلي
          </p>
        </div>

        {/* Status Score */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3.5 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
            <Award className="w-4 h-4" />
            <span>{fardCompletedCount} / 5 فرائض {jamaahCompletedCount > 0 ? `(${jamaahCompletedCount} جماعة)` : ''}</span>
          </div>
        </div>
      </div>

      {/* Next Prayer Glowing Hero Card */}
      <div className="worship-card rounded-3xl p-5 sm:p-6 border border-space-border shadow-[var(--shadow-card)] relative overflow-hidden space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-space-soft border border-space-border text-space-text flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-space-text font-bold uppercase tracking-wide">الصلاة القادمة</span>
                <span className="text-xs text-text-muted">•</span>
                <span className="text-xs text-text-secondary font-bold font-['Inter']">
                  {formatPrayerTime(nextPrayer.time)}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal']">
                صلاة {nextPrayer.name}
              </h2>
            </div>
          </div>

          {/* Countdown badge */}
          <div className="self-start sm:self-auto bg-space-soft border border-space-border px-3.5 py-2 rounded-2xl text-left">
            <span className="block text-[10px] text-space-text opacity-80 font-bold">الوقت المتبقي</span>
            <span className="text-sm sm:text-base font-black text-space-text font-['Tajawal']">
              {nextPrayer.diffHours > 0 ? `${nextPrayer.diffHours} س و ` : ''}
              {nextPrayer.diffMinutes % 60} دقيقة
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2 rounded-full bg-bg-subtle overflow-hidden">
          <div 
            className="h-full bg-space-primary transition-all duration-700 rounded-full"
            style={{ width: `${nextPrayer.progressPercent}%` }}
          />
        </div>

        {/* Location Selector Bar */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle text-xs text-text-muted">
          <div className="flex items-center gap-1.5 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-space-text shrink-0" />
            <span className="hidden xs:inline">المدينة:</span>
            <select
              value={locationState.city.id}
              onChange={(e) => handleCityChange(e.target.value)}
              className="min-h-11 bg-bg-subtle border border-border-default rounded-xl px-2.5 py-1 text-xs text-text-primary focus:outline-none focus:border-space-primary cursor-pointer"
            >
              {PRESET_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.country})
                </option>
              ))}
              {locationState.city.id === 'custom' && (
                <option value="custom">موقعي الحالي (GPS)</option>
              )}
            </select>
          </div>

          <button
            onClick={handleDetectGPS}
            disabled={isLocating}
            title="تحديد الموقع عبر GPS"
            className="min-h-11 flex items-center gap-1.5 px-3 py-1 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-text-secondary hover:text-text-primary transition-all text-xs cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Navigation className={`w-3.5 h-3.5 text-info-text ${isLocating ? 'animate-spin' : ''}`} />
            <span>{isLocating ? 'جاري التحديد...' : 'موقعي'}</span>
          </button>
        </div>
      </div>

      {/* 5 Daily Prayers List */}
      <div className="space-y-3">
        {PRAYERS.map((prayer) => {
          const state = prayerState[prayer.id] || { fard: false, jamaah: false, sunnah: false };
          const calculatedTime = prayerTimes[prayer.id];
          const isNext = nextPrayer.id === prayer.id;

          return (
            <div
              key={prayer.id}
              className={`worship-card rounded-2xl p-4 sm:p-5 border transition-all ${
                state.fard
                  ? 'border-success-border bg-success-soft/30'
                  : isNext
                  ? 'border-space-border shadow-sm'
                  : 'border-border-default hover:border-border-strong'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Left: Name & Time */}
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleFard(prayer.id)}
                    className={`min-w-11 min-h-11 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                      state.fard
                        ? 'bg-success-base border-success-base text-on-accent shadow-sm'
                        : 'bg-bg-subtle border-border-strong text-transparent hover:border-space-primary'
                    }`}
                  >
                    <Check className={`w-5 h-5 stroke-[3] ${state.fard ? 'block' : 'hidden'}`} />
                  </button>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-black text-text-primary font-['Tajawal']">
                        صلاة {prayer.name}
                      </h3>
                      <span className="p-1 rounded-lg bg-bg-subtle border border-border-default">
                        {prayer.icon}
                      </span>
                      {calculatedTime && (
                        <span className="px-2 py-0.5 rounded-lg bg-space-soft border border-space-border text-space-text font-bold text-xs font-['Inter']">
                          {formatPrayerTime(calculatedTime)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-muted mt-0.5">
                      {prayer.sunnahHint}
                    </p>
                  </div>
                </div>

                {/* Right: Sub-Checkboxes (Jamaah & Sunnah) */}
                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0 pt-2 sm:pt-0">
                  <button
                    onClick={() => toggleJamaah(prayer.id)}
                    className={`min-h-11 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer ${
                      state.jamaah
                        ? 'bg-space-soft border-space-border text-space-text'
                        : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Check className={`w-3 h-3 ${state.jamaah ? 'opacity-100' : 'opacity-30'}`} />
                    <span>في جماعة</span>
                  </button>

                  <button
                    onClick={() => toggleSunnah(prayer.id)}
                    className={`min-h-11 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer ${
                      state.sunnah
                        ? 'bg-success-soft border-success-border text-success-text'
                        : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Check className={`w-3 h-3 ${state.sunnah ? 'opacity-100' : 'opacity-30'}`} />
                    <span>السنة الراتبة</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Nawafil Section */}
      <div className="worship-card rounded-3xl p-5 sm:p-6 border border-border-default space-y-4">
        <h3 className="text-sm font-black text-text-primary font-['Tajawal'] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-warning-text" />
          <span>النوافل والسنن المستحبة</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {NAWAFIL.map((nafl) => {
            const isDone = !!nawafilState[nafl.id];
            return (
              <div
                key={nafl.id}
                onClick={() => toggleNafl(nafl.id)}
                className={`min-h-11 p-3.5 rounded-2xl border transition-all cursor-pointer select-none ${
                  isDone
                    ? 'bg-warning-soft border-warning-border text-warning-text'
                    : 'bg-bg-subtle border-border-default hover:bg-bg-surface-elevated text-text-primary'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-bold">{nafl.name}</span>
                  <div
                    className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                      isDone ? 'bg-warning-base border-warning-base text-on-accent' : 'border-border-strong'
                    }`}
                  >
                    {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>
                <p className="text-[11px] text-text-muted line-clamp-1">{nafl.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
