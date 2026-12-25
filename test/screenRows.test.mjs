// Tests of the two display helpers and of the loader, on made-up data. Run: node test/screenRows.test.mjs
import assert from 'node:assert/strict';
import { figureRows, withoutEmptyParts } from '../utils/screenRows.ts';
import { loadData } from '../screen/loadData.ts';

const freeze = (v) => {
  if (v !== null && typeof v === 'object') {
    Object.values(v).forEach(freeze);
    Object.freeze(v);
  }
  return v;
};

let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log('ok   ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message.split('\n')[0]);
  }
}

async function load(inventory, orders, suppliers) {
  const calls = [];
  const set = (name) => (v) => calls.push([name, v]);
  const service = {
    getInventory: async () => inventory,
    getOrders: async () => orders,
    getSuppliers: async () => suppliers
  };
  await loadData(service, set('items'), set('orders'), set('suppliers'), set('loading'));
  return { calls, got: Object.fromEntries(calls) };
}

const good = { id: '1', sku: 'A-1', quantityInStock: 4, quantityReserved: 1, unit: 'pcs' };
const old = { id: '2', sku: 'B-2', quantity: 7, unit: 'pcs' };
const bare = { id: '3', sku: 'C-3', unit: 'pcs' };
const order = () => ({ id: 'o1', status: 'OPEN', items: [{ id: 'i1', components: [{ id: 'c1', status: 'ORDERED' }, null] }] });

await test('screen read of the figure of loaded stock rows does not throw', async () => {
  const { got } = await load(freeze([good, old, bare]), [], []);
  assert.deepEqual(got.items.map((r) => r.quantityInStock.toLocaleString()), ['4', '7', '0']);
});

await test('screen read of the status of loaded order components does not throw', async () => {
  const { got } = await load([], freeze([order()]), []);
  assert.deepEqual(got.orders[0].items[0].components.map((c) => c.status), ['ORDERED']);
});

await test('loader keeps the setters, their order and the suppliers', async () => {
  const suppliers = [{ id: 's1' }];
  const { calls, got } = await load([good], [], suppliers);
  assert.deepEqual(calls.map((c) => c[0]), ['items', 'orders', 'suppliers', 'loading']);
  assert.equal(got.suppliers, suppliers);
  assert.equal(got.loading, false);
  assert.equal(got.items[0], good);
});

await test('figureRows: finite figures give the same object', () => {
  const rows = [good, { quantityInStock: 0 }, { quantityInStock: -2 }];
  const out = figureRows(freeze(rows));
  assert.equal(out.length, 3);
  rows.forEach((r, i) => assert.equal(out[i], r));
});

await test('figureRows: other figures are read into a copy', () => {
  const cases = [
    [{ quantity: 7 }, 7],
    [{}, 0],
    [{ quantity: '5' }, 5],
    [{ quantity: 'x' }, 0],
    [{ quantityInStock: '3', quantity: 9 }, 3],
    [{ quantityInStock: null, quantity: 9 }, 0],
    [{ quantityInStock: NaN, quantity: 9 }, 0],
    [{ quantityInStock: undefined, quantity: 9 }, 9]
  ];
  for (const [row, figure] of cases) {
    const input = freeze({ ...row, id: 'k' });
    const [out] = figureRows(freeze([input]));
    assert.notEqual(out, input);
    assert.deepEqual(out, { ...input, quantityInStock: figure });
  }
});

await test('figureRows: odd entries and odd inputs', () => {
  const list = [];
  const rows = [null, undefined, 1, 'a', list];
  const out = figureRows(rows);
  assert.equal(out.length, rows.length);
  rows.forEach((r, i) => assert.equal(out[i], r));
  for (const input of [null, undefined, 1, 'a', {}]) assert.deepEqual(figureRows(input), []);
});

await test('withoutEmptyParts: drops empty, non-object and list entries', () => {
  const part = { id: 'c1', status: 'ORDERED' };
  const clean = { id: 'i2', components: [part] };
  const input = freeze([{ id: 'o1', status: 'OPEN', items: [{ id: 'i1', note: 'n', components: [null, part, undefined, 2, 'a', []] }, clean] }]);
  const [out] = withoutEmptyParts(input);
  assert.notEqual(out, input[0]);
  assert.deepEqual(out, { id: 'o1', status: 'OPEN', items: [{ id: 'i1', note: 'n', components: [part] }, clean] });
  assert.equal(out.items[0].components[0], part);
  assert.equal(out.items[1], clean);
});

await test('withoutEmptyParts: components that is not a list reads as []', () => {
  for (const components of ['a', 0, false, {}]) {
    const [out] = withoutEmptyParts(freeze([{ id: 'o', items: [{ id: 'i', components }] }]));
    assert.deepEqual(out, { id: 'o', items: [{ id: 'i', components: [] }] });
  }
});

await test('withoutEmptyParts: nothing to change gives the same objects', () => {
  const orders = freeze([
    { id: 'o1', items: [{ id: 'i1', components: [{ id: 'c1' }] }, { id: 'i2' }, { id: 'i3', components: null }, { id: 'i4', components: [] }] },
    { id: 'o2' },
    { id: 'o3', items: null },
    { id: 'o4', items: 'a' },
    { id: 'o5', items: [null, 1, 'a', []] },
    null,
    undefined,
    1,
    'a',
    []
  ]);
  const out = withoutEmptyParts(orders);
  assert.equal(out.length, orders.length);
  orders.forEach((o, i) => assert.equal(out[i], o));
});

await test('withoutEmptyParts: a NaN line needs no change and gives the same order', () => {
  const order = freeze({ id: 'o', items: [NaN, { id: 'i', components: [] }] });
  assert.equal(withoutEmptyParts([order])[0], order);
});

await test('withoutEmptyParts: an input that is not a list gives []', () => {
  for (const input of [null, undefined, 1, 'a', {}]) assert.deepEqual(withoutEmptyParts(input), []);
});

if (failed > 0) {
  console.log(failed + ' failed');
  process.exit(1);
}
console.log('all passed');
