import { HomeFieldGrid } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { AutoComplete, Checkbox as HomeCheckbox, DatePicker, InputNumber, Select } from 'antd';
import dayjs from 'dayjs';
import { HomeInput as HomeTextField, HomeTextArea } from '../components/HomeInputs';
import { HomeConfirm } from '../HomeConfirm';
import { useEffect, useState } from 'react';
import { HomeModal } from '../components/HomeModal';
import { X } from 'lucide-react';
import { db } from '../../../db/database';
import { normalizeFoodText } from '../recipes/recipeModel';
import { emptyInventory, INVENTORY_LOCATIONS, numericInput, type InventoryDraft, type InventoryItem, type InventoryMode } from './inventoryModel';
import { deleteInventory, saveInventoryBatch } from './inventoryRepository';
import { saveHouseholdItem } from './householdItemRepository';
import type { HouseholdItem } from './householdItemModel';

export function InventoryDialog({ original, onClose, onSaved }: { original?: InventoryItem; onClose: () => void; onSaved: (text: string) => void }) {
  const [draft, setDraft] = useState<InventoryDraft>(original ?? emptyInventory());
  const [quantity, setQuantity] = useState(original?.quantity?.toString() ?? '');
  const [catalogItem, setCatalogItem] = useState<HouseholdItem | undefined>(undefined);
  const [targetQuantity, setTargetQuantity] = useState<number | null>(null);
  const [estimatedUnitPrice, setEstimatedUnitPrice] = useState<number | null>(null);
  const [mode, setMode] = useState<InventoryMode>('count');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<'close' | 'delete' | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      if (!original) return;
      const found = original.householdItemId
        ? await db.householdItems.get(original.householdItemId)
        : await db.householdItems.where('normalizedName').equals(normalizeFoodText(original.name)).first();
      if (active && found) {
        setCatalogItem(found);
        setTargetQuantity(found.targetQuantity);
        setEstimatedUnitPrice(found.estimatedUnitPrice);
      }
    };
    void loadCatalog();
    return () => { active = false; };
  }, [original]);

  const update = <K extends keyof InventoryDraft>(key: K, value: InventoryDraft[K]) => { setDraft(current => ({ ...current, [key]: value })); setDirty(true); };
  const close = () => { if (!busy) { if (dirty) setConfirmation('close'); else onClose(); } };
  const submit = async () => {
    if (busy) return; setError(''); setBusy(true);
    try {
      const parsed = numericInput(quantity);
      const [saved] = await saveInventoryBatch([{ draft: { ...draft, quantity: parsed, state: parsed === 0 ? 'out' : parsed !== null ? draft.state === 'low' ? 'low' : 'available' : draft.state }, original, mode }]);
      if (saved && (targetQuantity !== null || estimatedUnitPrice !== null || catalogItem)) {
        const linked = saved.householdItemId ? await db.householdItems.get(saved.householdItemId) : catalogItem;
        if (linked) {
          await saveHouseholdItem(
            {
              name: linked.name,
              category: draft.category || linked.category,
              defaultUnit: draft.unit || linked.defaultUnit,
              lowThreshold: draft.lowThreshold ?? linked.lowThreshold,
              targetQuantity,
              estimatedUnitPrice,
            },
            linked
          );
        }
      }
      onSaved('تم حفظ الصنف وسجل التغيير.');
      onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحفظ.'); } finally { setBusy(false); }
  };
  return <><HomeModal open={true} onClose={close} title={original ? 'تحديث الصنف' : 'إضافة صنف'} width={680} className="inventory-dialog bg-home-panel border border-solid border-home-border flex flex-col overflow-hidden" onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); void submit(); } }}>
    <header className="inventory-dialog-header [.home-theme_&]:!bg-home-panel [.home-theme_&]:!shadow-none flex justify-between gap-3 border-b border-solid border-b-home-border p-[18px_22px] max-[600.01px]:p-3.5"><div><h2>{original ? 'تحديث الصنف' : 'إضافة صنف'}</h2><p>اترك الكمية فارغة إذا كانت غير معروفة. لكل دفعة ذات صلاحية مختلفة سجل منفصل.</p></div><HomeButton icon={<X size={20} />} className="home-icon-button w-11 h-11 grid place-items-center bg-transparent border border-solid border-transparent rounded-home-control text-home-muted hover:bg-home-raised hover:text-home-text" type="button" disabled={busy} onClick={close} aria-label="إغلاق"></HomeButton></header>
    <form id="inventory-form" className="inventory-dialog-body p-[16px_22px] overflow-y-auto overscroll-contain flex flex-col gap-3.5 min-h-0 flex-1 max-[600.01px]:p-3.5" onSubmit={event => { event.preventDefault(); void submit(); }}>
      {original && <div className="home-list-filters flex gap-2 mb-4 overflow-x-auto p-0.5 [&_button]:flex [&_button]:items-center [&_button]:gap-1.5 [&_button]:whitespace-nowrap [&_button]:min-h-9.5 [&_button]:p-[7px_14px] [&_button]:rounded-[10px] [&_button]:border [&_button]:border-solid [&_button]:border-home-border [&_button]:text-home-muted [&_button]:bg-transparent [&_button]:text-[12.5px] [&_button]:font-semibold [&_button[aria-pressed='true']]:text-home-green-text [&_button[aria-pressed='true']]:bg-home-green-bg [&_button[aria-pressed='true']]:border-home-green-border [&_button[aria-pressed='true']]:font-bold [&_span]:text-[11.5px] [&_span]:opacity-[.9] max-[600.01px]:[&_button]:p-[8px_11px] max-[600.01px]:[&_button]:text-[12px] max-[600.01px]:[&_button]:gap-1.5 max-[700.01px]:[.inventory-library_&]:overflow-x-auto max-[700.01px]:[.inventory-library_&]:flex-nowrap" aria-label="نوع التغيير">{([{ id: 'count', label: 'جرد الموجود الآن' }, { id: 'purchase', label: 'إضافة مشتريات' }, { id: 'edit', label: 'تصحيح البيانات' }] as const).map(item => <HomeButton key={item.id} type="button" aria-pressed={mode === item.id} onClick={() => { setMode(item.id); if (item.id === 'purchase') { setQuantity(''); update('state', 'available'); } else setQuantity(original?.quantity?.toString() ?? ''); }}>{item.label}</HomeButton>)}</div>}
      <p className="home-muted">{!original ? 'ابدأ باسم الصنف ومكانه. الكمية والتفاصيل الأخرى اختيارية إذا لم تعرفها الآن.' : mode === 'purchase' ? 'الكمية المدخلة تضاف للموجود، بشرط معرفة الكمية السابقة وتطابق الوحدة.' : mode === 'count' ? 'الكمية المدخلة تستبدل آخر كمية مسجلة. الأصناف الأخرى لا تتغير.' : 'تصحيح البيانات لا يغيّر تاريخ آخر جرد.'}</p>
      <HomeFieldGrid className="inventory-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1">
        <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">الصنف العام<HomeTextField autoFocus required maxLength={160} value={draft.name} onChange={event => update('name', event.target.value)} placeholder="مثل لبن أو أرز" /></label>
        <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">الماركة (اختياري)<HomeTextField maxLength={120} value={draft.brand ?? ''} onChange={event => update('brand', event.target.value)} placeholder="مثل جهينة، المراعي…" /></label>
      </HomeFieldGrid>
      <HomeFieldGrid className="inventory-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1"><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">{mode === 'purchase' ? 'الكمية المشتراة' : 'الكمية الموجودة'}<HomeTextField inputMode="decimal" value={quantity} onChange={event => { setQuantity(event.target.value); setDirty(true); }} placeholder="غير معروفة" /></label><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">الوحدة<AutoComplete aria-label="وحدة الصنف" value={draft.unit} onChange={value=>update('unit',value)} options={['كيلو','جرام','لتر','كيس','قطعة','علبة','برطمان'].map(value=>({value}))} placeholder="اختر أو اكتب الوحدة" /></label></HomeFieldGrid>
      {!quantity.trim() && mode !== 'purchase' && <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">حالة الكمية<Select aria-label="حالة الكمية" value={draft.state} onChange={value => update('state', value)} options={[{value:'unknown',label:'غير معروفة'},{value:'available',label:'موجود'},{value:'low',label:'قليل'},{value:'out',label:'نفد'}]} /></label>}
      <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">المكان<Select aria-label="مكان الصنف" value={draft.location} onChange={value=>update('location',value)} options={[...new Set([...INVENTORY_LOCATIONS,draft.location])].map(value=>({value,label:value}))} /></label>
      <details className="inventory-extra" open={!!original}><summary>الصلاحية والتنبيهات وتفاصيل إضافية (اختياري)</summary><div className="inventory-extra-body"><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">التصنيف<HomeTextField maxLength={120} value={draft.category} onChange={event=>update('category',event.target.value)} placeholder="ألبان، خضروات…" /></label>
      <HomeFieldGrid className="inventory-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1">
        <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">
          تاريخ الصلاحية
          <DatePicker
            className="w-full"
            format="YYYY-MM-DD"
            placeholder="اختر تاريخ الصلاحية"
            value={draft.expiresOn ? dayjs(draft.expiresOn, 'YYYY-MM-DD') : null}
            onChange={d => update('expiresOn', d ? d.format('YYYY-MM-DD') : null)}
          />
        </label>
        <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">
          التنبيه عند كمية
          <InputNumber
            className="w-full!"
            min={0}
            step={0.5}
            value={draft.lowThreshold}
            onChange={val => update('lowThreshold', typeof val === 'number' ? val : null)}
            placeholder="بنفس وحدة الصنف"
          />
        </label>
      </HomeFieldGrid>
      <HomeFieldGrid className="inventory-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1">
        <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">
          حد الكفاية في البيت (Par Level)
          <InputNumber
            className="w-full!"
            min={0}
            step={0.5}
            value={targetQuantity}
            onChange={val => { setTargetQuantity(typeof val === 'number' ? val : null); setDirty(true); }}
            placeholder="العدد المفروض وجوده دائماً"
          />
        </label>
        <label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">
          السعر التقديري للوحدة (ج.م)
          <InputNumber
            className="w-full!"
            min={0}
            step={5}
            value={estimatedUnitPrice}
            onChange={val => { setEstimatedUnitPrice(typeof val === 'number' ? val : null); setDirty(true); }}
            placeholder="لتقدير تكلفة النواقص"
          />
        </label>
      </HomeFieldGrid>
      <div className="recipe-checks flex flex-wrap gap-4 text-[13px] font-semibold [&_label]:inline-flex [&_label]:items-center [&_label]:gap-1.5 [&_label]:cursor-pointer"><label><HomeCheckbox  checked={draft.useFirst} onChange={event => update('useFirst', event.target.checked)} /> استخدم أولًا</label><label><HomeCheckbox  checked={draft.approximate} onChange={event => update('approximate', event.target.checked)} /> الكمية تقريبية</label></div>
      <details><summary>حجم العبوة وملاحظات</summary><HomeFieldGrid className="inventory-two-columns grid grid-cols-2 gap-3 max-[600.01px]:grid-cols-1"><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">حجم العبوة<HomeTextField type="number" min={0.001} step="any" value={draft.packageSize ?? ''} onChange={event => update('packageSize', event.target.value === '' ? null : Number(event.target.value))} placeholder="مثال: ٠٫٥" /></label><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">وحدة حجم العبوة<HomeTextField value={draft.packageUnit} onChange={event => update('packageUnit', event.target.value)} maxLength={120} placeholder="كيلو" /></label></HomeFieldGrid><label className="inventory-field flex flex-col gap-1.5 text-[13px] font-semibold">ملاحظات<HomeTextArea rows={2} value={draft.notes} maxLength={4000} onChange={event => update('notes', event.target.value)} /></label></details>
      </div></details>
      {original && <details><summary>سجل الجرد والتغييرات ({original.history.length})</summary><p className="home-muted">الفروق تقديرية، ولا تثبت الاستهلاك الفعلي مع وجود مشتريات أو هدر غير مسجلين.</p><ol className="inventory-history">{[...original.history].reverse().map(entry => <li key={entry.id}><strong>{entry.kind === 'count' ? 'جرد' : entry.kind === 'purchase' ? 'مشتريات' : 'تصحيح'}</strong><span>{new Date(entry.at).toLocaleString('ar-EG')} · {entry.before ?? 'غير معروف'} ← {entry.after ?? 'غير معروف'} {entry.unit}</span>{entry.delta !== null && <small>فرق مسجل: {entry.delta > 0 ? '+' : ''}{entry.delta} {entry.unit}</small>}</li>)}</ol></details>}
    </form><footer className="inventory-dialog-footer p-[14px_22px] border-t border-solid border-t-home-border shrink-0 flex flex-col gap-2.5 max-[600.01px]:p-[12px_14px_max(12px,env(safe-area-inset-bottom))]">{error && <p className="home-error p-[12px_16px] border border-solid border-home-border rounded-home-control bg-home-error-bg text-home-error-text text-[14px]" role="alert">{error}</p>}<div className="inventory-footer-buttons flex gap-[9px] flex-wrap items-center"><HomeButton variant="primary" type="submit" form="inventory-form" className="home-primary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-button border border-solid border-home-button text-home-button-text hover:bg-home-button-hover [.home-quick-add_&]:min-h-9 [.home-quick-add_&]:p-[6px_14px] [.home-quick-add_&]:rounded-[10px] [.home-quick-add_&]:text-[13px] max-[600.01px]:[.home-inline-empty_&]:w-full max-[600.01px]:[.home-quick-add_&]:p-[10px_12px]" disabled={busy}>حفظ</HomeButton><HomeButton variant="secondary" type="button" className="home-secondary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px]" onClick={close} disabled={busy}>إلغاء</HomeButton>{original && <HomeButton variant="secondary" type="button" className="home-secondary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px]" onClick={() => setConfirmation('delete')}>حذف الصنف</HomeButton>}</div></footer>
  </HomeModal><HomeConfirm open={!!confirmation} busy={busy} title={confirmation === 'delete' ? 'حذف الصنف وسجله؟' : 'تغييرات غير محفوظة'} description={confirmation === 'delete' ? 'سيُحذف الصنف وسجل الجرد الخاص به. يمكنك تسجيل النفاد بدلًا من الحذف للاحتفاظ بالسجل.' : 'لم تحفظ تغييرات هذا الصنف بعد. يمكنك متابعة الإدخال أو تجاهل التغييرات والإغلاق.'} confirmText={confirmation === 'delete' ? 'حذف الصنف' : 'تجاهل وإغلاق'} onCancel={() => setConfirmation(null)} onConfirm={async () => { if (confirmation === 'close') { onClose(); return; } if (!original || busy) return; setBusy(true); try { await deleteInventory(original); onSaved('تم حذف الصنف.'); onClose(); } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحذف.'); setConfirmation(null); } finally { setBusy(false); } }} /></>;
}
