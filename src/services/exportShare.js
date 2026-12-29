// ============================================================================
// CLIENT-SIDE SAVE AS (JPG / PDF) & WHATSAPP CLIPBOARD IMAGE SHARING
// Fixes right-edge cropping caused by margin: 0 auto during SVG foreignObject capture
// ============================================================================

function triggerDownload(dataUrl, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  link.click();
}

function loadImageDimensions(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 660, height: img.naturalHeight || 900 });
    img.onerror = reject;
    img.src = dataUrl;
  });
}

async function renderNodeToDataUrl(element, type = 'png') {
  if (!element) throw new Error('Target element not found');
  const hti = typeof window !== 'undefined' ? window.htmlToImage : null;
  if (!hti) throw new Error('Image renderer initializing');

  // Measure full unclipped width & height and reset margin: 0 so auto-margins never shift or crop the right edge
  const isPad = element.id === 'pad-capture-target' || element.classList.contains('shc-pad-sheet');
  const targetWidth = isPad ? 660 : Math.ceil(Math.max(element.scrollWidth, element.offsetWidth, 480));
  const targetHeight = Math.ceil(Math.max(element.scrollHeight, element.offsetHeight));

  const options = {
    quality: 0.96,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    width: targetWidth,
    height: targetHeight,
    filter: node => {
      if (typeof Element === 'undefined' || !(node instanceof Element)) return true;
      if (node.classList?.contains('no-print') || node.classList?.contains('no-export')) return false;
      if (node.getAttribute?.('data-no-export') === 'true') return false;
      return true;
    },
    style: {
      margin: '0',
      width: `${targetWidth}px`,
      maxWidth: `${targetWidth}px`,
      minWidth: `${targetWidth}px`,
      boxShadow: 'none',
      transform: 'none'
    }
  };

  if (type === 'jpeg') {
    return hti.toJpeg(element, options);
  }
  return hti.toPng(element, options);
}

export async function saveElementAsJpg(element, filename) {
  const dataUrl = await renderNodeToDataUrl(element, 'jpeg');
  triggerDownload(dataUrl, filename.endsWith('.jpg') ? filename : `${filename}.jpg`);
}

export async function saveElementAsPdf(element, filename, format = 'a5') {
  const dataUrl = await renderNodeToDataUrl(element, 'jpeg');
  const JsPDFClass =
    typeof window !== 'undefined' && window.jspdf ? window.jspdf.jsPDF : null;
  if (!JsPDFClass) {
    triggerDownload(dataUrl, `${filename}.jpg`);
    return;
  }

  const dims = await loadImageDimensions(dataUrl);
  const isThermal = format === 'thermal';
  const thermalW = 80;
  const thermalMargin = 2;
  const thermalContentW = thermalW - thermalMargin * 2;
  const thermalContentH = dims.width > 0 ? (dims.height / dims.width) * thermalContentW : 110;
  const thermalPageH = Math.max(60, Math.ceil(thermalContentH + thermalMargin * 2));
  const pdf = new JsPDFClass({
    orientation: isThermal ? 'portrait' : (dims.width > dims.height ? 'landscape' : 'portrait'),
    unit: 'mm',
    format: isThermal ? [thermalW, thermalPageH] : format
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = isThermal ? 2 : 4;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;
  const ratio = Math.min(availW / dims.width, availH / dims.height);
  const w = dims.width * ratio;
  const h = dims.height * ratio;
  const x = (pageW - w) / 2;
  const y = (pageH - h) / 2;
  pdf.addImage(dataUrl, 'JPEG', x, y, w, h);
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function normalizeWhatsAppPhone(phone) {
  const clean = String(phone || '').replace(/[^0-9]/g, '');
  return clean.startsWith('0') ? '92' + clean.slice(1) : clean;
}

export function formatWhatsAppUrl(phone, text = '') {
  const pk = normalizeWhatsAppPhone(phone);
  return pk
    ? `https://wa.me/${pk}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function shareImageOnWhatsApp(element, phone, greetingText, fileBasename) {
  try {
    try { await document.fonts?.ready; } catch {}
    const jpgDataUrl = await renderNodeToDataUrl(element, 'jpeg');
    const blob = await (await fetch(jpgDataUrl)).blob();

    const file = new File([blob], `${fileBasename}.jpg`, { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: fileBasename,
          text: greetingText
        });
        return 'shared-native';
      } catch (e) {
        if (e?.name === 'AbortError') return 'cancelled';
      }
    }

    let copied = false;
    if (navigator.clipboard && window.ClipboardItem) {
      try {
        const pngDataUrl = await renderNodeToDataUrl(element, 'png');
        const pngBlob = await (await fetch(pngDataUrl)).blob();
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        copied = true;
      } catch (e) {
        copied = false;
      }
    }

    if (!copied) {
      triggerDownload(jpgDataUrl, `${fileBasename}.jpg`);
    }

    window.open(formatWhatsAppUrl(phone, greetingText), '_blank', 'noopener,noreferrer');
    return copied ? 'clipboard-and-wa' : 'downloaded-and-wa';
  } catch (err) {
    window.open(formatWhatsAppUrl(phone, greetingText), '_blank', 'noopener,noreferrer');
    return 'text-only';
  }
}
