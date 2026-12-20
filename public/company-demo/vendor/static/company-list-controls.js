import { esc, ICONS } from './ui.js';
import { pickMenu } from './pick-menu.js';
import { corpSwitch } from './company-navigation.js';
const FILTER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>';
const phone = () => typeof document !== 'undefined' && document.body.classList.contains('ph');
export function companyListControls({ runs = false, query = '', filtered = false } = {}) {
    if (phone())
        return `<div class="ca-bar ca-phonebar" data-list-controls>
  <label class="k-search ca-phonesearch">${ICONS.search}<input type="search" placeholder="${runs ? 'Search runs' : 'Search agents'}" aria-label="${runs ? 'Search runs by day or date' : 'Search agents and messages'}" data-q autocomplete="off" value="${esc(query)}"><button class="ca-infilter${filtered ? ' narrowed' : ''}" type="button" data-filter aria-label="${runs ? 'Show runs' : 'Sort and show'}" aria-haspopup="menu" aria-expanded="false">${FILTER}</button></label>
  ${corpSwitch(runs ? 'runs' : 'people')}
</div>`;
    return `<div class="ca-bar k-side-bar" data-list-controls>
  <button class="k-key${filtered ? ' narrowed' : ''}" type="button" data-filter aria-label="${runs ? 'Show runs' : 'Sort and show'}" aria-haspopup="menu" aria-expanded="false">${FILTER}</button>
  <label class="k-search">${ICONS.search}<input type="search" placeholder="Search" aria-label="${runs ? 'Search runs by day or date' : 'Search agents and messages'}" data-q autocomplete="off" value="${esc(query)}"></label>
  <button class="k-key ca-jane" type="button" data-ask-company aria-haspopup="dialog" aria-expanded="false" aria-label="Ask Jane"><span class="k-orb" data-orb="breathing" style="--size:20px"><i></i></span></button>
</div>`;
}
export function showRunDates(key, input) {
    return pickMenu(key, { label: 'Show runs', value: input.value.trim().toLowerCase(), sections: [{ label: 'Date', items: [
                    { value: '', label: 'All dates' }, { value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' },
                ] }], onPick(value) { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); } });
}
