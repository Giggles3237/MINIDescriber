// The same format applies to new descriptions and rewrites, regardless of tone.
export const listingOrderGuidance = `
Listing format (overrides the order in any custom prompt or previous draft):
1. If the document identifies installed packages, start with the Markdown heading "### Packages". List each documented package in its own "- " bullet. Keep factory packages distinct from individual options and trim names. Expand package contents only when documented. No empty heading or placeholder.
2. If both the certification and warranty rules allow documented vehicle-specific CPO warranty information, put it next under "### CPO Warranty", before any sales copy or feature list. Use short bullets for documented terms and start, expiration and mileage conditions as appropriate. If the package section is omitted, this is the first section. Do not repeat CPO warranty claims in later sections. A certification flag alone does not prove any specific warranty terms. No heading when this coverage is absent or disallowed.
3. Then write the listing narrative and any separate key features list. Do not add a title or introduction before the package and warranty sections. If neither section applies, begin with the narrative as usual.`;

const cpoLabel = String.raw`(?:(?:MINI|BMW)\s+)?(?:CPO|Certified[ -]+Pre[ -]+Owned)\s+(?:(?:Limited\s+)?Warrant(?:y|ies)|Limited\s+Protection\s+Plan)(?:\s+(?:Coverage|Information|Details))?`;

const labels = [
  ['packages', /^(?:(?:factory|option(?:al)?|installed|included|equipment|available)\s+)?packages(?:\s+(?:and|&)\s+options)?$/i],
  ['cpo', new RegExp(`^${cpoLabel}$`, 'i')],
  ['remaining', /^(?:vehicle\s+description|description|overview|key\s+features|features|options|equipment|highlights|warrant(?:y|ies)(?:\s+coverage)?|factory warranty)$/i],
];
const labeledWarranty = new RegExp(String.raw`^\s*(?:[-*+•]\s+)?\*{0,2}${cpoLabel}\*{0,2}\s*:\s*\*{0,2}\s*(.+)$`, 'i');
const bullet = /^\s*(?:[-*+•]\s+|\d+[.)]\s+)/;

const identifyHeading = (line) => {
  const label = line.trim().replace(/^#{1,6}\s+/, '').replace(/\*\*/g, '').replace(/:$/, '').trim();
  return labels.find(([, pattern]) => pattern.test(label))?.[0];
};

const toBullets = (lines) => lines
  .map(line => /^\s*(?:[•+]|\d+[.)])\s+/.test(line) ? line.replace(/^(\s*)(?:[•+]|\d+[.)])\s+/, '$1- ') : line)
  .map(line => !line.trim() || bullet.test(line) || /^\s{2,}\S/.test(line) ? line : `- ${line.trim()}`)
  .join('\n').trim();

export const formatVehicleListing = (response, { mentionWarranty = true } = {}) => {
  if (typeof response !== 'string' || !response.trim()) return response;

  const lines = response.replace(/\r\n?/g, '\n').split('\n');
  const packages = [], cpo = [], remaining = [];
  let current = remaining;
  for (const line of lines) {
    const heading = identifyHeading(line);
    if (heading === 'packages' || heading === 'cpo') {
      current = heading === 'packages' ? packages : cpo;
      if (current.length) current.push('');
      continue;
    }
    if (heading === 'remaining' || /^\s*#{1,6}\s+/.test(line)) current = remaining;
    const cpoLine = line.match(labeledWarranty);
    if (cpoLine && current !== cpo) {
      if (mentionWarranty) cpo.push(`- ${cpoLine[1].trim()}`);
      continue;
    }
    // An unheaded paragraph after a package/warranty list is the narrative.
    if (current !== remaining && !bullet.test(line) && /^\S/.test(line) &&
        current.at(-1) === '' && current.some(item => bullet.test(item))) {
      current = remaining;
    }
    current.push(line);
  }

  const packageBullets = toBullets(packages);
  const cpoBullets = mentionWarranty ? toBullets(cpo) : '';
  return [
    packageBullets && `### Packages\n\n${packageBullets}`,
    cpoBullets && `### CPO Warranty\n\n${cpoBullets}`,
    remaining.join('\n').trim(),
  ].filter(Boolean).join('\n\n');
};
