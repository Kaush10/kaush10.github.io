export const DESK = { ceo: 'CEO', 'ceo-standin': 'CEO stand-in', 'lead-engineer': 'Lead', 'design-engineer': 'Design lead', 'design-auditor': 'Design (earlier role)', 'product-lead': 'Product lead', builder: 'Builder', 'company-auditor': 'Auditor', director: 'Director', architect: 'Architect', caretaker: 'Caretaker', diagnostician: 'Diagnostician', jane: 'Assistant' };
export function deskName(role, fallback = 'Agent') {
    if (DESK[role])
        return DESK[role];
    const words = String(role || fallback).replace(/[-_]+/g, ' ').trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
}
