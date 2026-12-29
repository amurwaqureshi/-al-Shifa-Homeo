import React from 'react';
import { Field, CollapsibleSection, FilterChip, inputClass } from '../../design-system/primitives.jsx';

const MIASM_OPTIONS = ['', 'Psora', 'Sycosis', 'Syphilis', 'Tubercular', 'Psora-Sycosis', 'Mixed'];
const KINGDOM_OPTIONS = ['', 'Plant', 'Mineral', 'Animal', 'Nosode', 'Sarcodes', 'Imponderabilia'];
const THERMAL_OPTIONS = ['', 'Chilly', 'Hot', 'Ambithermal'];

export function CaseModeBar({ caseMode, setCaseMode, rxTemplates, applyTemplate, t }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {[
          { id: 'opd', label: t('modeOpd') },
          { id: 'lsmc', label: t('modeLsmc') },
          { id: 'classical', label: t('modeClassical') }
        ].map(m => (
          <FilterChip
            key={m.id}
            active={caseMode === m.id}
            label={m.label}
            onClick={() => setCaseMode(m.id)}
          />
        ))}
      </div>

      {rxTemplates.length > 0 && (
        <select
          defaultValue=""
          aria-label={t('applyTemplate')}
          onChange={e => {
            if (e.target.value) applyTemplate(e.target.value);
            e.target.value = '';
          }}
          className={`${inputClass} w-full sm:w-auto sm:min-w-[200px]`}
        >
          <option value="">{t('applyTemplate')}</option>
          {rxTemplates.map(tpl => (
            <option key={tpl.id} value={tpl.id}>
              {tpl.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

export function ClinicalFindingsFields({
  symptoms,
  setSymptoms,
  diagnosis,
  setDiagnosis,
  impression,
  setImpression,
  clinicalNotes,
  setClinicalNotes,
  t
}) {
  return (
    <>
      <div className="grid sm:grid-cols-2 items-end gap-4">
        <Field label={t('chiefComplaints')}>
          <textarea
            rows={3}
            value={symptoms}
            onChange={e => setSymptoms(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t('diagnosis')}>
          <textarea
            rows={3}
            value={diagnosis}
            onChange={e => setDiagnosis(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      {/* Clinical Progress Picker */}
      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          {t('doctorImpression')}
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-w-md">
          {[
            [
              'Better',
              t('impressionBetter'),
              'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-600'
            ],
            [
              'Status-Quo',
              t('impressionStatusQuo'),
              'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-600'
            ],
            [
              'Aggravated',
              t('impressionAggravated'),
              'border-red-500 bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200 dark:border-red-600'
            ]
          ].map(([val, label, activeCls]) => (
            <button
              key={val}
              type="button"
              onClick={() => setImpression(impression === val ? '' : val)}
              className={`min-h-[42px] px-3 rounded-xl border text-sm font-semibold transition ${
                impression === val
                  ? activeCls
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <Field label={t('clinicalNotes')}>
        <textarea
          rows={2}
          value={clinicalNotes}
          onChange={e => setClinicalNotes(e.target.value)}
          className={inputClass}
        />
      </Field>
    </>
  );
}

export default function CaseTakingSection({ caseMode, caseData, setCaseData, t }) {
  if (caseMode !== 'lsmc' && caseMode !== 'classical') return null;

  if (caseMode === 'lsmc') {
    return (
      <CollapsibleSection title={t('modeLsmc')} defaultOpen={true}>
        <div className="space-y-4">
          {/* Focused 4-field LSMC section */}
          <div className="grid sm:grid-cols-2 items-end gap-3">
            <Field label={t('lsmcLocation')}>
              <input
                type="text"
                value={caseData.location}
                onChange={e => setCaseData(c => ({ ...c, location: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label={t('lsmcSensation')}>
              <input
                type="text"
                value={caseData.sensation}
                onChange={e => setCaseData(c => ({ ...c, sensation: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label={t('modalities')}>
              <textarea
                rows={2}
                value={caseData.modalities}
                onChange={e => setCaseData(c => ({ ...c, modalities: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label={t('lsmcConcomitant')}>
              <textarea
                rows={2}
                value={caseData.concomitant}
                onChange={e => setCaseData(c => ({ ...c, concomitant: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>

          {/* Physical Generals */}
          <div className="grid sm:grid-cols-3 items-end gap-3">
            <Field label={t('thermalState')}>
              <select
                value={caseData.thermal}
                onChange={e => setCaseData(c => ({ ...c, thermal: e.target.value }))}
                className={inputClass}
              >
                {THERMAL_OPTIONS.map(o => (
                  <option key={o} value={o}>
                    {o || '—'}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('appetite')}>
              <input
                type="text"
                value={caseData.appetite}
                onChange={e => setCaseData(c => ({ ...c, appetite: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label={t('thirst')}>
              <input
                type="text"
                value={caseData.thirst}
                onChange={e => setCaseData(c => ({ ...c, thirst: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>

          <Field label={t('physicalGenerals')}>
            <textarea
              rows={2}
              value={caseData.physicalGenerals}
              onChange={e => setCaseData(c => ({ ...c, physicalGenerals: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>
      </CollapsibleSection>
    );
  }

  return (
    <CollapsibleSection title={t('clinicalCaseDetails')} defaultOpen={true}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 items-end gap-3">
          <Field label={t('thermalState')}>
            <select
              value={caseData.thermal}
              onChange={e => setCaseData(c => ({ ...c, thermal: e.target.value }))}
              className={inputClass}
            >
              {THERMAL_OPTIONS.map(o => (
                <option key={o} value={o}>
                  {o || '—'}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('miasm')}>
            <select
              value={caseData.miasm}
              onChange={e => setCaseData(c => ({ ...c, miasm: e.target.value }))}
              className={inputClass}
            >
              {MIASM_OPTIONS.map(o => (
                <option key={o} value={o}>
                  {o || '—'}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('kingdom')}>
            <select
              value={caseData.kingdom}
              onChange={e => setCaseData(c => ({ ...c, kingdom: e.target.value }))}
              className={inputClass}
            >
              {KINGDOM_OPTIONS.map(o => (
                <option key={o} value={o}>
                  {o || '—'}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid sm:grid-cols-3 items-end gap-3">
          <Field label={t('lsmcLocation')}>
            <input
              type="text"
              value={caseData.location}
              onChange={e => setCaseData(c => ({ ...c, location: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('lsmcSensation')}>
            <input
              type="text"
              value={caseData.sensation}
              onChange={e => setCaseData(c => ({ ...c, sensation: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('lsmcConcomitant')}>
            <input
              type="text"
              value={caseData.concomitant}
              onChange={e => setCaseData(c => ({ ...c, concomitant: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid sm:grid-cols-3 items-end gap-3">
          <Field label={t('appetite')}>
            <input
              type="text"
              value={caseData.appetite}
              onChange={e => setCaseData(c => ({ ...c, appetite: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('thirst')}>
            <input
              type="text"
              value={caseData.thirst}
              onChange={e => setCaseData(c => ({ ...c, thirst: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('sleep')}>
            <input
              type="text"
              value={caseData.sleep}
              onChange={e => setCaseData(c => ({ ...c, sleep: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid sm:grid-cols-2 items-end gap-3">
          <Field label={t('perspiration')}>
            <input
              type="text"
              value={caseData.perspiration}
              onChange={e => setCaseData(c => ({ ...c, perspiration: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('cravingsAversions')}>
            <input
              type="text"
              value={caseData.cravingsAversions}
              onChange={e => setCaseData(c => ({ ...c, cravingsAversions: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid sm:grid-cols-2 items-end gap-4">
          <Field label={t('mentalGenerals')}>
            <textarea
              rows={2}
              value={caseData.mentalGenerals}
              onChange={e => setCaseData(c => ({ ...c, mentalGenerals: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('physicalGenerals')}>
            <textarea
              rows={2}
              value={caseData.physicalGenerals}
              onChange={e => setCaseData(c => ({ ...c, physicalGenerals: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('modalities')}>
            <textarea
              rows={2}
              value={caseData.modalities}
              onChange={e => setCaseData(c => ({ ...c, modalities: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('pastFamilyHistory')}>
            <textarea
              rows={2}
              value={caseData.pastFamilyHistory}
              onChange={e => setCaseData(c => ({ ...c, pastFamilyHistory: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>
      </div>
    </CollapsibleSection>
  );
}
