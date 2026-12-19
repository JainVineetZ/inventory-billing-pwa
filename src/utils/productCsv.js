function parseCsvRows(text) {
  const rows = [];
  let fields = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
        if (char === '\n') line += 1;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      fields.push(field);
      if (fields.some((value) => value.trim())) rows.push({ fields, line: rowLine });
      fields = [];
      field = '';
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      line += 1;
      rowLine = line;
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error('CSV contains an unclosed quoted value.');
  fields.push(field);
  if (fields.some((value) => value.trim())) rows.push({ fields, line: rowLine });
  return rows;
}

function normalizeHeader(value) {
  return String(value || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function findHeader(headers, aliases) {
  return headers.findIndex((header) => aliases.includes(header));
}

function readCell(row, index) {
  return index < 0 ? '' : String(row[index] || '').trim();
}

function readNumber(value, fallback, label, line, { min = 0, integer = false } = {}) {
  if (!value) return fallback;
  const parsed = Number(value.replace(/[₹,\s]/g, ''));
  if (
    !Number.isFinite(parsed) ||
    (min !== null && parsed < min) ||
    (integer && !Number.isInteger(parsed))
  ) {
    const minimum = min === null ? '' : min === 0 ? ' zero or greater' : ` of at least ${min}`;
    throw new Error(
      `Line ${line}: ${label} must be ${integer ? 'a whole number' : 'a valid number'}${minimum}.`
    );
  }
  return parsed;
}

export function parseProductCsv(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('The selected CSV file is empty.');
  }

  const rows = parseCsvRows(text);
  if (rows.length < 2) throw new Error('CSV needs a header row and at least one product.');

  const headers = rows[0].fields.map(normalizeHeader);
  const columns = {
    name: findHeader(headers, ['productname', 'name']),
    brand: findHeader(headers, ['brand']),
    barcode: findHeader(headers, ['barcodeqr', 'barcode', 'qrbarcode']),
    packType: findHeader(headers, ['defaultpacktype', 'packtype']),
    multiplier: findHeader(headers, ['multiplier', 'unitsperpack']),
    mrp: findHeader(headers, ['mrp']),
    ptr: findHeader(headers, ['retailerptr', 'ptr']),
    purchasePrice: findHeader(headers, ['purchaseprice', 'purchaserate']),
    stockQty: findHeader(headers, ['stockqtybaseunits', 'stockqty', 'currentstockqty']),
    lowStockThreshold: findHeader(headers, ['lowstockalertat', 'lowstockthreshold']),
  };

  if (columns.name < 0) {
    throw new Error('CSV must include a "Product Name" column. Export inventory to get a compatible template.');
  }

  if (rows.length > 10001) throw new Error('CSV is limited to 10,000 products per import.');

  return rows.slice(1).map(({ fields, line }) => {
    const name = readCell(fields, columns.name);
    if (!name) throw new Error(`Line ${line}: Product Name is required.`);

    return {
      name,
      brand: readCell(fields, columns.brand) || 'Other',
      barcode: readCell(fields, columns.barcode),
      defaultPackType: readCell(fields, columns.packType) || 'Single Pc',
      defaultMultiplier: readNumber(
        readCell(fields, columns.multiplier),
        1,
        'Multiplier',
        line,
        { min: 1, integer: true }
      ),
      mrp: readNumber(readCell(fields, columns.mrp), 0, 'MRP', line),
      ptr: readNumber(readCell(fields, columns.ptr), 0, 'PTR', line),
      purchasePrice: readNumber(
        readCell(fields, columns.purchasePrice),
        0,
        'Purchase Price',
        line
      ),
      stockQty: readNumber(
        readCell(fields, columns.stockQty),
        0,
        'Stock Quantity',
        line,
        { min: null, integer: true }
      ),
      lowStockThreshold: readNumber(
        readCell(fields, columns.lowStockThreshold),
        12,
        'Low Stock Alert',
        line,
        { integer: true }
      ),
    };
  });
}
