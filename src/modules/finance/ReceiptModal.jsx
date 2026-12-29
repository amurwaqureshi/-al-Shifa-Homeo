import React, { useRef } from 'react';
import { useClinic } from '../../context/ClinicContext.jsx';
import {
  formatPKR,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderWhatsAppTemplate
} from '../../services/seed.js';
import { parseNonNegativeNumber } from '../../domain/index.js';
import ExportShareBar from '../../design-system/ExportShareBar.jsx';
import { Modal } from '../../design-system/primitives.jsx';

const PAYMENT_METHOD_LABELS = {
  cash: 'Cash',
  jazzcash: 'JazzCash',
  easypaisa: 'EasyPaisa',
  bank: 'Bank Transfer'
};

export default function ReceiptModal({ receiptBill, onClose }) {
  const { patientsById, settings, t } = useClinic();
  const receiptRef = useRef(null);

  return (
    <Modal
      open={Boolean(receiptBill)}
      onClose={onClose}
      title={t('printReceipt')}
      maxWidth="max-w-lg"
      footer={
        receiptBill &&
        (() => {
          const pObj = patientsById.get(receiptBill.patientId);
          const totalAmt = parseNonNegativeNumber(receiptBill.amount, 0);
          const paidAmt = parseNonNegativeNumber(receiptBill.paidAmount, 0);
          const dueAmt = Math.max(0, totalAmt - paidAmt);
          const status = receiptBill.status || 'paid';
          const amountSummary =
            status === 'paid'
              ? formatPKR(paidAmt || totalAmt)
              : status === 'partial'
              ? `${formatPKR(paidAmt)} (${t('paid')}) / ${formatPKR(dueAmt)} (${t('pendingDues')})`
              : `${formatPKR(dueAmt)} (${t('pendingDues')})`;
          const waText = renderWhatsAppTemplate(
            settings?.whatsappTemplates?.whatsappReceiptGreeting ||
              DEFAULT_WHATSAPP_TEMPLATES.whatsappReceiptGreeting,
            {
              patient: receiptBill.patientName || pObj?.name || '',
              clinic: settings?.clinicName || 'Al - Shifa Homoeo Care',
              amount: amountSummary
            }
          );
          return (
            <div className="w-full flex flex-wrap items-center justify-end gap-2">
              <ExportShareBar
                targetRef={receiptRef}
                filename={`receipt-${receiptBill.id}-${receiptBill.date}`}
                pdfFormat="thermal"
                phone={pObj?.phone || ''}
                whatsappText={waText}
                directPrintData={{ kind: 'invoice', data: receiptBill }}
              />
            </div>
          );
        })()
      }
    >
      {receiptBill && (
        <div className="w-full overflow-x-auto">
          <div
            ref={receiptRef}
            dir="ltr"
            className="w-[302px] shrink-0 mx-auto p-4 bg-white text-slate-900 font-mono text-xs border border-dashed border-slate-300 space-y-2"
          >
            <div className="text-center border-b border-dashed border-slate-400 pb-2">
              <div className="font-bold text-sm tracking-wide uppercase">
                {settings?.clinicName || 'AL - SHIFA HOMOEO CARE'}
              </div>
              <div className="text-[10px] text-slate-600">{settings?.nch || 'NCH# 000000'}</div>
              <div className="text-[10px] text-slate-600">{settings?.phone || '0300-0000000'}</div>
              <div className="text-[10px] text-slate-500">{settings?.address}</div>
            </div>
            <div className="space-y-1 border-b border-dashed border-slate-400 pb-2">
              <div className="flex justify-between">
                <span>RECEIPT</span>
                <span className="font-bold">{receiptBill.id}</span>
              </div>
              <div className="flex justify-between">
                <span>DATE</span>
                <span>{receiptBill.date}</span>
              </div>
              <div className="flex justify-between">
                <span>PATIENT</span>
                <span className="font-bold truncate max-w-[170px]">
                  {receiptBill.patientName || '—'}
                </span>
              </div>
              {receiptBill.patientId && (
                <div className="flex justify-between">
                  <span>ID</span>
                  <span>{receiptBill.patientId}</span>
                </div>
              )}
              {receiptBill.doctorName && (
                <div className="flex justify-between">
                  <span>DOCTOR</span>
                  <span className="truncate max-w-[170px]">{receiptBill.doctorName}</span>
                </div>
              )}
              {receiptBill.paymentMethod && (
                <div className="flex justify-between">
                  <span>PAYMENT</span>
                  <span className="uppercase font-semibold">
                    {PAYMENT_METHOD_LABELS[String(receiptBill.paymentMethod).toLowerCase()] ||
                      receiptBill.paymentMethod}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>STATUS</span>
                <span className="uppercase font-bold">{receiptBill.status || 'paid'}</span>
              </div>
            </div>
            <div className="space-y-1 pt-0.5">
              {Number(receiptBill.discountPercent || 0) > 0 && (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>GROSS FEE</span>
                    <span>
                      {formatPKR(
                        receiptBill.grossAmount !== undefined
                          ? receiptBill.grossAmount
                          : parseNonNegativeNumber(receiptBill.amount, 0) +
                              parseNonNegativeNumber(receiptBill.discountAmount, 0)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>DISCOUNT ({receiptBill.discountPercent}%)</span>
                    <span>-{formatPKR(receiptBill.discountAmount || 0)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between">
                <span>{Number(receiptBill.discountPercent || 0) > 0 ? 'NET TOTAL' : 'TOTAL'}</span>
                <span className="font-bold">{formatPKR(receiptBill.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span>PAID</span>
                <span>{formatPKR(receiptBill.paidAmount)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm border-t border-dashed border-slate-400 pt-1.5">
                <span>BALANCE</span>
                <span>
                  {formatPKR(
                    Math.max(
                      0,
                      parseNonNegativeNumber(receiptBill.amount, 0) -
                        parseNonNegativeNumber(receiptBill.paidAmount, 0)
                    )
                  )}
                </span>
              </div>
            </div>
            {receiptBill.notes && (
              <div className="text-[10px] text-slate-600 border-t border-dashed border-slate-300 pt-1.5">
                {receiptBill.notes}
              </div>
            )}
            <div className="text-center text-[10px] text-slate-500 border-t border-dashed border-slate-400 pt-2">
              Thank you · Wishing you a speedy recovery
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
