const svg = (name, attributes, parent) => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    parent?.appendChild(element);
    return element;
};

// back to front
const order = ['Street', 'NeighbourBuilding', 'Surface', 'Mound', 'Bed', 'Garage', 'Building', 'House', 'Annex', 'Object', 'Plant', 'Light'];
const locked = kind => kind === 'Street' || kind === 'NeighbourBuilding';
const spot = kind => kind === 'Plant' || kind === 'Light' || kind === 'Object' || kind === 'Mound';
// plants that grow as one dense mass when they cover an area
const woody = shape => ['Shrub', 'Conifer', 'Climber', 'GroundCover'].includes(shape);
const pointList = points => points.map(p => `${p.x},${-p.y}`).join(' ');

const toSegment = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

// Top view of the garden (north up). Geometry is edited here, the result goes back to .NET.
export function create(host, dotnet) {
    const root = svg('svg', { role: 'application', 'aria-label': 'Gartenplan', tabindex: '0' });
    host.replaceChildren(root);
    // the photo stays in place while the rest is redrawn, so it does not flicker
    const photo = svg('image', { preserveAspectRatio: 'none' }, root);
    const layer = svg('g', {}, root);
    let scene, box, drag, draft = [], lastDown;
    const pointers = new Map();

    const metresPerPixel = () => box.w / (root.clientWidth || 1);
    const applyBox = () => root.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
    const fit = () => {
        const xs = scene.boundary.map(p => p.x), ys = scene.boundary.map(p => -p.y);
        let w = Math.max(...xs) - Math.min(...xs) + 8, h = Math.max(...ys) - Math.min(...ys) + 8;
        const ratio = (root.clientHeight || 1) / (root.clientWidth || 1);
        if (h / w > ratio) w = h / ratio; else h = w * ratio;
        box = { x: (Math.max(...xs) + Math.min(...xs) - w) / 2, y: (Math.max(...ys) + Math.min(...ys) - h) / 2, w, h };
        applyBox();
        draw();
    };

    // the plot has no id
    const selectedShape = () => {
        if (scene.readOnly || scene.marked.length) return null;
        if (!scene.selected) return { id: null, points: scene.boundary, closed: true };
        const item = scene.items.find(i => i.id === scene.selected);
        return item && !locked(item.kind) ? { id: item.id, points: item.points, spot: spot(item.kind) } : null;
    };

    function draw() {
        layer.replaceChildren();
        const a = scene.aerial;
        photo.style.display = a ? '' : 'none';
        if (a && photo.getAttribute('href') !== a.url)
            for (const [key, value] of Object.entries({ href: a.url, x: a.x, y: -a.y - a.height, width: a.width, height: a.height }))
                photo.setAttribute(key, value);
        const faded = scene.aerial ? ' over-aerial' : '';
        svg('polygon', { points: pointList(scene.boundary), class: 'plot' + faded }, layer);
        for (const item of [...scene.items].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
            const group = svg('g', { 'data-id': item.id, class: `item ${item.kind}${item.suggested ? ' suggested' : ''}${faded}${item.id === scene.selected || scene.marked.includes(item.id) ? ' selected' : ''}` }, layer);
            svg('title', {}, group).textContent = item.name;
            if (item.kind === 'Plant') drawPlant(item, group);
            else if (item.kind === 'Mound') {
                const [p] = item.points, hollow = item.type === 'hollow';
                // two contour lines and the height in the middle
                for (const r of [item.size / 2, item.size / 4]) svg('circle', { cx: p.x, cy: -p.y, r, class: 'contour' }, group);
                svg('text', { x: p.x, y: -p.y, class: 'level' }, group).textContent = `${hollow ? '−' : '+'}${item.height.toLocaleString('de-DE')} m`;
            }
            else if (item.kind === 'Object') drawObject(item, group);
            else if (item.kind === 'Light') {
                const [p] = item.points;
                svg('circle', { cx: p.x, cy: -p.y, r: 0.9, fill: item.bloom, opacity: 0.35 }, group);
                svg('circle', { cx: p.x, cy: -p.y, r: 0.25, fill: item.bloom, class: 'lamp' }, group);
            } else {
                const shape = svg('polygon', { points: pointList(item.points), class: 'area' }, group);
                if (item.kind === 'Surface') shape.style.fill = item.color;
                if (item.kind === 'Annex') {
                    shape.style.fill = item.color;
                    // dashed: above the ground, the garden goes on underneath
                    if (item.elevation > 0) group.classList.add('raised');
                }
                if (item.kind === 'Bed') {
                    if (woody(item.shape) && item.leaf) { shape.style.fill = item.leaf; shape.style.fillOpacity = 0.9; }
                    drawBed(item, group);
                }
            }
        }
        drawLengths(scene.boundary);
        if (drag?.frame) {
            const [a, b] = drag.frame;
            svg('rect', { x: Math.min(a.x, b.x), y: -Math.max(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y), class: 'frame' }, layer);
        }
        const shape = selectedShape();
        if (scene.drawing) drawDraft();
        else if (shape && !shape.spot && !scene.placing) {
            const r = 7 * metresPerPixel();
            svg('polygon', { points: pointList(shape.points), class: 'outline' }, layer);
            shape.points.forEach((p, i) => svg('circle', { cx: p.x, cy: -p.y, r, class: 'handle', 'data-corner': i }, layer));
        }
        drawOpenings();
    }

    // windows and doors of the selected building as bars on its walls, upper floors further out
    function drawOpenings() {
        const item = scene.items.find(i => i.id === scene.selected);
        if (!item?.openings || locked(item.kind) || scene.readOnly || scene.placing || scene.drawing) return;
        const turn = Math.sign(item.points.reduce((s, a, i) => {
            const b = item.points[(i + 1) % item.points.length];
            return s + a.x * b.y - b.x * a.y;
        }, 0)) || 1;
        item.openings.forEach((o, index) => {
            const a = item.points[o.wall], b = item.points[(o.wall + 1) % item.points.length];
            const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length, out = 0.35 * Math.floor(o.sill / 2.4);
            const x = a.x + ux * o.at + uy * turn * out, y = a.y + uy * o.at - ux * turn * out, half = o.width / 2;
            svg('line', {
                x1: x - ux * half, y1: -(y - uy * half), x2: x + ux * half, y2: -(y + uy * half),
                class: `opening ${o.type}${index === scene.opening ? ' chosen' : ''}`, 'data-opening': index
            }, layer);
        });
    }

    // seen from above; the front of chairs and benches is towards the south
    function drawObject(item, group) {
        const [p] = item.points, w = item.size, d = item.depth;
        const body = svg('g', { transform: `translate(${p.x} ${-p.y}) rotate(${-item.rotation})` }, group);
        const part = (name, attributes, fill) => svg(name, { class: 'body', fill, ...attributes }, body);
        const rect = (x, y, width, height, fill) => part('rect', { x, y, width, height, rx: Math.min(width, height) * 0.08 }, fill);
        if (item.round) part('ellipse', { rx: w / 2, ry: d / 2 }, item.color);
        else rect(-w / 2, -d / 2, w, d, item.color);
        switch (item.type) {
            case 'chair': case 'bench': rect(-w / 2, -d / 2, w, d * 0.2, '#4d321c'); break;
            case 'lounger': rect(-w / 2, -d / 2, w, d * 0.25, '#b9b09c'); break;
            case 'parasol': part('path', { d: `M${-w / 2} 0H${w / 2}M0 ${-d / 2}V${d / 2}` }, 'none'); break;
            case 'fountain': part('circle', { r: w * 0.35 }, '#6fb3dd'); part('circle', { r: w * 0.08 }, '#d8d5cd'); break;
            case 'garden-house': case 'greenhouse': part('path', { d: `M${-w / 2} 0H${w / 2}` }, 'none'); break;
            case 'raised-bed': case 'sandbox': rect(-w * 0.42, -d * 0.35, w * 0.84, d * 0.7, item.type === 'sandbox' ? '#eedfae' : '#5e432f'); break;
            case 'pool': part('ellipse', { rx: w * 0.42, ry: d * 0.42 }, '#8fd0f5'); break;
            case 'trampoline': part('ellipse', { rx: w * 0.38, ry: d * 0.38 }, '#111522'); break;
        }
    }

    function drawPlant(item, group) {
        const [p] = item.points, r = item.size / 2;
        if (item.hidden) {
            svg('circle', { cx: p.x, cy: -p.y, r, class: 'dormant' }, group);
            return;
        }
        svg('circle', { cx: p.x, cy: -p.y, r, class: item.leaf ? 'crown' : 'bare', ...(item.leaf ? { fill: item.leaf } : {}) }, group);
        if (!item.bloom) return;
        for (let i = 0; i < 9; i++) {
            const angle = i * 2.4, d = r * 0.8 * Math.sqrt((i + 0.5) / 9);
            svg('circle', { cx: p.x + d * Math.cos(angle), cy: -p.y + d * Math.sin(angle), r: Math.max(r * 0.17, 0.05), fill: item.bloom }, group);
        }
    }

    // dots scattered around a fixed grid, so they stay put while the bed is edited
    function drawBed(item, group) {
        if (!item.leaf && !item.bloom) return;
        const xs = item.points.map(p => p.x), ys = item.points.map(p => p.y);
        const step = Math.max(0.3, Math.sqrt((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) / 360));
        const inside = (x, y) => item.points.reduce((c, a, i) => {
            const b = item.points[(i + 1) % item.points.length];
            return (a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x ? !c : c;
        }, false);
        const noise = (i, j, k) => {
            const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
            return v - Math.floor(v);
        };
        const i0 = Math.ceil(Math.min(...xs) / step), i1 = Math.floor(Math.max(...xs) / step);
        const j0 = Math.ceil(Math.min(...ys) / step), j1 = Math.floor(Math.max(...ys) / step);
        for (let i = i0; i <= i1; i++)
            for (let j = j0; j <= j1; j++) {
                const x = (i + (noise(i, j, 1) - 0.5) * 0.9) * step, y = (j + (noise(i, j, 2) - 0.5) * 0.9) * step;
                if (!inside(x, y)) continue;
                const r = step * (0.28 + noise(i, j, 3) * 0.2);
                const fill = item.bloom && noise(i, j, 4) < 0.5 ? item.bloom : item.leaf ?? item.bloom;
                svg('circle', { cx: x, cy: -y, r, fill }, group);
            }
    }

    function drawLengths(ring) {
        ring.forEach((a, i) => {
            const b = ring[(i + 1) % ring.length], length = Math.hypot(b.x - a.x, b.y - a.y);
            if (length < 40 * metresPerPixel()) return;
            const label = svg('text', {
                x: (a.x + b.x) / 2, y: -(a.y + b.y) / 2, class: 'length',
                'font-size': 12 * metresPerPixel(), 'stroke-width': 3 * metresPerPixel()
            }, layer);
            label.textContent = `${length.toFixed(1)} m`;
        });
    }

    function drawDraft() {
        if (!draft.length) return;
        svg('polyline', { points: pointList(draft), class: 'draft' }, layer);
        draft.forEach(p => svg('circle', { cx: p.x, cy: -p.y, r: 6 * metresPerPixel(), class: 'handle' }, layer));
    }

    const toWorld = e => {
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(root.getScreenCTM().inverse());
        return { x: p.x, y: -p.y };
    };
    const rounded = p => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 });
    const near = (a, b, pixels) => Math.hypot(a.x - b.x, a.y - b.y) < pixels * metresPerPixel();
    const commit = shape => dotnet.invokeMethodAsync('Shape', shape.id, shape.points.map(rounded));

    function removeCorner(index) {
        const shape = selectedShape();
        if (!shape || shape.points.length <= 3) return;
        shape.points.splice(index, 1);
        draw();
        commit(shape);
    }

    function closeDraft() {
        const points = draft.filter((p, i) => i === 0 || !near(p, draft[i - 1], 4));
        if (points.length < 3) return;
        draft = [];
        dotnet.invokeMethodAsync('Drawn', points.map(rounded));
    }

    const zoom = (factor, e) => {
        const width = Math.min(Math.max(box.w * factor, 4), 250), applied = width / box.w, at = toWorld(e);
        box = { x: at.x - (at.x - box.x) * applied, y: -at.y - (-at.y - box.y) * applied, w: width, h: box.h * applied };
        applyBox();
        draw();
    };

    root.addEventListener('pointerdown', e => {
        if (e.button === 2) return;
        root.setPointerCapture(e.pointerId);
        root.focus({ preventScroll: true });
        pointers.set(e.pointerId, e);
        if (pointers.size > 1) { clearTimeout(drag?.hold); drag = { pinch: true }; return; }

        const at = toWorld(e), now = performance.now();
        const double = lastDown && now - lastDown.time < 400 && near(at, lastDown.at, 12);
        lastDown = { time: now, at };
        drag = { start: at, last: e, moved: false };
        const shape = selectedShape(), corner = e.target.dataset.corner;
        const id = e.target.closest('[data-id]')?.dataset.id;
        const item = scene.items.find(i => i.id === id);

        if (scene.drawing || scene.placing || scene.readOnly) return;
        if (e.target.dataset.opening !== undefined) { drag.opening = Number(e.target.dataset.opening); return; }
        if (e.shiftKey) { drag.frame = [at, at]; return; }
        const chosen = scene.marked.length ? scene.marked : [scene.selected];
        if (corner !== undefined) {
            drag.corner = Number(corner);
            drag.shape = shape;
            if (e.pointerType === 'touch')
                drag.hold = setTimeout(() => { drag = null; removeCorner(Number(corner)); }, 600);
            return;
        }
        if (double && shape && !shape.spot) {
            const distances = shape.points.map((a, i) => toSegment(at, a, shape.points[(i + 1) % shape.points.length]));
            const edge = distances.indexOf(Math.min(...distances));
            if (distances[edge] < 12 * metresPerPixel()) {
                shape.points.splice(edge + 1, 0, at);
                draw();
                drag = { start: at, last: e, moved: true, corner: edge + 1, shape };
                lastDown = null;
                return;
            }
        }
        // only what is selected moves; a drag elsewhere pans the plan
        if (!item || !chosen.includes(item.id) || locked(item.kind)) return;
        if (scene.marked.length) drag.many = scene.items.filter(i => scene.marked.includes(i.id));
        else drag.shape = { id: item.id, points: item.points };
    });

    root.addEventListener('pointermove', e => {
        const last = pointers.get(e.pointerId);
        if (!last) return;
        pointers.set(e.pointerId, e);
        if (pointers.size > 1) {
            const other = [...pointers.values()].find(p => p.pointerId !== e.pointerId);
            const distance = p => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
            zoom(distance(last) / distance(e), { clientX: (e.clientX + other.clientX) / 2, clientY: (e.clientY + other.clientY) / 2 });
            return;
        }
        if (!drag || drag.pinch) return;
        const at = toWorld(e), from = toWorld(drag.last);
        if (!drag.moved && near(at, drag.start, 5)) return;
        drag.moved = true;
        clearTimeout(drag.hold);
        drag.last = e;
        if (drag.opening !== undefined) {
            // follows the pointer; the wall it lands on is decided when it is let go
            const bar = root.querySelector(`[data-opening="${drag.opening}"]`);
            bar?.setAttribute('transform', `translate(${at.x - drag.start.x} ${drag.start.y - at.y})`);
        } else if (drag.frame) {
            drag.frame[1] = at;
            draw();
        } else if (drag.many) {
            for (const item of drag.many) for (const p of item.points) { p.x += at.x - from.x; p.y += at.y - from.y; }
            draw();
        } else if (drag.corner !== undefined) {
            Object.assign(drag.shape.points[drag.corner], at);
            draw();
        } else if (drag.shape) {
            for (const p of drag.shape.points) { p.x += at.x - from.x; p.y += at.y - from.y; }
            draw();
        } else {
            box.x -= at.x - from.x;
            box.y += at.y - from.y;
            applyBox();
        }
    });

    root.addEventListener('pointerup', e => {
        pointers.delete(e.pointerId);
        const done = drag;
        if (pointers.size === 0) drag = null;
        if (!done || done.pinch) return;
        clearTimeout(done.hold);
        if (done.opening !== undefined) {
            if (done.moved) dotnet.invokeMethodAsync('MoveOpening', scene.selected, done.opening, rounded(toWorld(e)));
            else dotnet.invokeMethodAsync('PickOpening', done.opening);
            return;
        }
        if (done.moved) {
            if (done.frame) {
                const [a, b] = done.frame;
                const inside = p => p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
                const ids = scene.items.filter(i => !locked(i.kind) && i.points.every(inside)).map(i => i.id);
                draw();
                dotnet.invokeMethodAsync('Mark', ids);
            } else if (done.many) {
                const to = toWorld(e), by = rounded({ x: to.x - done.start.x, y: to.y - done.start.y });
                dotnet.invokeMethodAsync('Move', scene.marked, by.x, by.y);
            } else if (done.shape) commit(done.shape);
            return;
        }
        const at = done.start;
        if (scene.drawing) {
            if (draft.length > 2 && near(at, draft[0], 14)) closeDraft();
            else if (draft.length > 2 && near(at, draft[draft.length - 1], 8)) closeDraft();
            else { draft.push(at); draw(); }
            return;
        }
        if (done.corner !== undefined || scene.readOnly) return;
        if (scene.placing) { dotnet.invokeMethodAsync('Place', rounded(at)); return; }
        const id = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]')?.dataset.id;
        const item = scene.items.find(i => i.id === id);
        const next = item && !locked(item.kind) ? item.id : null;
        if (e.shiftKey) { if (next) dotnet.invokeMethodAsync('Toggle', next); }
        else if (next !== (scene.selected ?? null) || scene.marked.length) dotnet.invokeMethodAsync('Select', next);
    });
    root.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); clearTimeout(drag?.hold); drag = null; });
    root.addEventListener('contextmenu', e => {
        e.preventDefault();
        if (e.target.dataset.corner !== undefined && e.pointerType !== 'touch') removeCorner(Number(e.target.dataset.corner));
    });
    root.addEventListener('keydown', e => {
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); dotnet.invokeMethodAsync('DeleteSelected'); }
        if (e.key === 'Escape') { draft = []; dotnet.invokeMethodAsync('Select', null); }
    });
    root.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0015), e); }, { passive: false });

    const resized = new ResizeObserver(() => {
        if (!box || !root.clientWidth) return;
        box.h = box.w * root.clientHeight / root.clientWidth;
        applyBox();
        draw(); // handles and labels are sized in pixels, wrong if drawn while hidden
    });
    resized.observe(root);

    return {
        render(next) {
            scene = next;
            if (!scene.drawing) draft = [];
            if (box) draw(); else fit();
        },
        fit
    };
}
