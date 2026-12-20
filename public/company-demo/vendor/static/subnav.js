const TABS = [['/company', 'Overview'], ['/company/requests', 'Requests'], ['/company/agents', 'Agents'], ['/company/projects', 'Areas'], ['/company/spending', 'Spending']];
export function companySubnav(current) {
    return `<nav class="k-subnav" aria-label="Company">${TABS.map(([href, label]) => `<a href="${href}" data-link${href === current ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
}
