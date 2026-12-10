import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatVehicleListing, listingOrderGuidance } from './listingFormat.js';
import { getCertificationPolicy, requestVehicleDescription } from './certification.js';

const narrative = 'A MINI for the everyday drive.';
const packages = '### Packages\n\n- **Iconic Trim Package**\n- **Comfort Package**';
const cpo = '### CPO Warranty\n\n- Documented terms apply.';
const features = '### Key Features\n\n- Heated front seats';
const equipment = '**Key Features:**\n\n- **Heated front seats**';
const description = narrative;

test('moves packages first and verified CPO warranty second even when returned out of order', () => {
  assert.equal(formatVehicleListing([narrative, features, cpo, packages].join('\n\n')), [packages, cpo, equipment, description].join('\n\n'));
});

test('formats packages as separate list items and normalizes CRLF and numbered or Unicode markers', () => {
  assert.equal(formatVehicleListing('**Packages:**\r\n1. Iconic Trim Package\r\n• Comfort Package\r\n\r\nA MINI for the everyday drive.'), packages + '\n\n' + description);
  assert.equal(formatVehicleListing('### Packages\nIconic Trim Package\nComfort Package'), packages);
});

test('brings CPO warranty to the top even if there are no packages', () => {
  assert.equal(formatVehicleListing(narrative + '\n\n' + cpo), cpo + '\n\n' + description);
});

test('keeps factory warranty distinct, and does not mistake features for packages', () => {
  const output = [narrative, features, '### Factory Warranty\n\n- See vehicle records.'].join('\n\n');
  assert.equal(formatVehicleListing(output), [equipment, '### Factory Warranty\n\n- See vehicle records.', description].join('\n\n'));
});

test('moves a labeled CPO warranty bullet out of a feature list without moving the other bullets', () => {
  const output = [narrative, features + '\n- **CPO Warranty:** Documented terms apply.'].join('\n\n');
  assert.equal(formatVehicleListing(output), [cpo, equipment, description].join('\n\n'));
  assert.equal(formatVehicleListing(output, { mentionWarranty: false }), [equipment, description].join('\n\n'));
});

test('omits disabled CPO sections and empty sections without inserting a coverage claim', () => {
  assert.equal(formatVehicleListing([packages, cpo, narrative].join('\n\n'), { mentionWarranty: false }), [packages,description].join('\n\n'));
  assert.equal(formatVehicleListing('### Packages\n\n### CPO Warranty\n\n### Description\n\n' + narrative), description);
});

test('the existing certification guard still rejects unsupported claims before formatting', async () => {
  let calls = 0;
  const fetcher = async () => ({
    ok: true,
    json: async () => ({choices: [{message: {content: ++calls === 1 ? cpo + '\n\n' + packages : narrative + '\n\n' + packages}}]}),
  });
  const content = await requestVehicleDescription({messages: [{role: 'system', content: listingOrderGuidance}]}, getCertificationPolicy('Warranty Vehicle Inquiry'), fetcher);
  assert.equal(calls, 2);
  assert.equal(formatVehicleListing(content), packages + '\n\n' + description);
});

test('generation and Improve use the same format and warranty setting before the result is displayed', () => {
  const source = readFileSync(new URL('../PdfUploadChatGPTApp.jsx', import.meta.url), 'utf8');
  assert.match(source, /formatVehicleListing\(generatedResponse, \{ mentionWarranty \}\)/);
  assert.match(source, /formatVehicleListing\(improvedResponseRaw, \{ mentionWarranty \}\)/);
  assert.equal((source.match(/\$\{listingOrderGuidance\}/g) || []).length, 3);
});

test('moves the OEM CPO Limited Protection Plan heading or feature bullet to CPO Warranty', () => {
  const heading = 'MINI Certified Pre-Owned Limited Protection Plan';
  const plan = `### ${heading}\n\n- Documented terms apply.`;
  assert.equal(formatVehicleListing([narrative, features, plan, packages].join('\n\n')), [packages, cpo, equipment, description].join('\n\n'));
  assert.equal(formatVehicleListing([narrative, features + `\n- **${heading}:** Documented terms apply.`].join('\n\n')), [cpo, equipment, description].join('\n\n'));
});

test('omits the OEM CPO plan with warranty disabled without treating unrelated plans as CPO', () => {
  const heading = 'MINI Certified Pre-Owned Limited Protection Plan';
  const base = [narrative, '### Limited Protection Plan\n\n- Separate service contract details.'].join('\n\n');
  assert.equal(formatVehicleListing(base + `\n\n### ${heading}\n\n- Documented terms apply.`, { mentionWarranty: false }), ['### Limited Protection Plan\n\n- Separate service contract details.', description].join('\n\n'));
  assert.equal(formatVehicleListing(narrative + `\n\n${features}\n- **${heading}:** Documented terms apply.`, { mentionWarranty: false }), [equipment, description].join('\n\n'));
});

test('converts unlabeled and differently labeled equipment to a single bullet section before the prose', () => {
  const input = [narrative, '• Heated front seats', '**Standard Equipment:**', 'Backup camera', '1. LED headlights', packages].join('\n\n');
  // Unbulleted equipment can be supplied by the model on adjacent lines.
  assert.equal(formatVehicleListing(input), [packages, '**Key Features:**\n\n- **Heated front seats**\n- **Backup camera**\n- **LED headlights**', description].join('\n\n'));
});

test('leaves out a missing package or equipment section, and is idempotent', () => {
  assert.equal(formatVehicleListing(narrative), description);
  assert.equal(formatVehicleListing([cpo, equipment, description].join('\n\n')), [cpo, equipment, description].join('\n\n'));
});

test('keeps a closing call to action with the description, not in the equipment bullets', () => {
  const input = [packages, features, 'Contact us for a closer look.'].join('\n\n');
  assert.equal(formatVehicleListing(input), [packages, equipment, 'Contact us for a closer look.'].join('\n\n'));
});

test('matches the reference layout for a CPO listing even after an out-of-order rewrite', () => {
  // Synthetic fixture: warranty values are test input, never a listing default.
  const p = '### Packages\n\n- **M Sport Package**\n- **Parking Assistance Package**';
  const w = '### CPO Warranty\n\n- **Expiration Date:** 12/29/2028\n- **Mileage:** Unlimited miles';
  const e = '**Key Features:**\n\n- **Panoramic Moonroof**\n- **Head-up Display**';
  const d = '**Alpine White** pairs with **Tacora Red**.\n\nThe panoramic moonroof brings more light into the cabin.';
  const expected = [p, w, e, d].join('\n\n');
  const modelOutput = [
    '### Vehicle Description\n\n' + d,
    '### Equipment\n\n- Panoramic Moonroof\n- Head-up Display',
    w,
    'Packages:\nM Sport Package\nParking Assistance Package',
  ].join('\n\n');
  assert.equal(formatVehicleListing(modelOutput), expected);
  assert.equal(formatVehicleListing(expected), expected);
  assert.equal(formatVehicleListing(expected, { mentionWarranty: false }), [p, e, d].join('\n\n'));
  assert.equal(formatVehicleListing([e, d].join('\n\n')), [e, d].join('\n\n'));
});
