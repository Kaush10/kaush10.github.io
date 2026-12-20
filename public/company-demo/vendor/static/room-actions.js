import { appFor } from './app-catalog.js';
import { companyActions } from './company-navigation.js';
export const systemStatusHtml = () => '<a class="k-rowstatus" href="/pc" data-link data-os-status><i class="k-dot" aria-hidden="true"></i><span data-os-state>Checking</span><span class="k-rowstatus-time k-num" data-os-clock></span></a>';
const ACTIONS = { company: companyActions, today: systemStatusHtml };
export const roomActions = (path = globalThis.companyDemoLocation.pathname) => ACTIONS[appFor(path).id]?.(path) || '';
