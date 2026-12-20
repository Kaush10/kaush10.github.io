import { esc } from './ui.js';
import { modelName } from './company.js';
export const shipmentModelName = model => modelName(model || '');
export const shipmentProvider = model => /^(?:gpt|o\d)/i.test(model || '') ? 'ChatGPT' : /^claude/i.test(model || '') ? 'Claude' : /^gemini/i.test(model || '') ? 'Gemini' : '';
export function shipmentModelTag(brain) {
    if (!brain?.model)
        return '';
    const label = shipmentProvider(brain.model) || shipmentModelName(brain.model);
    const tip = [shipmentModelName(brain.model), brain.effort, brain.source === 'ticket-assignment' ? 'ticket assignment' : null].filter(Boolean).join(' · ');
    return `<span class="k-pill sm plain" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(label + ': ' + tip)}">${esc(label)}</span>`;
}
export function shipmentModelChoices(brains) {
    const models = [...new Set(brains.map(b => b?.model).filter(Boolean))].sort((a, b) => shipmentModelName(a).localeCompare(shipmentModelName(b)));
    return [{ items: [{ value: '', label: 'All models' }] }, ...['ChatGPT', 'Claude', 'Gemini', 'Other'].map(label => ({ label, items: models.filter(m => (shipmentProvider(m) || 'Other') === label).map(m => ({ value: m, label: shipmentModelName(m) })) }))];
}
export const shipmentModelOrder = (a, b) => {
    const left = (a.shipModel || a).model, right = (b.shipModel || b).model;
    return (!left) - (!right) || shipmentModelName(left).localeCompare(shipmentModelName(right));
};
