import { formatDateTime, formatINR, getPackShortLabel } from './constants.js';

// Common GATT Service UUIDs used by 58mm/80mm Bluetooth thermal printers
const THERMAL_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];

function padRight(str, len) {
  const s = String(str ?? '');
  return s.length >= len ? s.slice(0, len) : s + ' '.repeat(len - s.length);
}

function padLeft(str, len) {
  const s = String(str ?? '');
  return s.length >= len ? s.slice(0, len) : ' '.repeat(len - s.length) + s;
}

function rowText(left, right, width) {
  const space = Math.max(1, width - left.length - right.length);
  return left + ' '.repeat(space) + right;
}

export function buildEscPosBytes(bill, settings, paperWidth = 58) {
  const cols = paperWidth === 80 ? 48 : 32;
  const encoder = new TextEncoder();
  const chunks = [];

  const pushRaw = (...bytes) => chunks.push(new Uint8Array(bytes));
  const pushText = (text) => chunks.push(encoder.encode(text));
  const line = (text = '') => pushText(text + '\n');
  const sep = (ch = '-') => line(ch.repeat(cols));

  // Initialize printer
  pushRaw(0x1b, 0x40);

  // Header centered
  pushRaw(0x1b, 0x61, 0x01); // Center
  pushRaw(0x1b, 0x45, 0x01); // Bold on
  pushRaw(0x1d, 0x21, 0x01); // Double height
  line(`${settings.storeName || 'Company Name'}`);
  pushRaw(0x1d, 0x21, 0x00); // Normal size
  if (settings.storeLocation) line(`${settings.storeLocation}`);
  pushRaw(0x1b, 0x45, 0x00); // Bold off
  if (settings.storePhone) line(`Ph: ${settings.storePhone}`);
  sep('=');

  // Meta left
  pushRaw(0x1b, 0x61, 0x00); // Left
  line(`Bill: ${bill.billNo}`);
  line(`Date: ${formatDateTime(bill.createdAt)}`);
  line(`Party: ${bill.retailerName || 'Cash Sale'}`);
  if (bill.retailerPhone) line(`Mob: ${bill.retailerPhone}`);
  sep('-');

  // Column header
  if (paperWidth === 80) {
    line(padRight('Item', 20) + padRight('Qty', 8) + padLeft('MRP', 6) + padLeft('Rate', 7) + padLeft('Amt', 7));
  } else {
    line(padRight('Item', 12) + padRight('Qty', 6) + padLeft('Rate', 6) + padLeft('Amt', 8));
  }
  sep('-');

  for (const item of bill.items || []) {
    const qtyLabel = `${item.qty}x${getPackShortLabel(item.packKey, item.multiplier)}`;
    const rate = Number(item.rate || 0).toFixed(item.rate % 1 === 0 ? 0 : 2);
    const amt = Number(item.lineTotal || 0).toFixed(2);
    if (paperWidth === 80) {
      const nameLines = wrapText(item.productName, 19);
      line(
        padRight(nameLines[0], 20) +
          padRight(qtyLabel, 8) +
          padLeft(String(item.mrp), 6) +
          padLeft(rate, 7) +
          padLeft(amt, 7)
      );
      for (let i = 1; i < nameLines.length; i++) line(nameLines[i]);
    } else {
      line(item.productName.slice(0, cols));
      line(
        padRight(`MRP:${item.mrp}`, 11) +
          padRight(qtyLabel, 7) +
          padLeft(rate, 6) +
          padLeft(amt, 8)
      );
    }
  }

  sep('-');
  line(rowText(`Items: ${bill.totalItems} (${bill.totalBaseUnits} pcs)`, `Sub: Rs.${formatINR(bill.subtotal)}`, cols));
  if (Number(bill.discount) > 0) {
    line(rowText('Discount', `-Rs.${formatINR(bill.discount)}`, cols));
  }
  if (Number(bill.previousBalance) > 0) {
    line(rowText('Prev. Balance', `+Rs.${formatINR(bill.previousBalance)}`, cols));
  }
  sep('=');

  pushRaw(0x1b, 0x45, 0x01); // Bold
  pushRaw(0x1d, 0x21, 0x01); // Double height
  line(rowText('GRAND TOTAL', `Rs.${formatINR(bill.grandTotal)}`, cols));
  pushRaw(0x1d, 0x21, 0x00);
  pushRaw(0x1b, 0x45, 0x00);

  const saved = Number(bill.totalMrp || 0) - Number(bill.subtotal || 0) + Number(bill.discount || 0);
  if (saved > 0.5) {
    line(rowText('Total Margin/Saved', `Rs.${formatINR(saved)}`, cols));
  }

  sep('=');
  pushRaw(0x1b, 0x61, 0x01); // Center
  line('Thank you! Visit Again');
  line([settings.storeName, settings.storeLocation].filter(Boolean).join(', '));
  line('\n\n\n');

  // Partial cut
  pushRaw(0x1d, 0x56, 0x42, 0x00);

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  return merged;
}

function wrapText(text, maxLen) {
  const s = String(text || '');
  const out = [];
  for (let i = 0; i < s.length; i += maxLen) {
    out.push(s.slice(i, i + maxLen));
  }
  return out.length ? out : [''];
}

export function isWebBluetoothAvailable() {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

let cachedCharacteristic = null;

export async function printViaBluetooth(bill, settings, paperWidth = 58) {
  if (!isWebBluetoothAvailable()) {
    throw new Error(
      'Web Bluetooth is not supported on this browser. On OnePlus 13, use Chrome over HTTPS/localhost — or tap "System Print".'
    );
  }

  let characteristic = cachedCharacteristic;

  // Verify still connected
  if (!characteristic || !characteristic.service?.device?.gatt?.connected) {
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_SERVICE_UUIDS,
    });

    const server = await device.gatt.connect();
    let foundChar = null;

    for (const uuid of THERMAL_SERVICE_UUIDS) {
      try {
        const service = await server.getPrimaryService(uuid);
        const chars = await service.getCharacteristics();
        const writable = chars.find(
          (c) => c.properties.write || c.properties.writeWithoutResponse
        );
        if (writable) {
          foundChar = writable;
          break;
        }
      } catch {
        // Try next known UUID
      }
    }

    if (!foundChar) {
      // Last resort: scan all primary services exposed by the printer
      const services = await server.getPrimaryServices();
      for (const service of services) {
        const chars = await service.getCharacteristics();
        const writable = chars.find(
          (c) => c.properties.write || c.properties.writeWithoutResponse
        );
        if (writable) {
          foundChar = writable;
          break;
        }
      }
    }

    if (!foundChar) {
      throw new Error('Connected to Bluetooth device, but no writable thermal printer characteristic was found.');
    }

    characteristic = foundChar;
    cachedCharacteristic = foundChar;
  }

  const data = buildEscPosBytes(bill, settings, paperWidth);
  const chunkSize = 180;
  for (let i = 0; i < data.length; i += chunkSize) {
    const slice = data.slice(i, i + chunkSize);
    if (characteristic.properties.writeWithoutResponse) {
      await characteristic.writeValueWithoutResponse(slice);
    } else {
      await characteristic.writeValue(slice);
    }
    await new Promise((r) => setTimeout(r, 25));
  }

  return true;
}
