import React, { useState } from 'react';
import { Image as ImageIcon, Download, MessageCircle, Printer } from 'lucide-react';
import {
  saveElementAsJpg,
  saveElementAsPdf,
  shareImageOnWhatsApp
} from '../services/exportShare.js';
import {
  getConnectedPrinterName,
  printTokenSlipDirect,
  printInvoiceReceiptDirect,
  printLowInkMonochrome
} from '../services/printer.js';
import { Button } from './primitives.jsx';
import { useClinic } from '../context/ClinicContext.jsx';

/**
 * Global Polymorphic Export, Share & Universal POS/Low-Ink Print Toolbar (V1.1.0)
 * - Save as JPG / Save as PDF / Share on WhatsApp
 * - Optional Universal Print (when `directPrintData` is provided for Token Slips & Payment Receipts):
 *   Uses Direct ESC/POS USB/Serial printing (zero dialog, zero ink, auto-cut) if paired,
 *   or falls back cleanly to Universal Low-Ink Monochrome Branded Print Sheet across ALL devices.
 */
export default function ExportShareBar({
  targetRef,
  filename = 'al-shifa-document',
  pdfFormat = 'a5',
  phone = '',
  whatsappText = '',
  showWhatsApp = true,
  directPrintData = null,
  size = 'sm'
}) {
  const { settings, showToast, t, lang } = useClinic();
  const [busyKind, setBusyKind] = useState('');

  const run = async kind => {
    if (!targetRef?.current || busyKind) return;
    setBusyKind(kind);
    try {
      if (kind === 'print' && directPrintData) {
        const paperWidth = settings?.thermalPaperWidth === '58mm' ? '58mm' : '80mm';
        if (getConnectedPrinterName()) {
          const ok =
            directPrintData.kind === 'token'
              ? await printTokenSlipDirect(directPrintData.data, settings)
              : await printInvoiceReceiptDirect(directPrintData.data, settings);
          if (ok) {
            showToast(t('directPrintSent'));
            return;
          }
        }
        printLowInkMonochrome(targetRef.current, filename, paperWidth);
      } else if (kind === 'jpg') {
        await saveElementAsJpg(targetRef.current, filename);
        showToast(t('downloadJpg'));
      } else if (kind === 'pdf') {
        await saveElementAsPdf(targetRef.current, filename, pdfFormat);
        showToast(t('downloadPdf'));
      } else if (kind === 'wa') {
        await shareImageOnWhatsApp(targetRef.current, phone, whatsappText, filename);
        showToast(t('sharePadWhatsApp'));
      }
    } catch (err) {
      console.error('Export/Print error:', err);
      showToast(t('actionFailed'), 'error');
    } finally {
      setBusyKind('');
    }
  };

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap">
      {directPrintData && (
        <Button
          variant="secondary"
          size={size}
          loading={busyKind === 'print'}
          disabled={Boolean(busyKind)}
          onClick={() => run('print')}
          title={t('printReceiptLowInk')}
          aria-label={t('printNow')}
          className="!px-2.5 sm:!px-3.5"
        >
          <Printer className="w-4 h-4 brand-text shrink-0" />
          <span className="hidden sm:inline">{t('printNow')}</span>
        </Button>
      )}
      <Button
        variant="secondary"
        size={size}
        loading={busyKind === 'jpg'}
        disabled={Boolean(busyKind)}
        onClick={() => run('jpg')}
        title={t('downloadJpg')}
        aria-label={t('downloadJpg')}
        className="!px-2.5 sm:!px-3.5"
      >
        <ImageIcon className="w-4 h-4 shrink-0" />
        <span className="text-xs sm:text-sm sm:hidden">JPG</span>
        <span className="hidden sm:inline">{t('downloadJpg')}</span>
      </Button>
      <Button
        variant="secondary"
        size={size}
        loading={busyKind === 'pdf'}
        disabled={Boolean(busyKind)}
        onClick={() => run('pdf')}
        title={t('downloadPdf')}
        aria-label={t('downloadPdf')}
        className="!px-2.5 sm:!px-3.5"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="text-xs sm:text-sm sm:hidden">PDF</span>
        <span className="hidden sm:inline">{t('downloadPdf')}</span>
      </Button>
      {showWhatsApp && (
        <Button
          size={size}
          loading={busyKind === 'wa'}
          disabled={Boolean(busyKind)}
          onClick={() => run('wa')}
          title={t('sharePadWhatsApp')}
          aria-label={t('sharePadWhatsApp')}
          className="!px-2.5 sm:!px-3.5"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{t('sharePadWhatsApp')}</span>
        </Button>
      )}
    </div>
  );
}
