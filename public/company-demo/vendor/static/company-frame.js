import { isPhone } from './phone/shell.js';
import { companySection, listView } from './company-navigation.js';
const styleRequests = new Map();
function prepareStyle(id, href) {
    if (styleRequests.has(id))
        return styleRequests.get(id);
    const pending = (async () => {
        let link = document.getElementById(id);
        if (link?.sheet)
            return;
        await new Promise((resolve, reject) => {
            const fresh = !link;
            link ||= Object.assign(document.createElement('link'), { id, rel: 'stylesheet', href });
            const done = () => { link.removeEventListener('load', done); link.removeEventListener('error', fail); resolve(); };
            const fail = () => { link.removeEventListener('load', done); link.removeEventListener('error', fail); link.remove(); reject(Error('Company styles could not load. Reload to try again.')); };
            link.addEventListener('load', done, { once: true });
            link.addEventListener('error', fail, { once: true });
            if (fresh)
                document.head.append(link);
        });
    })().catch(error => { styleRequests.delete(id); throw error; });
    styleRequests.set(id, pending);
    return pending;
}
export function prepareCompanyStyles() {
    const sheets = [['ca-css', '/company-demo/vendor/static/company-app.css']];
    const section = companySection(globalThis.companyDemoLocation.pathname);
    if (section === 'runs' || section === 'review' || !isPhone() && listView(globalThis.companyDemoLocation.pathname) === 'runs')
        sheets.push(['ch-css', '/company-demo/vendor/ds/company-history.css']);
    if (section === 'review')
        sheets.push(['cr-css', '/company-demo/vendor/static/company-review.css']);
    return Promise.all(sheets.map(([id, href]) => prepareStyle(id, href)));
}
export function withinPhoneCompany(mount) {
    return (root, params) => {
        const navigation = '';
        root.innerHTML = `<div class="section-page k-view ca-phone-room">${navigation}<div data-company-context></div></div>`;
        return mount(root.querySelector('[data-company-context]'), params);
    };
}
