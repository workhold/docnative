import type { SearchPart } from './model';

export const planRows: [string, string, 'h2'?][] = [
  ['scope', 'Three days on foot through the high country. We’ll follow the old survey trail from Pine Lake to the fire lookout, mapping water sources along the way.'],
  ['gate-heading', 'Day one · The approach', 'h2'],
  ['gate', 'Leave camp at 07:30 and reach North Ridge before noon. Refill at the last stream below the pass.'],
  ['offline', 'Pack a paper map, a compass and the field recorder. There’s no signal beyond the first switchback.'],
  ['attachment-heading', 'Elevation profile', 'h2'],
];
export const setupText = `# Field guide

## Before you leave

1. Mark North Ridge on the paper map.
2. Check the batteries in the field recorder.
3. Save an offline copy of the forecast.

## At each stop

Record the time, altitude and wind direction. Take one photograph facing north.

## Back at camp

- [ ] Copy the recordings
- [ ] Label the specimens
- [ ] Review the route for tomorrow
`;
export const taskRows = [
  ['Equipment', 'Destination', 'Status', 'Qty'],
  ['Water filter', 'Pine Lake', 'Packed', '1'],
  ['Field recorder', 'North Ridge', 'Charge', '2'],
  ['Sleeping bag', 'Base camp', 'Packed', '3'],
  ['First aid kit', 'Base camp', 'Ready', '1'],
  ['Compass', 'Lookout', 'Packed', '3'],
  ['Camera', 'Lookout', 'Charge', '1'],
];
export const itinerary = [
  ['01', 'Pine Lake', 'Collect water samples', '07:30', '#d9ede1'],
  ['02', 'North Ridge', 'Record wind speed', '11:45', '#ffe4b0'],
  ['03', 'Lookout', 'Photograph the valley', '16:00', '#dfe7f9'],
];
export const flowText = ['Trail itinerary', ...itinerary.flatMap(([day, place, task, time]) => [day + '   /   ' + time, place, task])];
export const proposalText = ['FIELD REPORT     /     01', 'The high country', 'Three days on the survey trail'];

// The editor packages stay lazy. On first open their real index, including
// generated cell and object IDs, replaces these text-only projections.
export const sampleParts = new Map<string, SearchPart[]>([
  ['demo-plan', planRows.map(([, text, title]) => ({ text, label: title ? '@editor.heading' : '@toolbar.paragraph' }))],
  ['demo-setup', setupText.split('\n').filter(Boolean).map(text => ({ text, label: '@toolbar.paragraph' }))],
  ['demo-checklist', taskRows.flatMap((row, index) => row.map((text, column) => ({
    text, label: 'Gear · ' + String.fromCharCode(65 + column) + (index + 1),
  })))],
  ['demo-flow', flowText.map(text => ({ text, label: '@editor.object' }))],
  ['demo-brief', proposalText.map(text => ({ text, label: '@slide:1' }))],
]);
