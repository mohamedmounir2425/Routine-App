import React, { useMemo, useState } from 'react';
import { Button, Drawer, Select, message } from 'antd';
import { Clock, MapPin, Navigation } from 'lucide-react';
import {
  PRESET_CITIES,
  calculatePrayerTimes,
  formatPrayerTime,
  getNextPrayerInfo,
  saveLocation,
} from '../prayers/prayerTimesEngine';
import { updateWorshipSettings } from '../data/worshipRepository';
import { useWorshipData } from '../WorshipUIProvider';

interface PrayerTimesDrawerProps {
  open: boolean;
  onClose: () => void;
}

const PRAYER_LIST = [
  { id: 'fajr' as const, label: 'الفجر', hint: 'ركعتان سنة قبلها' },
  { id: 'dhuhr' as const, label: 'الظهر', hint: '4 قبلها + 2 بعدها' },
  { id: 'asr' as const, label: 'العصر', hint: 'أربع ركعات مستحبة قبلها' },
  { id: 'maghrib' as const, label: 'المغرب', hint: 'ركعتان سنة بعدها' },
  { id: 'isha' as const, label: 'العشاء', hint: 'ركعتان بعدها + الوتر' },
];

export const PrayerTimesDrawer: React.FC<PrayerTimesDrawerProps> = ({ open, onClose }) => {
  const { snapshot, refresh } = useWorshipData();
  const [locating, setLocating] = useState(false);

  const coords = useMemo(
    () => ({
      latitude: snapshot?.settings.prayerLatitude ?? 30.0444,
      longitude: snapshot?.settings.prayerLongitude ?? 31.2357,
    }),
    [snapshot]
  );

  const method = snapshot?.settings.calculationMethod ?? 'Egyptian';
  const times = useMemo(() => calculatePrayerTimes(coords, new Date(), method), [coords, method]);
  const nextPrayer = useMemo(() => getNextPrayerInfo(coords, method), [coords, method]);

  const handleCityChange = async (cityId: string) => {
    const preset = PRESET_CITIES.find((c) => c.id === cityId);
    if (!preset) return;
    saveLocation(preset.id);
    await updateWorshipSettings({
      prayerCity: preset.id,
      prayerLatitude: preset.latitude,
      prayerLongitude: preset.longitude,
      calculationMethod: preset.method,
    });
    await refresh();
    message.success(`تم تحديث مواقيت الصلاة لمدينة ${preset.name}`);
  };

  const handleGPS = () => {
    if (!navigator.geolocation) {
      message.warning('المتصفح لا يدعم تحديد الموقع تلقائياً');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        saveLocation('custom', {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          cityName: 'موقعي الحالي',
        });
        await updateWorshipSettings({
          prayerCity: 'custom',
          prayerLatitude: pos.coords.latitude,
          prayerLongitude: pos.coords.longitude,
        });
        await refresh();
        setLocating(false);
        message.success('تم تحديث المواقيت حسب موقعك الحالي');
      },
      () => {
        setLocating(false);
        message.error('تعذر تحديد الموقع، اختر المدينة يدوياً');
      },
      { timeout: 8000 }
    );
  };

  return (
    <Drawer
      title={
        <div className="flex items-center gap-2 font-['Tajawal'] font-black">
          <Clock className="w-4 h-4 text-emerald-500" />
          <span>مواقيت الصلاة اليوم</span>
        </div>
      }
      placement="left"
      open={open}
      onClose={onClose}
      width={360}
    >
      <div className="space-y-4">
        {/* Next prayer banner */}
        <div
          className="rounded-2xl p-4 space-y-1.5"
          style={{
            background: 'var(--w-emerald-soft)',
            border: '1px solid var(--w-emerald-border)',
          }}
        >
          <div className="text-xs font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
            الصلاة القادمة
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-black" style={{ color: 'var(--w-text)' }}>
              {nextPrayer.name}
            </span>
            <span className="text-sm font-mono font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
              {formatPrayerTime(nextPrayer.time)}
            </span>
          </div>
          <div className="text-xs" style={{ color: 'var(--w-text-muted)' }}>
            المتبقي: {nextPrayer.diffHours > 0 ? `${nextPrayer.diffHours} ساعة و ` : ''}
            {nextPrayer.diffMinutes % 60} دقيقة
          </div>
        </div>

        {/* All 5 times */}
        <div className="space-y-2">
          {PRAYER_LIST.map((p) => {
            const isNext = nextPrayer.id === p.id;
            return (
              <div
                key={p.id}
                className="rounded-2xl px-3.5 py-3 flex items-center justify-between"
                style={{
                  background: isNext ? 'var(--w-gold-soft)' : 'var(--w-surface-inset)',
                  border: `1px solid ${isNext ? 'var(--w-gold-border)' : 'var(--w-border)'}`,
                }}
              >
                <div>
                  <div className="text-sm font-black" style={{ color: 'var(--w-text)' }}>
                    {p.label}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                    {p.hint}
                  </div>
                </div>
                <span className="text-sm font-mono font-bold" style={{ color: 'var(--w-text)' }}>
                  {formatPrayerTime(times[p.id])}
                </span>
              </div>
            );
          })}
        </div>

        {/* City Selector */}
        <div className="pt-2 space-y-2 border-t" style={{ borderColor: 'var(--w-border)' }}>
          <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--w-text-muted)' }}>
            <MapPin className="w-3.5 h-3.5" />
            <span>المدينة والموقع</span>
          </div>
          <div className="flex items-center gap-2">
            <Select
              className="flex-1"
              value={
                PRESET_CITIES.some((c) => c.id === snapshot?.settings.prayerCity)
                  ? snapshot?.settings.prayerCity
                  : 'custom'
              }
              onChange={handleCityChange}
              options={[
                ...PRESET_CITIES.map((c) => ({ value: c.id, label: `${c.name} (${c.country})` })),
                ...(snapshot?.settings.prayerCity === 'custom'
                  ? [{ value: 'custom', label: 'موقعي الحالي (GPS)' }]
                  : []),
              ]}
            />
            <Button
              icon={<Navigation className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />}
              loading={locating}
              onClick={handleGPS}
            >
              موقعي
            </Button>
          </div>
        </div>
      </div>
    </Drawer>
  );
};
