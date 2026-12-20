const counts = new WeakMap();
export function layoutState(nodes, name) {
    const owned = [...new Set(nodes.filter(Boolean))];
    for (const node of owned) {
        const states = counts.get(node) || new Map();
        states.set(name, (states.get(name) || 0) + 1);
        counts.set(node, states);
        node.classList.add(name);
    }
    let stopped = false;
    return () => {
        if (stopped)
            return;
        stopped = true;
        for (const node of owned) {
            const states = counts.get(node), left = states.get(name) - 1;
            if (left)
                states.set(name, left);
            else {
                states.delete(name);
                node.classList.remove(name);
            }
        }
    };
}
export function viewerLayout(root, name) {
    return layoutState([root.ownerDocument.body, ...['.desk-frame', '.app-outlet', '.ph-scroll', '.ph-view', '.ph-app', '.ph-screen']
            .map(selector => root.closest(selector))], name);
}
