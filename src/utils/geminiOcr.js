import { DEFAULT_GEMINI_MODEL, resolveGeminiModel } from './constants.js';

/**
 * Gemini Developer API OCR parser for incoming FMCG distributor purchase bills.
 * Supports images (JPG, PNG, WEBP) and PDFs via inlineData base64.
 */

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the uploaded file.'));
    reader.readAsDataURL(file);
  });
}

export async function extractPurchaseBillWithGemini({ file, apiKey, model = DEFAULT_GEMINI_MODEL }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Gemini API key is missing. Add it in Settings or click "Load Sample Bill" to test.');
  }

  const activeModel = resolveGeminiModel(model);
  const base64Data = await fileToBase64(file);
  const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

  const promptText = `You are an expert invoice reader for wholesale and retail products from any brand.
Read the attached supplier purchase bill / tax invoice carefully and extract all line items into JSON matching the schema.

Rules:
- For each product row, extract:
  - "rawName": exact product name including size (e.g., "Parachute Coconut Oil 100ml").
  - "qty": quantity billed as a number (e.g., 2, 12, 24).
  - "packSize": one of "Single Nos", "Pack of 3", "Joint of 12", "Box/Carton", or "Custom".
  - "multiplier": how many individual base units/pieces are inside ONE billed pack/unit (e.g., 1 for Single, 3 for Pack of 3, 12 for Joint/Strip/Dozen, 24 or actual case size printed for Box/Carton). If unsure, use 1.
  - "mrp": MRP per SINGLE base unit/piece in INR as a number.
  - "purchaseRate": purchase cost / net landing rate per SINGLE base unit/piece in INR as a number. If the invoice only shows rate per box/joint, divide it by the multiplier so purchaseRate is per base unit.
- Also extract "supplierName", "invoiceNo", and "invoiceDate" (YYYY-MM-DD if visible).
- Return ONLY valid JSON matching the schema.`;

  const body = {
    contents: [
      {
        parts: [
          { text: promptText },
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          supplierName: { type: 'STRING' },
          invoiceNo: { type: 'STRING' },
          invoiceDate: { type: 'STRING' },
          items: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                rawName: { type: 'STRING' },
                qty: { type: 'NUMBER' },
                packSize: { type: 'STRING' },
                multiplier: { type: 'NUMBER' },
                mrp: { type: 'NUMBER' },
                purchaseRate: { type: 'NUMBER' },
              },
              required: ['rawName', 'qty', 'mrp', 'purchaseRate'],
            },
          },
        },
        required: ['items'],
      },
    },
  };

  const callGenerate = async (targetModel) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      targetModel
    )}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  };

  let response = await callGenerate(activeModel);

  if (!response.ok) {
    let errMsg = `Gemini API error (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.error?.message) errMsg = errJson.error.message;
    } catch {
      // ignore parse error
    }

    const shouldFallback =
      response.status === 404 &&
      activeModel !== DEFAULT_GEMINI_MODEL &&
      /no longer available|not found/i.test(errMsg);

    if (shouldFallback) {
      response = await callGenerate(DEFAULT_GEMINI_MODEL);
      if (!response.ok) {
        let retryMsg = `Gemini API error (${response.status})`;
        try {
          const errJson = await response.json();
          if (errJson?.error?.message) retryMsg = errJson.error.message;
        } catch {
          // ignore parse error
        }
        throw new Error(retryMsg);
      }
    } else {
      throw new Error(errMsg);
    }
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returned an empty response. Try a clearer, brighter photo of the bill.');
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Could not parse structured bill items from Gemini response.');
  }

  return {
    supplierName: parsed.supplierName || '',
    invoiceNo: parsed.invoiceNo || '',
    invoiceDate: parsed.invoiceDate || new Date().toISOString().slice(0, 10),
    items: Array.isArray(parsed.items)
      ? parsed.items.map((item) => ({
          rawName: String(item.rawName || 'Unnamed Item').trim(),
          qty: Math.max(0.01, Number(item.qty) || 1),
          packSize: item.packSize || 'Single Nos',
          multiplier: Math.max(1, Number(item.multiplier) || 1),
          mrp: Math.max(0, Number(item.mrp) || 0),
          purchaseRate: Math.max(0, Number(item.purchaseRate) || 0),
        }))
      : [],
  };
}

/**
 * Simple fuzzy token matcher to auto-pair extracted bill items with existing products.
 */
export function findBestProductMatch(rawName, products) {
  if (!rawName || !products?.length) return '';
  const tokenize = (str) =>
    str
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);

  const targetTokens = tokenize(rawName);
  if (!targetTokens.length) return '';

  let bestId = '';
  let bestScore = 0;

  for (const p of products) {
    const prodTokens = tokenize(p.name);
    if (!prodTokens.length) continue;

    let hits = 0;
    for (const t of targetTokens) {
      if (prodTokens.some((pt) => pt === t || (t.length >= 3 && (pt.includes(t) || t.includes(pt))))) {
        hits += 1;
      }
    }
    const score = hits / Math.max(targetTokens.length, prodTokens.length);
    // Strong bonus if size token (e.g., 100ml, 200ml, 500ml, 1l) matches exactly
    const targetSizes = targetTokens.filter((t) => /^\d+(ml|l|g|kg)$/.test(t));
    const sizeMatch =
      targetSizes.length > 0 && targetSizes.every((s) => prodTokens.includes(s));
    const sizeMismatch =
      targetSizes.length > 0 && targetSizes.some((s) => !prodTokens.includes(s));

    const adjusted = score + (sizeMatch ? 0.25 : 0) - (sizeMismatch ? 0.3 : 0);
    if (adjusted > bestScore) {
      bestScore = adjusted;
      bestId = p.id;
    }
  }

  return bestScore >= 0.42 ? bestId : '';
}
