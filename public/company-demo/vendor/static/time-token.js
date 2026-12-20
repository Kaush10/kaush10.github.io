export const time = (s, d) => {
    const n = parseFloat(s);
    if (!Number.isFinite(n))
        return d;
    return /\dms\s*$/.test(s) ? n : /\ds\s*$/.test(s) ? n * 1000 : n;
};
