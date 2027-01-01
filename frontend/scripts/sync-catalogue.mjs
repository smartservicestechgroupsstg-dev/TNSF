import { readFile, writeFile, rename } from 'node:fs/promises';
import { fetchCatalogue } from '../store/state-source.js';

const file = new URL('../src/shop/state-catalogue.json', import.meta.url);
const before = JSON.parse(await readFile(file, 'utf8'));
const items = await fetchCatalogue(before.items);
const magazines = items.filter(item => item.subscription);
console.log('Read %d books, %d magazines and %d subscription plans.', items.length - magazines.length,
  magazines.length, magazines.flatMap(item => item.plans || []).length);

if (JSON.stringify(before.items) === JSON.stringify(items)) {
  console.log('Catalogue unchanged.');
} else {
  const next = new URL(file.href + '.tmp');
  await writeFile(next, JSON.stringify({ updated: new Date().toISOString(), items }, null, 2) + '\n');
  await rename(next, file);
  console.log('Updated the state catalogue snapshot.');
}
