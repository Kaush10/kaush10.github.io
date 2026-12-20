const rooms = new WeakMap();
export function retainRoom(root, key, create) {
    let room = rooms.get(root);
    if (room && (room.key !== key || !root.contains(room.element))) {
        clearTimeout(room.teardown);
        room.destroy?.();
        rooms.delete(root);
        room = null;
    }
    if (!room) {
        room = { ...create(), key, teardown: null };
        room.release = () => {
            clearTimeout(room.teardown);
            room.teardown = setTimeout(() => {
                if (rooms.get(root) !== room)
                    return;
                rooms.delete(root);
                room.destroy?.();
            }, 0);
        };
        rooms.set(root, room);
    }
    clearTimeout(room.teardown);
    room.teardown = null;
    return room;
}
