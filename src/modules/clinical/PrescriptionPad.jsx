import React, { useRef, useState, useEffect } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { formatVitalWithUnit } from '../../services/seed.js';
import { formatRxLine } from '../../domain/index.js';

export default function PrescriptionPad({
  visit,
  patient,
  settings,
  preprintedMode = false,
  innerRef = null
}) {
  const s = settings || {};
  const showDoc1 = s.activeDoctor !== 'doc2' && s.activeDoctor !== 'doc2';
  const showDoc2 = s.activeDoctor !== 'doc1' && s.activeDoctor !== 'doc1';

  // Ensure Dr. A. Khan is displayed together on a single cohesive heading line
  const doc1FullName = (() => {
    const rawName = String(s.doc1Name || 'Dr. A. Khan').trim();
    const rawSurname = String(s.doc1Surname || '').trim();
    if (rawSurname && !rawName.toLowerCase().includes(rawSurname.toLowerCase())) {
      return `${rawName.replace(/\./g, '. ').replace(/\s+/g, ' ').trim()} ${rawSurname}`;
    }
    return rawName;
  })();

  const rxLines = (() => {
    if (Array.isArray(visit?.rx) && visit.rx.length > 0) {
      return visit.rx
        .filter(m => m && (m.name || m.remedy))
        .map(m => {
          const base = formatRxLine({ ...m, remedy: m.remedy || m.name });
          return `${base}${m.note ? ` [${m.note}]` : ''}`;
        });
    }
    return String(visit?.prescription || '')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);
  })();

  const rawAge = String(patient?.age ?? visit?.age ?? '').trim();
  const formattedAge = /^\d+$/.test(rawAge) ? `${rawAge} Y` : rawAge;

  const bpDisplay = formatVitalWithUnit(visit?.vitals?.bp ?? visit?.bp, 'mmHg');
  const tempDisplay = formatVitalWithUnit(visit?.vitals?.temp ?? visit?.temp, '°F');
  const pulseDisplay = formatVitalWithUnit(visit?.vitals?.pulse ?? visit?.pulse, 'bpm');
  const wtDisplay = formatVitalWithUnit(
    visit?.vitals?.weight ?? visit?.vitals?.wt ?? visit?.wt,
    'kg'
  );
  const bsrDisplay = formatVitalWithUnit(visit?.vitals?.bsr ?? visit?.bsr, 'mg/dL');

  const followUpVal = visit?.followUpDate || visit?.followup || '';
  const guardianVal = patient?.guardian || patient?.father || '';

  return (
    <div
      ref={innerRef}
      id="pad-capture-target"
      dir="ltr"
      style={{ width: '660px', maxWidth: '660px' }}
      className={`shc-pad-sheet ${preprintedMode ? 'preprinted-mode' : ''}`}
    >
      {/* Top Navy Bar & Diagonal Lime Ribbon */}
      <div className="h-[22px] bg-[#1b1f5c] w-full shrink-0 pad-static-graphic" />
      <svg
        className="absolute top-0 left-0 w-[165px] h-[70px] pointer-events-none z-[2] pad-static-graphic"
        viewBox="0 0 170 74"
        preserveAspectRatio="none"
      >
        <polygon points="0,0 130,0 0,64" fill="#1b1f5c" />
        <polygon points="105,0 142,0 0,70 0,52" fill="#76b82a" />
      </svg>

      {/* Header Section */}
      <div className="px-6 pt-2.5 pb-2 relative z-[3]">
        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5 pad-static-graphic shrink-0 pl-1">
            <svg viewBox="0 0 64 70" className="w-11 h-11">
              <path
                d="M32 5 L8 14 V32 C8 49 18.5 60 32 65 C45.5 60 56 49 56 32 V14 L32 5 Z"
                fill="none"
                stroke="#0e9f8a"
                strokeWidth="5"
              />
              <path
                d="M27 19 H37 V28 H46 V38 H37 V47 H27 V38 H18 V28 H27 Z"
                fill="#0e9f8a"
              />
            </svg>
            <span className="text-[40px] font-black text-[#0e9f8a] tracking-tighter leading-none">
              SHC
            </span>
          </div>

          <div className="text-right flex-1 min-w-0 pr-1 pad-static-graphic">
            <div className="text-[21px] font-black text-[#1b1f5c] tracking-wide leading-tight">
              {s.clinicName || s.name || 'AL - SHIFA HOMOEO CARE'}
            </div>
            <div className="text-[11.5px] font-extrabold text-[#1b1f5c] tracking-wider mt-0.5">
              {s.clinicSubtitle || s.tagline || 'FAMILY HEALTH & WELLNESS CENTER'}
            </div>
          </div>
        </div>

        {/* Dual Doctors Row — Both doctors formatted symmetrically */}
        <div className="grid grid-cols-3 items-center mt-3 pt-1 pad-static-graphic">
          <div className={showDoc1 ? '' : 'opacity-25'}>
            <div className="text-[10.5px] font-bold text-slate-900">
              {s.doc1Title || 'Homoeopath'}
            </div>
            <div className="serif-rx text-[18.5px] font-black text-[#d32f2f] leading-tight">
              {doc1FullName}
            </div>
            <div className="text-[11px] font-extrabold text-[#15673f] leading-tight mt-0.5">
              {s.doc1Degrees1 || 'D.H.M.S (Punjab)'}
              <br />
              {s.doc1Degrees2 || 'R.H.M.P'}
            </div>
          </div>

          <div className="text-center">
            <span className="text-[15px] font-bold text-slate-900 tracking-wide">
              {s.nch || 'NCH# 000000'}
            </span>
          </div>

          <div className={`text-right pr-1 ${showDoc2 ? '' : 'opacity-25'}`}>
            <div className="text-[10.5px] font-bold text-slate-900">
              {s.doc2Title || 'Classical Homoeopath'}
            </div>
            <div className="serif-rx text-[18.5px] font-black text-[#d32f2f] leading-tight">
              {s.doc2Name || 'Dr. B. Ahmed'}
            </div>
            <div className="text-[11px] font-extrabold text-[#15673f] leading-tight mt-0.5">
              {s.doc2Degrees1 || 'D.H.M.S (Punjab)'}
              <br />
              {s.doc2Degrees2 || 'B.H.M.S (P.U. KPK)'}
            </div>
          </div>
        </div>
      </div>

      {/* Double Rule */}
      <div className="border-t-2 border-slate-900 border-b border-slate-600 h-1 w-full pad-divider-borders" />

      {/* Patient Demographics Box */}
      <div className="px-6 py-2 text-xs leading-relaxed border-b-2 border-slate-900 relative z-[3] pad-divider-borders">
        <div className="text-[8.5px] font-bold text-slate-600 -mb-1 pad-static-label">
          (Unique ID)
        </div>
        <div className="flex items-baseline gap-1.5 mb-1 min-w-0">
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Ref. NO.
          </span>
          <span className="border-b border-slate-700 px-1 font-bold text-slate-950 w-[85px] shrink-0 truncate pad-field-line">
            {patient?.id || visit?.patient || ''}
          </span>
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Time:
          </span>
          <span className="border-b border-slate-700 px-1 font-bold text-slate-950 w-[76px] shrink-0 truncate pad-field-line">
            {visit?.time || ''}
          </span>
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Age:
          </span>
          <span className="border-b border-slate-700 px-1 font-bold text-slate-950 w-[68px] shrink-0 truncate pad-field-line">
            {formattedAge}
          </span>
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Sex:
          </span>
          <span className="border-b border-slate-700 px-1 font-bold text-slate-950 w-[52px] shrink-0 truncate pad-field-line">
            {patient?.gender || ''}
          </span>
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Date:
          </span>
          <span className="border-b border-slate-700 px-1 font-bold text-slate-950 flex-1 min-w-0 truncate pad-field-line">
            {visit?.date || ''}
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 mb-1 min-w-0">
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Patient Name.
          </span>
          <span className="border-b border-slate-700 px-1.5 font-bold text-slate-950 w-[40%] shrink-0 truncate pad-field-line">
            {patient?.name || ''}
          </span>
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            S/o, D/o, W/o:
          </span>
          <span className="border-b border-slate-700 px-1.5 font-bold text-slate-950 flex-1 min-w-0 truncate pad-field-line">
            {guardianVal}
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 mb-1 min-w-0">
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Contact No:
          </span>
          <span className="border-b border-slate-700 px-1.5 font-bold text-slate-950 w-[145px] shrink-0 truncate pad-field-line">
            {patient?.phone || ''}
          </span>
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Address:
          </span>
          <span className="border-b border-slate-700 px-1.5 font-bold text-slate-950 flex-1 min-w-0 truncate pad-field-line">
            {patient?.address || ''}
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 mb-1 min-w-0">
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Symptoms:
          </span>
          <span className="border-b border-slate-700 px-1.5 font-bold text-slate-950 flex-1 min-w-0 break-words whitespace-pre-wrap pad-field-line">
            {visit?.symptoms || ''}
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 mb-1 min-w-0">
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Findings:
          </span>
          <span className="border-b border-slate-700 px-1.5 font-bold text-slate-950 flex-1 min-w-0 break-words whitespace-pre-wrap pad-field-line">
            {visit?.diagnosis || visit?.findings || ''}
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="font-bold text-slate-800 text-[11px] shrink-0 pad-static-label">
            Allergies:
          </span>
          <span className="border-b border-slate-700 px-1.5 font-bold text-slate-950 flex-1 min-w-0 break-words whitespace-pre-wrap pad-field-line">
            {visit?.allergies || patient?.allergies || ''}
          </span>
        </div>
      </div>

      {/* Main Clinical Body */}
      <div className="grid grid-cols-[140px_1fr] flex-1 relative z-[3] min-h-[410px]">
        <svg
          className="absolute top-1/2 left-[52%] -translate-x-1/2 -translate-y-1/2 opacity-10 pointer-events-none z-[1] w-[350px] max-w-[85%] pad-static-graphic"
          viewBox="0 0 360 120"
        >
          <path
            d="M55 12 L15 26 V54 C15 82 32 100 55 108 C78 100 95 82 95 54 V26 L55 12 Z"
            fill="none"
            stroke="#374151"
            strokeWidth="8"
          />
          <path d="M47 36 H63 V50 H77 V66 H63 V80 H47 V66 H33 V50 H47 Z" fill="#374151" />
          <text
            x="112"
            y="92"
            fontFamily="Arial, sans-serif"
            fontWeight="900"
            fontSize="96"
            fill="#374151"
            letterSpacing="-2"
          >
            SHC
          </text>
        </svg>

        {/* Left Vitals Column */}
        <div className="pad-vitals-col">
          <div className="text-[11px] font-bold text-slate-900 pad-static-label">
            Clinical Record
          </div>
          <div>
            <div className="text-[11.5px] font-bold text-slate-800 pad-static-label">B.P:</div>
            <div className="text-xs font-extrabold text-slate-900 mt-0.5 pl-1">{bpDisplay}</div>
          </div>
          <div>
            <div className="text-[11.5px] font-bold text-slate-800 pad-static-label">Temp:</div>
            <div className="text-xs font-extrabold text-slate-900 mt-0.5 pl-1">{tempDisplay}</div>
          </div>
          <div>
            <div className="text-[11.5px] font-bold text-slate-800 pad-static-label">Pulse:</div>
            <div className="text-xs font-extrabold text-slate-900 mt-0.5 pl-1">{pulseDisplay}</div>
          </div>
          <div>
            <div className="text-[11.5px] font-bold text-slate-800 pad-static-label">Wt:</div>
            <div className="text-xs font-extrabold text-slate-900 mt-0.5 pl-1">{wtDisplay}</div>
          </div>
          {bsrDisplay && (
            <div>
              <div className="text-[11.5px] font-bold text-slate-800 pad-static-label">BSR:</div>
              <div className="text-xs font-extrabold text-slate-900 mt-0.5 pl-1">{bsrDisplay}</div>
            </div>
          )}
        </div>

        {/* Right Rx Area */}
        <div className="p-5 flex flex-col relative min-w-0">
          <div className="serif-rx text-[32px] font-bold text-slate-800 leading-none mb-3 pad-static-label">
            R<sub className="text-[20px]">x</sub>
          </div>

          <div className="space-y-2.5 pl-2 pr-2 relative z-10 flex-1">
            {rxLines.map((line, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 text-[13px] font-bold text-slate-900 leading-snug break-words"
              >
                <span className="text-teal-800 font-extrabold shrink-0">{idx + 1}.</span>
                <span>{line}</span>
              </div>
            ))}
            {visit?.notes && (
              <div className="pt-2 text-xs font-semibold text-slate-700 italic">
                Instructions: {visit.notes}
              </div>
            )}
          </div>

          {followUpVal && (
            <div className="mt-4 pt-2 text-xs font-bold text-[#1b1f5c] relative z-10">
              Follow-up Date: <span className="underline">{followUpVal}</span>
            </div>
          )}

          <div className="mt-auto pt-4 flex items-end justify-between text-[11px] font-bold text-slate-800 relative z-10">
            <div>
              <span className="pad-static-label">Signature/Stamp: </span>
              <span className="inline-block w-44 border-b border-slate-700 pad-field-line" />
            </div>
          </div>
        </div>
      </div>

      {/* Footer Area */}
      <div className="mt-auto pt-3 relative z-[3] pad-static-graphic">
        <div className="px-6 pb-3 flex items-center justify-between gap-4">
          <div className="relative bg-[#1b1f5c] text-white rounded-full px-6 pt-3 pb-1.5 min-w-[215px] text-center">
            <span className="print-pad-urdu absolute -top-3.5 left-1/2 -translate-x-1/2 bg-white text-[#1b1f5c] border border-[#1b1f5c] rounded-full px-3 py-0.5 text-[10px] leading-tight whitespace-nowrap font-bold">
              {s.timingsLabelUrdu || 'اوقات کار'}
            </span>
            <div className="print-pad-urdu text-sm font-bold text-amber-300 leading-snug">
              {s.timingsUrdu || 'جمعہ شام 4 سے 8 بجے تک'}
            </div>
          </div>

          <div className="relative bg-[#1b1f5c] text-white rounded-full px-6 pt-3.5 pb-1.5 min-w-[215px] text-center">
            <span className="print-pad-urdu absolute -top-3.5 left-1/2 -translate-x-1/2 bg-white text-[#1b1f5c] border border-[#1b1f5c] rounded-full px-3 py-0.5 text-[10px] leading-tight whitespace-nowrap font-bold">
              {s.contactLabelUrdu || 'رابطہ نمبر'}
            </span>
            <div className="text-lg font-black tracking-wider text-white leading-tight">
              {s.phone || '0300-0000000'}
            </div>
          </div>
        </div>

        <div className="bg-[#1b1f5c] text-white px-6 py-2 text-[14.5px] font-bold relative overflow-hidden">
          <span>{s.address || '123 Main Street, Medical Plaza, City'}</span>
          <svg
            className="absolute bottom-0 right-0 w-36 h-12 pointer-events-none"
            viewBox="0 0 150 48"
            preserveAspectRatio="none"
          >
            <polygon points="35,48 65,48 150,0 125,0" fill="#76b82a" />
            <polygon points="65,48 150,48 150,0" fill="#121542" />
          </svg>
        </div>
      </div>
    </div>
  );
}


export function ScaledPadPreview({ children, baseWidth = 660 }) {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [innerHeight, setInnerHeight] = useState(0);
  const [actualSize, setActualSize] = useState(false);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const measure = () => {
      const w = outer.clientWidth || baseWidth;
      const nextScale = w < baseWidth ? Math.max(0.32, w / baseWidth) : 1;
      setScale(nextScale);
      setInnerHeight(inner.offsetHeight || 0);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(outer);
      ro.observe(inner);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [baseWidth, actualSize]);

  const showZoomToggle = scale < 0.85;
  const isZoomed = showZoomToggle && actualSize;
  const isUr = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const zoomOutLabel = isUr ? 'اسکرین کے مطابق' : 'Fit to Screen';
  const zoomInLabel = isUr ? 'اصل سائز (1:1)' : '1:1 Actual Size';

  return (
    <div className="w-full space-y-2">
      {showZoomToggle && (
        <div className="no-print flex items-center justify-end">
          <button
            type="button"
            title={isZoomed ? zoomOutLabel : zoomInLabel}
            aria-label={isZoomed ? zoomOutLabel : zoomInLabel}
            onClick={() => setActualSize(v => !v)}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--surface-card)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 shadow-sm"
          >
            {isZoomed ? (
              <>
                <ZoomOut className="w-4 h-4 brand-text" />
                <span>{zoomOutLabel}</span>
              </>
            ) : (
              <>
                <ZoomIn className="w-4 h-4 brand-text" />
                <span>{zoomInLabel}</span>
              </>
            )}
          </button>
        </div>
      )}

      {isZoomed ? (
        <div
          ref={outerRef}
          dir="ltr"
          className="relative w-full overflow-auto touch-pan-x touch-pan-y rounded-xl border border-[var(--border-hairline)] max-h-[75dvh]"
        >
          <div ref={innerRef} style={{ width: `${baseWidth}px` }}>
            {children}
          </div>
        </div>
      ) : (
        <div
          ref={outerRef}
          dir="ltr"
          className="relative w-full overflow-hidden"
          style={
            innerHeight > 0
              ? { height: `${Math.ceil(innerHeight * scale)}px` }
              : { minHeight: '420px' }
          }
        >
          <div
            ref={innerRef}
            style={{
              position: 'absolute',
              top: 0,
              left: '50%',
              width: `${baseWidth}px`,
              transform: `translateX(-50%) scale(${scale})`,
              transformOrigin: 'top center'
            }}
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
