export async function videoFrames(file, { progress = () => { }, document = globalThis.document, url = globalThis.URL } = {}) {
    const source = url.createObjectURL(file), video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const wait = event => new Promise((resolve, reject) => {
        const clean = () => { clearTimeout(timer); video.removeEventListener(event, ok); video.removeEventListener('error', bad); };
        const ok = () => { clean(); resolve(); }, bad = () => { clean(); reject(Error('This browser can’t read that recording. Export it as an H.264 MP4 and attach it again.')); };
        const timer = setTimeout(bad, 20000);
        video.addEventListener(event, ok, { once: true });
        video.addEventListener('error', bad, { once: true });
    });
    try {
        const ready = wait('loadeddata');
        video.src = source;
        video.load();
        await ready;
        const duration = video.duration;
        if (!Number.isFinite(duration) || duration <= 0 || !video.videoWidth)
            throw Error('This recording has no readable video.');
        const canvas = document.createElement('canvas'), ratio = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.round(video.videoWidth * ratio));
        canvas.height = Math.max(1, Math.round(video.videoHeight * ratio));
        const context = canvas.getContext('2d'), frames = [], count = Math.min(12, Math.max(2, Math.ceil(duration / 2)));
        for (let i = 0; i < count; i++) {
            const at = Math.min(duration - 0.001, (duration * i) / (count - 1));
            if (Math.abs(video.currentTime - at) > 0.0001) {
                const sought = wait('seeked');
                video.currentTime = Math.max(0, at);
                await sought;
            }
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            frames.push({ at: Math.max(0, at), data: canvas.toDataURL('image/jpeg', 0.72).split(',')[1] });
            progress(`Preparing preview ${i + 1}/${count}`);
        }
        return { duration, frames };
    }
    finally {
        video.removeAttribute('src');
        video.load();
        url.revokeObjectURL(source);
    }
}
export function uploadCompanyFile(id, file, { progress = () => { }, xhr = () => new XMLHttpRequest() } = {}) {
    return new Promise((resolve, reject) => {
        const request = xhr();
        request.open('PUT', `/api/company/people/${encodeURIComponent(id)}/attach?name=${encodeURIComponent(file.name)}&type=${encodeURIComponent(file.type)}`);
        request.setRequestHeader('X-KaushOS', '1');
        request.setRequestHeader('Content-Type', 'application/octet-stream');
        request.timeout = 180000;
        request.upload.onprogress = e => { if (e.lengthComputable)
            progress(`Uploading ${Math.round(e.loaded / e.total * 100)}%`); };
        request.onerror = () => reject(Error('Upload failed. Check your connection and attach it again.'));
        request.ontimeout = () => reject(Error('Upload timed out. Attach it again.'));
        request.onload = () => {
            let body;
            try {
                body = JSON.parse(request.responseText);
            }
            catch {
                return reject(Error('Upload failed. Attach it again.'));
            }
            if (request.status < 200 || request.status >= 300)
                return reject(Object.assign(Error(body.error || 'Upload failed.'), { status: request.status }));
            resolve(body);
        };
        request.send(file);
    });
}
