export const LIBRARY_TYPES = [['all', 'All'], ['doc', 'Docs'], ['note', 'Notes'], ['memory', 'Memory'], ['data', 'Data'], ['image', 'Pictures'], ['pdf', 'PDFs'], ['link', 'Links']];
export function libraryNavigation(cat, { room = null, folderId = null, type = 'all', q = '', mode = 'folders' } = {}) {
    const home = room?.base || '/library';
    const folder = cat.folders.find(f => f.id === (folderId || room?.id));
    const scope = folderId || room ? folder?.items || [] : cat.folders.flatMap(f => f.items);
    const items = [...new Map(scope.map(i => [i.path, i])).values()];
    const browse = room && folder?.id === room.id ? home : folder ? `${home}/folder/${encodeURIComponent(folder.id)}` : home;
    const folders = room ? [{ key: `folder:${room.id}`, label: room.title, icon: 'memory', href: home, count: items.length }]
        : [{ key: 'home', label: 'All folders', icon: 'all', href: home }, ...cat.folders.map(f => ({ key: `folder:${f.id}`, label: f.label, icon: f.id === 'jane' ? 'memory' : 'folder', href: `${home}/folder/${encodeURIComponent(f.id)}`, count: f.items.length }))];
    const kinds = LIBRARY_TYPES.filter(([t]) => t === 'all' || t === type || items.some(i => i.type === t)).map(([t, label]) => ({ key: `type:${t}`, label, icon: t, href: `${browse}?${new URLSearchParams({ q, type: t })}`, count: t === 'all' ? items.length : items.filter(i => i.type === t).length }));
    return { rows: mode === 'kinds' ? kinds : folders, selected: mode === 'kinds' ? `type:${type}` : folder ? `folder:${folder.id}` : room ? `folder:${room.id}` : 'home' };
}
