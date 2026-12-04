import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatVehicleListing, listingOrderGuidance } from './listingFormat.js';
import { getCertificationPolicy, requestVehicleDescription } from './certification.js';

const narrative = 'A MINI for the everyday drive.';
const packages = '### Packages\n\n- Iconic Trim Package\n- Comfort Package';
const cpo = '### CPO Warranty\n\n- Documented terms apply.';
const features = '### Key Features\n\n- Heated front seats';

test('moves packages first and verified CPO warranty second even when returned out of order', () => {
  assert.equal(formatVehicleListing([narrative, features, cpo, packages].join('\n\n')), [packages, cpo, narrative, features].join('\n\n'));
});

test('formats packages as separate list items and normalizes CRLF and numbered or Unicode markers', () => {
  assert.equal(formatVehicleListing('**Packages:**\r\n1. Iconic Trim Package\r\n• Comfort Package\r\n\r\nA MINI for the everyday drive.'), packages + '\n\n' + narrative);
  assert.equal(formatVehicleListing('### Packages\nIconic Trim Package\nComfort Package'), packages);
});

test('brings CPO warranty to the top even if there are no packages', () => {
  assert.equal(formatVehicleListing(narrative + '\n\n' + cpo), cpo + '\n\n' + narrative);
});

test('keeps factory warranty distinct, and does not mistake features for packages', () => {
  const output = [narrative, features, '### Factory Warranty\n\n- See vehicle records.'].join('\n\n');
  assert.equal(formatVehicleListing(output), output);
});

test('moves a labeled CPO warranty bullet out of a feature list without moving the other bullets', () => {
  const output = [narrative, features + '\n- **CPO Warranty:** Documented terms apply.'].join('\n\n');
  assert.equal(formatVehicleListing(output), [cpo, narrative, features].join('\n\n'));
  assert.equal(formatVehicleListing(output, { mentionWarranty: false }), [narrative, features].join('\n\n'));
});

test('omits disabled CPO sections and empty sections without inserting a coverage claim', () => {
  assert.equal(formatVehicleListing([packages, cpo, narrative].join('\n\n'), { mentionWarranty: false }), [packages,narrative].join('\n\n'));
  assert.equal(formatVehicleListing('### Packages\n\n### CPO Warranty\n\n### Description\n\n' + narrative), '### Description\n\n' + narrative);
});

test('the existing certification guard still rejects unsupported claims before formatting', async () => {
  let calls = 0;
  const fetcher = async () => ({
    ok: true,
    json: async () => ({choices: [{message: {content: ++calls === 1 ? cpo + '\n\n' + packages : narrative + '\n\n' + packages}}]}),
  });
  const content = await requestVehicleDescription({messages: [{role: 'system', content: listingOrderGuidance}]}, getCertificationPolicy('Warranty Vehicle Inquiry'), fetcher);
  assert.equal(calls, 2);
  assert.equal(formatVehicleListing(content), packages + '\n\n' + narrative);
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
  assert.equal(formatVehicleListing([narrative, features, plan, packages].join('\n\n')), [packages, cpo, narrative, features].join('\n\n'));
  assert.equal(formatVehicleListing([narrative, features + `\n- **${heading}:** Documented terms apply.`].join('\n\n')), [cpo, narrative, features].join('\n\n'));
});

test('omits the OEM CPO plan with warranty disabled without treating unrelated plans as CPO', () => {
  const heading = 'MINI Certified Pre-Owned Limited Protection Plan';
  const base = [narrative, '### Limited Protection Plan\n\n- Separate service contract details.'].join('\n\n');
  assert.equal(formatVehicleListing(base + `\n\n### ${heading}\n\n- Documented terms apply.`, { mentionWarranty: false }), base);
  assert.equal(formatVehicleListing(narrative + `\n\n${features}\n- **${heading}:** Documented terms apply.`, { mentionWarranty: false }), [narrative, features].join('\n\n'));
});
