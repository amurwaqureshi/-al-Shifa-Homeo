import React, { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Field, Badge, inputClass } from '../../design-system/primitives.jsx';
import { parseFirstNumeric } from '../../domain/index.js';

function isAbnormalBp(raw) {
  const m = String(raw || '').match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (!m) return false;
  const sys = Number(m[1]);
  const dia = Number(m[2]);
  return (Number.isFinite(sys) && sys >= 140) || (Number.isFinite(dia) && dia >= 90);
}

export default function VitalsSection({ vitals, setVitals, t }) {
  const flags = useMemo(() => {
    const bp = isAbnormalBp(vitals.bp);
    const pulseVal = parseFirstNumeric(vitals.pulse);
    const pulse = pulseVal !== null && (pulseVal > 110 || pulseVal < 50);
    const tempVal = parseFirstNumeric(vitals.temp);
    const temp = tempVal !== null && tempVal >= 100.4;
    const bsrVal = parseFirstNumeric(vitals.bsr);
    const bsr = bsrVal !== null && (bsrVal >= 200 || bsrVal < 70);

    const w = parseFirstNumeric(vitals.weight);
    const h = parseFirstNumeric(vitals.heightCm);
    let bmi = null;
    if (w && h && h >= 30 && h <= 260 && w > 0 && w <= 400) {
      const m = h / 100;
      bmi = Number((w / (m * m)).toFixed(1));
    }

    return {
      bp,
      pulse,
      temp,
      bsr,
      anyAbnormal: bp || pulse || temp || bsr,
      bmi
    };
  }, [vitals.bp, vitals.pulse, vitals.temp, vitals.bsr, vitals.weight, vitals.heightCm]);

  const abnormalRing = 'border-red-400 dark:border-red-600 bg-red-50/40 dark:bg-red-950/20';

  const bmiTone =
    flags.bmi === null
      ? 'neutral'
      : flags.bmi < 18.5
      ? 'warning'
      : flags.bmi < 25
      ? 'success'
      : flags.bmi < 30
      ? 'warning'
      : 'danger';

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 items-end gap-3">
        <Field label={<span className="block truncate">{t('bp')}</span>}>
          <div className="relative">
            <input
              type="text"
              dir="ltr"
              inputMode="tel"
              enterKeyHint="next"
              autoComplete="off"
              onFocus={e => e.target.select()}
              value={vitals.bp}
              onChange={e => setVitals(v => ({ ...v, bp: e.target.value }))}
              placeholder="120/80"
              className={`${inputClass} pe-14 ${flags.bp ? abnormalRing : ''}`}
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[11px] text-slate-400 dark:text-slate-500">
              mmHg
            </span>
          </div>
        </Field>
        <Field label={<span className="block truncate">{t('pulse')}</span>}>
          <div className="relative">
            <input
              type="text"
              dir="ltr"
              inputMode="numeric"
              enterKeyHint="next"
              autoComplete="off"
              onFocus={e => e.target.select()}
              value={vitals.pulse}
              onChange={e => setVitals(v => ({ ...v, pulse: e.target.value }))}
              placeholder="76"
              className={`${inputClass} pe-12 ${flags.pulse ? abnormalRing : ''}`}
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[11px] text-slate-400 dark:text-slate-500">
              bpm
            </span>
          </div>
        </Field>
        <Field label={<span className="block truncate">{t('temp')}</span>}>
          <div className="relative">
            <input
              type="text"
              dir="ltr"
              inputMode="decimal"
              enterKeyHint="next"
              autoComplete="off"
              onFocus={e => e.target.select()}
              value={vitals.temp}
              onChange={e => setVitals(v => ({ ...v, temp: e.target.value }))}
              placeholder="98.6"
              className={`${inputClass} pe-10 ${flags.temp ? abnormalRing : ''}`}
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[11px] text-slate-400 dark:text-slate-500">
              °F
            </span>
          </div>
        </Field>
        <Field label={<span className="block truncate">{t('weight')}</span>}>
          <div className="relative">
            <input
              type="text"
              dir="ltr"
              inputMode="decimal"
              enterKeyHint="next"
              autoComplete="off"
              onFocus={e => e.target.select()}
              value={vitals.weight}
              onChange={e => setVitals(v => ({ ...v, weight: e.target.value }))}
              placeholder="65"
              className={`${inputClass} pe-10`}
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[11px] text-slate-400 dark:text-slate-500">
              kg
            </span>
          </div>
        </Field>
        <Field label={<span className="block truncate">{t('bsr')}</span>}>
          <div className="relative">
            <input
              type="text"
              dir="ltr"
              inputMode="numeric"
              enterKeyHint="next"
              autoComplete="off"
              onFocus={e => e.target.select()}
              value={vitals.bsr}
              onChange={e => setVitals(v => ({ ...v, bsr: e.target.value }))}
              placeholder="110"
              className={`${inputClass} pe-14 ${flags.bsr ? abnormalRing : ''}`}
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[11px] text-slate-400 dark:text-slate-500">
              mg/dL
            </span>
          </div>
        </Field>
        <Field label={<span className="block truncate">{t('heightCm')}</span>}>
          <div className="relative">
            <input
              type="text"
              dir="ltr"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              onFocus={e => e.target.select()}
              value={vitals.heightCm}
              onChange={e => setVitals(v => ({ ...v, heightCm: e.target.value }))}
              placeholder="170"
              className={`${inputClass} pe-10`}
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[11px] text-slate-400 dark:text-slate-500">
              cm
            </span>
          </div>
        </Field>
      </div>

      {(flags.anyAbnormal || flags.bmi !== null) && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {flags.bmi !== null && (
            <Badge tone={bmiTone}>
              {t('liveBmi')}: {flags.bmi}
            </Badge>
          )}
          {flags.anyAbnormal && (
            <Badge tone="danger">
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                <span>{t('abnormalVitalAlert')}</span>
              </span>
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}
