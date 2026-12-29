// ============================================================================
// UNIVERSAL POS THERMAL (ESC/POS via WebUSB / WebSerial) & LOW-INK MONOCHROME PRINTER
// - Works on Dell Chromebook (ChromeOS), Windows, Linux & Android
// - Direct 1-click ESC/POS thermal print (ZERO dialog, ZERO ink, auto-cut) when USB/Serial printer paired
// - Universal Low-Ink Monochrome Branded Print Sheet fallback on ALL devices (Inkjet/Laser/Android BT)
// - Supports 80mm (42 chars) and 58mm (32 chars) paper widths configured in Settings
// ============================================================================

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

let activeUsbDevice = null;
let activeUsbEndpoint = null;
let activeSerialPort = null;

export function isDirectThermalSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator.usb || navigator.serial);
}

export function getConnectedPrinterName() {
  if (activeUsbDevice?.opened) {
    return activeUsbDevice.productName || 'USB Thermal Printer';
  }
  if (activeSerialPort?.writable) {
    return 'Serial Thermal Printer';
  }
  return '';
}

export async function connectThermalPrinter() {
  if (typeof navigator === 'undefined') {
    return { ok: false, error: 'Unsupported browser' };
  }
  // Prefer WebUSB (works natively & driverlessly on Dell Chromebook / ChromeOS & Desktop Chrome)
  if (navigator.usb) {
    try {
      const device = await navigator.usb.requestDevice({
        filters: [
          { classCode: 7 }, // Standard USB Printer Class (Xprinter, Rongta, BlackPOS, Epson, Star)
          { vendorId: 0x04b8 }, // Epson
          { vendorId: 0x0519 }, // Star Micronics
          { vendorId: 0x0483 }, // Common Chinese POS / Xprinter
          { vendorId: 0x0fe6 }, // Rongta / ICS
          { vendorId: 0x1fc9 }  // NXP / POS thermal
        ]
      });
      await device.open();
      if (device.configuration === null) {
        await device.selectConfiguration(1);
      }
      const iface = device.configuration.interfaces[0];
      await device.claimInterface(iface.interfaceNumber);
      const outEp = iface.alternate.endpoints.find(ep => ep.direction === 'out');
      if (!outEp) throw new Error('No output endpoint found on USB printer');
      activeUsbDevice = device;
      activeUsbEndpoint = outEp.endpointNumber;
      return { ok: true, name: device.productName || 'USB Thermal Printer', mode: 'usb' };
    } catch (err) {
      if (err?.name === 'NotFoundError') {
        return { ok: false, cancelled: true, error: 'Printer selection cancelled' };
      }
      // Fall through to WebSerial if USB claim failed (e.g. Windows driver locked USB)
      if (!navigator.serial) {
        return { ok: false, error: err?.message || 'USB connection failed' };
      }
    }
  }

  if (navigator.serial) {
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 9600 });
      activeSerialPort = port;
      return { ok: true, name: 'Serial Thermal Printer', mode: 'serial' };
    } catch (err) {
      return { ok: false, cancelled: err?.name === 'NotFoundError', error: err?.message || 'Serial connection failed' };
    }
  }

  return { ok: false, error: 'WebUSB / WebSerial not supported on this device' };
}

export async function disconnectThermalPrinter() {
  try {
    if (activeUsbDevice?.opened) await activeUsbDevice.close();
  } catch {}
  try {
    if (activeSerialPort) await activeSerialPort.close();
  } catch {}
  activeUsbDevice = null;
  activeUsbEndpoint = null;
  activeSerialPort = null;
}

async function sendRawBytes(bytes) {
  if (activeUsbDevice?.opened && activeUsbEndpoint !== null) {
    await activeUsbDevice.transferOut(activeUsbEndpoint, bytes);
    return true;
  }
  if (activeSerialPort?.writable) {
    const writer = activeSerialPort.writable.getWriter();
    try {
      await writer.write(bytes);
    } finally {
      writer.releaseLock();
    }
    return true;
  }
  return false;
}

function encodeAscii(str) {
  const clean = String(str || '').replace(/[^\x20-\x7e]/g, ' ');
  const out = [];
  for (let i = 0; i < clean.length; i++) out.push(clean.charCodeAt(i));
  return out;
}

function padTwoCol(left, right, width) {
  const l = String(left || '').slice(0, Math.max(4, width - String(right || '').length - 1));
  const r = String(right || '');
  const spaces = Math.max(1, width - l.length - r.length);
  return l + ' '.repeat(spaces) + r;
}

function buildEscPosBytes(lines, paperWidth = '80mm') {
  const cols = paperWidth === '58mm' ? 32 : 42;
  const buf = [ESC, 0x40]; // Initialize printer
  const sep = '-'.repeat(cols);

  for (const item of lines) {
    if (item.align === 'center') buf.push(ESC, 0x61, 0x01);
    else if (item.align === 'right') buf.push(ESC, 0x61, 0x02);
    else buf.push(ESC, 0x61, 0x00);

    buf.push(ESC, 0x45, item.bold ? 0x01 : 0x00);
    buf.push(GS, 0x21, item.large ? 0x11 : 0x00);

    if (item.rule) {
      buf.push(...encodeAscii(sep), LF);
    } else if (item.pair) {
      buf.push(...encodeAscii(padTwoCol(item.pair[0], item.pair[1], cols)), LF);
    } else if (item.text !== undefined) {
      buf.push(...encodeAscii(item.text), LF);
    }
  }

  buf.push(ESC, 0x61, 0x00, ESC, 0x45, 0x00, GS, 0x21, 0x00);
  buf.push(LF, LF, LF, GS, 0x56, 0x41, 0x03); // Partial auto-cut
  return new Uint8Array(buf);
}

/**
 * Direct POS ESC/POS print for OPD Token Slip (Zero Dialog, Zero Ink, Auto-Cut).
 */
export async function printTokenSlipDirect(token, settings = {}) {
  const width = settings?.thermalPaperWidth === '58mm' ? '58mm' : '80mm';
  const lines = [
    { align: 'center', bold: true, text: settings?.clinicName || 'AL - SHIFA HOMOEO CARE' },
    { align: 'center', text: settings?.phone || '0300-0000000' },
    { rule: true },
    { align: 'center', text: 'OPD TOKEN' },
    { align: 'center', bold: true, large: true, text: `#${token.tokenNo}` },
    { rule: true },
    { pair: ['PATIENT', token.patientName || token.patientId || '-'] },
    { pair: ['DOCTOR', token.doctorName || '-'] },
    { pair: ['DATE', `${token.date || ''} ${token.time || ''}`.trim()] },
    ...(token.vitals?.bp ? [{ pair: ['BP', token.vitals.bp] }] : []),
    ...(token.vitals?.weight ? [{ pair: ['WEIGHT', token.vitals.weight] }] : []),
    { rule: true },
    { align: 'center', text: 'Please wait for your turn' }
  ];
  const bytes = buildEscPosBytes(lines, width);
  return sendRawBytes(bytes);
}

/**
 * Direct POS ESC/POS print for Payment Receipt / Invoice (Zero Dialog, Zero Ink, Auto-Cut).
 */
export async function printInvoiceReceiptDirect(bill, settings = {}) {
  const width = settings?.thermalPaperWidth === '58mm' ? '58mm' : '80mm';
  const amount = Number(bill.amount || 0);
  const paid = Number(bill.paidAmount || 0);
  const due = Math.max(0, amount - paid);
  const lines = [
    { align: 'center', bold: true, text: settings?.clinicName || 'AL - SHIFA HOMOEO CARE' },
    { align: 'center', text: settings?.phone || '0300-0000000' },
    { rule: true },
    { align: 'center', bold: true, text: 'PAYMENT RECEIPT' },
    { rule: true },
    { pair: ['INVOICE', bill.id || '-'] },
    { pair: ['DATE', bill.date || '-'] },
    { pair: ['PATIENT', bill.patientName || bill.patientId || '-'] },
    { rule: true },
    { pair: ['TOTAL FEE', `Rs. ${amount}`], bold: true },
    { pair: ['PAID', `Rs. ${paid}`] },
    ...(due > 0 ? [{ pair: ['BALANCE DUE', `Rs. ${due}`], bold: true }] : []),
    { pair: ['STATUS', String(bill.status || 'paid').toUpperCase()] },
    { rule: true },
    { align: 'center', text: 'Thank you for visiting!' }
  ];
  const bytes = buildEscPosBytes(lines, width);
  return sendRawBytes(bytes);
}

/**
 * Universal Low-Ink Monochrome Branded Print Sheet (works on ALL devices:
 * Windows, Linux, Chromebook, Android Bluetooth/Wi-Fi printers & Inkjet/Laser).
 * Uses zero solid fills and hairline borders to save ~85% ink.
 */
export function printLowInkMonochrome(element, title = 'Clinic Receipt', paperWidth = '80mm') {
  if (!element || typeof window === 'undefined') return false;
  const mmWidth = paperWidth === '58mm' ? '58mm' : '80mm';
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-modals allow-same-origin');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return false;
  }

  const safeTitle = String(title || 'Print')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: ${mmWidth} auto; margin: 3mm; }
    * { box-sizing: border-box; color: #000 !important; background: #fff !important; box-shadow: none !important; }
    body { margin: 0; padding: 0; font-family: 'Courier New', monospace; font-size: 11px; line-height: 1.4; width: 100%; }
    .low-ink-wrap { width: 100%; max-width: ${mmWidth}; margin: 0 auto; padding: 4px; }
    img { max-width: 110px; height: auto; filter: contrast(1.4) grayscale(1); }
    .no-print, button, a { display: none !important; }
  </style>
</head>
<body>
  <div class="low-ink-wrap">${element.innerHTML}</div>
</body>
</html>`);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        try { document.body.removeChild(iframe); } catch {}
      }, 1000);
    }
  }, 200);
  return true;
}
