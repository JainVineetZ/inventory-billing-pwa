import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { formatDateTime, formatINR, getPackShortLabel } from './constants.js';

export async function captureReceiptCanvas(element) {
  if (!element) throw new Error('Receipt preview element not found.');
  return html2canvas(element, {
    scale: 3,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    onclone: (clonedDocument) => {
      const receipt = element.id ? clonedDocument.getElementById(element.id) : null;
      if (!receipt) throw new Error('Receipt preview element not found in export document.');

      // html2canvas cannot parse Tailwind v4's OKLCH colors; thermal receipts are monochrome.
      [clonedDocument.documentElement, clonedDocument.body].forEach((node) => {
        node.style.setProperty('background-color', 'transparent', 'important');
      });
      [receipt, ...receipt.querySelectorAll('*')].forEach((node) => {
        node.style.setProperty('color', '#000000', 'important');
        node.style.setProperty('border-color', '#000000', 'important');
        node.style.setProperty(
          'background-color',
          node === receipt ? '#ffffff' : 'transparent',
          'important'
        );
        node.style.setProperty('box-shadow', 'none', 'important');
        node.style.setProperty('text-shadow', 'none', 'important');
      });
    },
  });
}

export async function downloadReceiptPng(element, billNo = 'bill') {
  const canvas = await captureReceiptCanvas(element);
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${billNo}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadReceiptPdf(element, billNo = 'bill', paperWidthMm = 58) {
  const canvas = await captureReceiptCanvas(element);
  const imgData = canvas.toDataURL('image/png');
  const pdfWidth = paperWidthMm === 80 ? 80 : 58;
  const pdfHeight = Math.max(60, (canvas.height * pdfWidth) / canvas.width);

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pdfWidth, pdfHeight],
  });

  pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
  pdf.save(`${billNo}.pdf`);
}

export function buildWhatsAppText(bill, settings) {
  const lines = [
    `*${[settings.storeName || 'Company Name', settings.storeLocation].filter(Boolean).join(', ')}*`,
    `Bill No: *${bill.billNo}*`,
    `Date: ${formatDateTime(bill.createdAt)}`,
    `Party: ${bill.retailerName || 'Cash Sale'}`,
    '-------------------------',
  ];

  for (const item of bill.items || []) {
    const qtyLabel = `${item.qty} x ${getPackShortLabel(item.packKey, item.multiplier)}`;
    lines.push(
      `• ${item.productName}\n  ${qtyLabel} | MRP ₹${item.mrp} | Rate ₹${item.rate} = *₹${formatINR(item.lineTotal)}*`
    );
  }

  lines.push('-------------------------');
  lines.push(`Subtotal: ₹${formatINR(bill.subtotal)}`);
  if (Number(bill.discount) > 0) lines.push(`Discount: -₹${formatINR(bill.discount)}`);
  if (Number(bill.previousBalance) > 0) lines.push(`Prev Balance: +₹${formatINR(bill.previousBalance)}`);
  lines.push(`*GRAND TOTAL: ₹${formatINR(bill.grandTotal)}*`);
  lines.push(`Thank you! 🙏`);

  return lines.join('\n');
}

export function shareBillOnWhatsApp(bill, settings) {
  const text = buildWhatsAppText(bill, settings);
  const phoneDigits = String(bill.retailerPhone || '').replace(/\D/g, '');
  const formattedPhone =
    phoneDigits.length === 10
      ? `91${phoneDigits}`
      : phoneDigits.length >= 11
      ? phoneDigits
      : '';

  const baseUrl = formattedPhone ? `https://wa.me/${formattedPhone}` : 'https://wa.me/';
  const url = `${baseUrl}?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function shareReceiptImageNative(element, bill, settings) {
  if (!navigator.share) return false;
  try {
    const canvas = await captureReceiptCanvas(element);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    const file = new File([blob], `${bill.billNo}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `${settings.storeName} - ${bill.billNo}`,
        text: buildWhatsAppText(bill, settings),
        files: [file],
      });
      return true;
    }
    return false;
  } catch (err) {
    if (err?.name === 'AbortError') return true;
    return false;
  }
}
