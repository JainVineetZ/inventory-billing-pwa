import assert from 'node:assert/strict';
import test from 'node:test';
import { parseProductCsv } from '../src/utils/productCsv.js';
import {
  toDbBill,
  toDbProduct,
  toDbPurchaseBill,
  toDbSettings,
} from '../src/services/dataStore.js';

test('parses exported inventory headers, quoted fields, currency, and arbitrary brands', () => {
  const csv = [
    '\uFEFFProduct Name,Brand,Barcode/QR,Default Pack Type,Multiplier,MRP (₹),Retailer PTR (₹),Purchase Price (₹),Stock Qty (Base Units),Low Stock Alert At,Stock Value @ Purchase (₹)',
    '"Soap, 100g","Brand, North",890123,Single Pc,1,"₹1,250.50",40,32,-2,5,0',
  ].join('\r\n');

  assert.deepEqual(parseProductCsv(csv), [
    {
      name: 'Soap, 100g',
      brand: 'Brand, North',
      barcode: '890123',
      defaultPackType: 'Single Pc',
      defaultMultiplier: 1,
      mrp: 1250.5,
      ptr: 40,
      purchasePrice: 32,
      stockQty: -2,
      lowStockThreshold: 5,
    },
  ]);
});

test('rejects rows without a product name and malformed numeric values', () => {
  assert.throws(
    () => parseProductCsv('Product Name,Brand\n,Example'),
    /Product Name is required/
  );
  assert.throws(
    () => parseProductCsv('Product Name,MRP\nExample,not-a-price'),
    /MRP must be a valid number/
  );
  assert.throws(
    () => parseProductCsv('Product Name\n"Unclosed item'),
    /unclosed quoted value/
  );
});

test('adds the authenticated owner to Supabase rows', () => {
  const ownerId = 'company-user-id';
  const product = toDbProduct({ id: 'product-1', name: 'Item' }, ownerId);
  const bill = toDbBill({ id: 'bill-1', billNo: 'INV-001' }, ownerId);
  const purchase = toDbPurchaseBill({ id: 'purchase-1' }, ownerId);
  const settings = toDbSettings({ storeName: 'Example Company' }, ownerId);

  assert.equal(product.owner_id, ownerId);
  assert.equal(bill.owner_id, ownerId);
  assert.equal(purchase.owner_id, ownerId);
  assert.equal(settings.owner_id, ownerId);
  assert.equal(settings.id, 'default');
});
