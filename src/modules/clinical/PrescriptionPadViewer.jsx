import React, { useRef } from 'react';
import { Printer } from 'lucide-react';
import { SingleSurface, Modal, Button } from '../../design-system/primitives.jsx';
import ExportShareBar from '../../design-system/ExportShareBar.jsx';
import PrescriptionPad, { ScaledPadPreview } from './PrescriptionPad.jsx';

/**
 * Unified Polymorphic PrescriptionPadViewer (V1.1.0)
 * Guarantees 100% identical pad rendering, scaling, scrolling & sticky ExportShareBar
 * across Doctor (ConsultationPage), Receptionist/Pharmacist (VisitDetailPage),
 * Patient Portal (PatientPortalPage), and Legacy Pad View (PadViewPage).
 */
export default function PrescriptionPadViewer({
  mode = 'inline',
  open = true,
  onClose,
  title = '',
  visit,
  patient,
  settings,
  preprintedMode = false,
  filename = 'prescription',
  phone = '',
  whatsappText = '',
  showWhatsApp = true
}) {
  const padRef = useRef(null);

  const exportBar = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button
        variant="secondary"
        size="sm"
        onClick={() => window.print()}
        title="Print"
      >
        <Printer className="w-4 h-4" />
        <span>Print</span>
      </Button>
      <ExportShareBar
        targetRef={padRef}
        filename={filename}
        pdfFormat="a5"
        phone={phone}
        whatsappText={whatsappText}
        showWhatsApp={showWhatsApp}
      />
    </div>
  );

  const padContent = (
    <div className="bg-white rounded-xl border border-slate-200 dark:border-slate-700 p-2 sm:p-4">
      <ScaledPadPreview>
        <PrescriptionPad
          innerRef={padRef}
          visit={visit}
          patient={patient}
          settings={settings}
          preprintedMode={preprintedMode}
        />
      </ScaledPadPreview>
    </div>
  );

  if (mode === 'modal') {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title={title}
        maxWidth="max-w-4xl"
        footer={exportBar}
      >
        {padContent}
      </Modal>
    );
  }

  return (
    <SingleSurface className="overflow-hidden">
      <div className="p-3 sm:p-5 bg-slate-50/70 dark:bg-slate-900/40">
        <div className="max-w-[700px] mx-auto">{padContent}</div>
      </div>
      <div className="px-4 sm:px-5 py-3 border-t border-[var(--border-hairline)] bg-[var(--surface-card)] flex items-center justify-end gap-2">
        {exportBar}
      </div>
    </SingleSurface>
  );
}
