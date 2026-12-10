// The same format applies to new descriptions and rewrites, regardless of tone.
export const listingOrderGuidance = `
Listing format (overrides the order in any custom prompt or previous draft):
1. If the document identifies installed packages, start with the Markdown heading "### Packages". List each documented package in its own "- " bullet. Keep factory packages distinct from individual options and trim names. Expand package contents only when documented. No empty heading or placeholder.
2. If both the certification and warranty rules allow documented vehicle-specific CPO warranty information, put it next under "### CPO Warranty", before any sales copy or feature list. Use short bullets with clear labels, such as "**Expiration Date:**" and "**Mileage:**", only for supported terms. Include start conditions when applicable. If the package section is omitted, this is the first section. Do not repeat CPO warranty claims in later sections. A certification flag alone does not prove any specific warranty terms. No heading when this coverage is absent or disallowed.
3. Under "**Key Features:**", list documented key equipment, standard features and individual options as separate "- " bullets. Do not repeat package names here, merge equipment with the package list, or invent features. Omit this heading if there are no documented items. Any other documented warranty coverage must be separate from equipment and before the description.
4. Finish with an unheaded, vehicle-specific description. Use two short paragraphs when the document supports them and bold a few standout documented details. If a closing call to action was requested, keep it here. No title or introductory prose before the first applicable section.`;

const cpoLabel = String.raw`(?:(?:MINI|BMW)\s+)?(?:CPO|Certified[ -]+Pre[ -]+Owned)\s+(?:(?:Limited\s+)?Warrant(?:y|ies)|Limited\s+Protection\s+Plan)(?:\s+(?:Coverage|Information|Details))?`;

const labels = [
  ['packages', /^(?:(?:factory|option(?:al)?|installed|included|equipment|available)\s+)?packages(?:\s+(?:and|&)\s+options)?$/i],
  ['cpo', new RegExp(`^${cpoLabel}$`, 'i')],
  ['equipment', /^(?:(?:key|standard|optional|notable|selected|additional|featured)\s+)?(?:features|options|equipment|highlights)(?:\s+(?:and|&)\s+(?:features|options|equipment|highlights))?$/i],
  ['description', /^(?:vehicle\s+description|description|(?:vehicle\s+)?overview)$/i],
  ['other', /^(?:(?:original|factory|manufacturer|extended)\s+)?warrant(?:y|ies)(?:\s+(?:coverage|details))?$|^(?:limited protection plan|service contract|maintenance coverage)$/i],
];
const labeledWarranty = new RegExp(String.raw`^\s*(?:[-*+•]\s+)?\*{0,2}${cpoLabel}\*{0,2}\s*:\s*\*{0,2}\s*(.+)$`, 'i');
const bullet = /^\s*(?:[-*+•]\s+|\d+[.)]\s+)/;

const identifyHeading = (line) => {
  const label = line.trim().replace(/^#{1,6}\s+/, '').replace(/\*\*/g, '').replace(/:$/, '').trim();
  return labels.find(([, pattern]) => pattern.test(label))?.[0];
};

const toBullets = (lines, { emphasize = false } = {}) => lines
  .filter(line => line.trim())
  .map(line => /^\s*(?:[•+*]|\d+[.)])\s+/.test(line) ? line.replace(/^(\s*)(?:[•+*]|\d+[.)])\s+/, '$1- ') : line)
  .map(line => bullet.test(line) || /^\s{2,}\S/.test(line) ? line : `- ${line.trim()}`)
  .map(line => emphasize ? line.replace(/^(- )(.+)$/, (match, marker, item) =>
    item.includes('**') || /[\[\]_`<>]/.test(item) ? match : marker + '**' + item + '**') : line)
  .join('\n').trim();

export const formatVehicleListing = (response, { mentionWarranty = true } = {}) => {
  if (typeof response !== 'string' || !response.trim()) return response;

  const lines = response.replace(/\r\n?/g, '\n').split('\n');
  const packages = [], cpo = [], equipment = [], other = [], description = [];
  const sections = { packages, cpo, equipment, other, description };
  let current = description;
  let promoteUnheadedBullets = true;
  let sawBulletInSection = false;
  for (const line of lines) {
    const heading = identifyHeading(line);
    if (heading) {
      current = sections[heading];
      promoteUnheadedBullets = true;
      sawBulletInSection = false;
      if (current.length) current.push('');
      if (heading === 'other') current.push(line);
      continue;
    }
    if (/^\s*#{1,6}\s+/.test(line)) {
      current = description;
      promoteUnheadedBullets = false;
    }
    const cpoLine = line.match(labeledWarranty);
    if (cpoLine && current !== cpo) {
      if (mentionWarranty) cpo.push(`- ${cpoLine[1].trim()}`);
      continue;
    }
    // An unheaded paragraph after a list is the narrative, not another item.
    if (current !== description && !bullet.test(line) && /^\S/.test(line) &&
        current.at(-1) === '' && sawBulletInSection) {
      current = description;
    }
    // A model may return an equipment list without a heading.
    if (current === description && promoteUnheadedBullets && bullet.test(line)) {
      equipment.push(line);
      continue;
    }
    current.push(line);
    if (bullet.test(line)) sawBulletInSection = true;
  }

  const packageBullets = toBullets(packages, { emphasize: true });
  const cpoBullets = mentionWarranty ? toBullets(cpo) : '';
  const equipmentBullets = toBullets(equipment, { emphasize: true });
  const descriptionText = description.join('\n').trim();
  return [
    packageBullets && `### Packages\n\n${packageBullets}`,
    cpoBullets && `### CPO Warranty\n\n${cpoBullets}`,
    equipmentBullets && `**Key Features:**\n\n${equipmentBullets}`,
    other.join('\n').trim(),
    descriptionText,
  ].filter(Boolean).join('\n\n');
};
