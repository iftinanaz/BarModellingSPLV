const BASE_GRID = 40;
let scale = 1;
let panX = 0;
let panY = 0;

let bars = [];
let selectedBar = null;
let showLabels = true;
let showGuides = true;

const viewport = document.getElementById('viewport');
const infiniteGrid = document.getElementById('infinite-grid');
const worldLayer = document.getElementById('world-layer');
const guideLeft = document.getElementById('guide-left');
const guideRight = document.getElementById('guide-right');
const barActions = document.getElementById('bar-actions');
const activeBarLabel = document.getElementById('active-bar-label');
const solutionText = document.getElementById('solution-text');

const COLORS = {
    1: '#f0821e', 2: '#f35b2b', 3: '#e83441', 4: '#d91b70', 5: '#8e38ad',
    6: '#5055d6', 7: '#0083f6', 8: '#009fb7', 9: '#28a745', 10: '#b5b800',
    'x': '#3f4756', 'y': '#0d9488'
};

function snap(val) {
    return Math.round(val / BASE_GRID) * BASE_GRID;
}

function updateTransform() {
    worldLayer.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    const gridPx = BASE_GRID * scale;
    infiniteGrid.style.backgroundSize = `${gridPx}px ${gridPx}px`;
    infiniteGrid.style.backgroundPosition = `${panX}px ${panY}px`;
    document.getElementById('zoom-label').innerText = `${Math.round(scale * 100)}%`;
}

function zoomCanvas(delta) {
    const rect = viewport.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const prevScale = scale;
    scale = Math.min(2.2, Math.max(0.4, scale + delta));
    panX = cx - (cx - panX) * (scale / prevScale);
    panY = cy - (cy - panY) * (scale / prevScale);
    updateTransform();
}

function resetView() {
    const rect = viewport.getBoundingClientRect();
    scale = rect.width < 640 ? 0.75 : 1;
    panX = Math.round((rect.width * 0.15) / BASE_GRID) * BASE_GRID;
    panY = Math.round((rect.height * 0.2) / BASE_GRID) * BASE_GRID;
    updateTransform();
}

// Panning Kanvas Tak Hingga
let isPanning = false;
let panStartX = 0, panStartY = 0;

viewport.addEventListener('pointerdown', (e) => {
    if (e.target !== viewport && e.target !== infiniteGrid && e.target !== worldLayer) return;
    selectBar(null);
    isPanning = true;
    panStartX = e.clientX - panX;
    panStartY = e.clientY - panY;
});

window.addEventListener('pointermove', (e) => {
    if (!isPanning) return;
    panX = e.clientX - panStartX;
    panY = e.clientY - panStartY;
    updateTransform();
});

window.addEventListener('pointerup', () => {
    isPanning = false;
});

viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomCanvas(e.deltaY < 0 ? 0.1 : -0.1);
}, { passive: false });

// Parser Persamaan Linear (ax + by + c = d)
function parseLinearEquation(eqStr) {
    if (!eqStr || !eqStr.includes('=')) return null;
    const [lhs, rhs] = eqStr.split('=').map(s => s.trim());
    let a = 0, b = 0, cLeft = 0, cRight = 0;

    function extractTerms(side, signMultiplier) {
        const normalized = side.replace(/-/g, '+-');
        const parts = normalized.split('+').map(p => p.trim()).filter(Boolean);
        parts.forEach(part => {
            if (part.endsWith('x')) {
                const coeffStr = part.slice(0, -1);
                const coeff = coeffStr === '' ? 1 : (coeffStr === '-' ? -1 : parseFloat(coeffStr));
                a += coeff * signMultiplier;
            } else if (part.endsWith('y')) {
                const coeffStr = part.slice(0, -1);
                const coeff = coeffStr === '' ? 1 : (coeffStr === '-' ? -1 : parseFloat(coeffStr));
                b += coeff * signMultiplier;
            } else {
                const num = parseFloat(part);
                if (!isNaN(num)) {
                    if (signMultiplier === 1) cLeft += num;
                    else cRight += num;
                }
            }
        });
    }

    extractTerms(lhs, 1);
    extractTerms(rhs, -1);
    return { a, b, cLeft, cRight, totalRhs: cRight };
}

function solveSystem(eq1, eq2) {
    if (eq1 && eq2) {
        // Sistem 2 persamaan: a1*x + b1*y = d1, a2*x + b2*y = d2
        const d1 = eq1.cRight - eq1.cLeft;
        const d2 = eq2.cRight - eq2.cLeft;
        const det = eq1.a * eq2.b - eq2.a * eq1.b;
        if (Math.abs(det) > 0.0001) {
            const x = (d1 * eq2.b - d2 * eq1.b) / det;
            const y = (eq1.a * d2 - eq2.a * d1) / det;
            return { x: Math.max(0.5, x), y: Math.max(0.5, y), mode: 'SPLDV' };
        }
    }
    if (eq1) {
        const d1 = eq1.cRight - eq1.cLeft;
        if (eq1.a !== 0 && eq1.b === 0) {
            return { x: Math.max(0.5, d1 / eq1.a), y: 2, mode: 'PLSV' };
        }
        if (eq1.b !== 0 && eq1.a === 0) {
            return { x: 2, y: Math.max(0.5, d1 / eq1.b), mode: 'PLSV' };
        }
        // 1 persamaan 2 variabel (misal x + y = 8)
        const xVal = Math.max(1, Math.floor(d1 / (Math.abs(eq1.a) + Math.abs(eq1.b))));
        const yVal = eq1.b !== 0 ? Math.max(0.5, (d1 - eq1.a * xVal) / eq1.b) : 2;
        return { x: xVal, y: yVal, mode: 'PLDV' };
    }
    return { x: 3, y: 4, mode: 'DEFAULT' };
}

function renderSideBars(sideStr, xVal, yVal, startX, startY) {
    const parts = sideStr.split('+').map(p => p.trim()).filter(Boolean);
    let currX = startX;

    parts.forEach(part => {
        if (part.endsWith('x')) {
            const countStr = part.slice(0, -1);
            const count = countStr === '' ? 1 : parseInt(countStr);
            for (let i = 0; i < count; i++) {
                createBar('x', xVal, COLORS['x'], currX, startY);
                currX += xVal * BASE_GRID;
            }
        } else if (part.endsWith('y')) {
            const countStr = part.slice(0, -1);
            const count = countStr === '' ? 1 : parseInt(countStr);
            for (let i = 0; i < count; i++) {
                createBar('y', yVal, COLORS['y'], currX, startY);
                currX += yVal * BASE_GRID;
            }
        } else {
            const num = parseFloat(part);
            if (!isNaN(num) && num > 0) {
                createBar(num, num, COLORS[num] || '#f0821e', currX, startY);
                currX += num * BASE_GRID;
            }
        }
    });
    return currX - startX;
}

function addTag(text, x, y, colorClass) {
    const tag = document.createElement('div');
    tag.className = `eq-tag ${colorClass}`;
    tag.style.transform = `translate(${x}px, ${y}px)`;
    tag.innerText = text;
    worldLayer.appendChild(tag);
}

function visualizeSystem() {
    const raw1 = document.getElementById('eq1-input').value.trim();
    const raw2 = document.getElementById('eq2-input').value.trim();
    if (!raw1) return;

    clearWorkspace(false);

    const parsed1 = parseLinearEquation(raw1);
    const parsed2 = parseLinearEquation(raw2);
    const sol = solveSystem(parsed1, parsed2);

    const xClean = Number.isInteger(sol.x) ? sol.x : sol.x.toFixed(1);
    const yClean = Number.isInteger(sol.y) ? sol.y : sol.y.toFixed(1);

    if (sol.mode === 'SPLDV') {
        solutionText.innerText = `Solusi SPLDV: x = ${xClean}, y = ${yClean}`;
    } else if (sol.mode === 'PLSV') {
        solutionText.innerText = `Nilai Variabel: x = ${xClean} unit`;
    } else {
        solutionText.innerText = `Model: x = ${xClean}, y = ${yClean}`;
    }

    let currentY = 40;

    if (parsed1 && raw1.includes('=')) {
        const [lhs1, rhs1] = raw1.split('=').map(s => s.trim());
        addTag(`Persamaan 1: ${raw1}`, 0, currentY - 24, 'bg-amber-100 text-amber-800 border border-amber-300');
        renderSideBars(rhs1, sol.x, sol.y, 0, currentY);
        renderSideBars(lhs1, sol.x, sol.y, 0, currentY + BASE_GRID);
        currentY += BASE_GRID * 3 + 20;
    }

    if (parsed2 && raw2.includes('=')) {
        const [lhs2, rhs2] = raw2.split('=').map(s => s.trim());
        addTag(`Persamaan 2: ${raw2}`, 0, currentY - 24, 'bg-teal-100 text-teal-800 border border-teal-300');
        renderSideBars(rhs2, sol.x, sol.y, 0, currentY);
        renderSideBars(lhs2, sol.x, sol.y, 0, currentY + BASE_GRID);
    }

    updateGuides();
}

function loadPreset(eq1, eq2) {
    document.getElementById('eq1-input').value = eq1;
    document.getElementById('eq2-input').value = eq2;
    visualizeSystem();
}

function findFreeSlot(startX, startY, units, ignoreId = null) {
    let x = startX;
    let y = snap(startY);
    const w = units * BASE_GRID;

    const isColliding = (cx, cy) => bars.some(b => {
        if (b.id === ignoreId) return false;
        const bw = b.units * BASE_GRID;
        return Math.abs(b.y - cy) < BASE_GRID / 2 && !(cx + w <= b.x + 0.5 || cx >= b.x + bw - 0.5);
    });

    let guard = 0;
    while (isColliding(x, y) && guard < 40) {
        const blocker = bars.find(b => b.id !== ignoreId && Math.abs(b.y - y) < BASE_GRID / 2 && !(x + w <= b.x + 0.5 || x >= b.x + b.units * BASE_GRID - 0.5));
        if (blocker) {
            x = blocker.x + blocker.units * BASE_GRID;
        } else {
            x += BASE_GRID / 2;
        }
        guard++;
    }
    return { x, y };
}

function createBar(label, units, color, x = 0, y = 0) {
    const id = 'b-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const pos = findFreeSlot(x, y, units);

    const el = document.createElement('div');
    el.id = id;
    el.className = 'math-bar absolute flex items-center justify-center font-bold text-white cursor-move';
    el.style.width = `${units * BASE_GRID - 3}px`;
    el.style.height = `${BASE_GRID - 3}px`;
    el.style.backgroundColor = color;
    el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;

    const span = document.createElement('span');
    span.className = 'bar-lbl text-base pointer-events-none truncate px-1';
    span.innerText = showLabels ? label : '';
    el.appendChild(span);

    const resizer = document.createElement('div');
    resizer.className = 'bar-resizer';
    resizer.title = 'Tarik untuk ubah panjang unit';
    el.appendChild(resizer);

    const barObj = { id, label, units, color, x: pos.x, y: pos.y, el };
    bars.push(barObj);
    worldLayer.appendChild(el);

    el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        selectBar(barObj);
        editActiveBarLabel();
    });

    setupBarInteraction(barObj, resizer);
    return barObj;
}

function setupBarInteraction(barObj, resizer) {
    let mode = null; // 'drag' atau 'resize'
    let startX = 0, startY = 0;
    let origX = 0, origY = 0, origUnits = 1;

    barObj.el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        selectBar(barObj);
        startX = e.clientX;
        startY = e.clientY;
        origX = barObj.x;
        origY = barObj.y;
        origUnits = barObj.units;

        if (e.target === resizer) {
            mode = 'resize';
        } else {
            mode = 'drag';
            barObj.el.classList.add('dragging');
        }
        barObj.el.setPointerCapture(e.pointerId);
    });

    barObj.el.addEventListener('pointermove', (e) => {
        if (!mode) return;
        const dx = (e.clientX - startX) / scale;
        const dy = (e.clientY - startY) / scale;

        if (mode === 'drag') {
            barObj.x = origX + dx;
            barObj.y = origY + dy;
            barObj.el.style.transform = `translate(${barObj.x}px, ${barObj.y}px)`;
        } else if (mode === 'resize') {
            const newUnits = Math.max(0.5, Math.round((origUnits + dx / BASE_GRID) * 2) / 2);
            barObj.units = newUnits;
            barObj.el.style.width = `${newUnits * BASE_GRID - 3}px`;
            const unitInput = document.getElementById('active-bar-units');
            if (unitInput && selectedBar && selectedBar.id === barObj.id) {
                unitInput.value = newUnits;
                activeBarLabel.innerText = `Bar: ${barObj.label}`;
            }
        }
        updateGuides();
    });

    barObj.el.addEventListener('pointerup', (e) => {
        if (!mode) return;
        if (mode === 'drag') {
            barObj.el.classList.remove('dragging');
            const cleanPos = findFreeSlot(barObj.x, barObj.y, barObj.units, barObj.id);
            barObj.x = cleanPos.x;
            barObj.y = cleanPos.y;
            barObj.el.style.transform = `translate(${barObj.x}px, ${barObj.y}px)`;
        }
        mode = null;
        barObj.el.releasePointerCapture(e.pointerId);
        updateGuides();
    });
}

function selectBar(barObj) {
    bars.forEach(b => b.el.classList.remove('selected'));
    selectedBar = barObj;
    if (barObj) {
        barObj.el.classList.add('selected');
        activeBarLabel.innerText = `Bar: ${barObj.label}`;
        const unitInput = document.getElementById('active-bar-units');
        if (unitInput) unitInput.value = barObj.units;
        barActions.classList.remove('hidden');
    } else {
        barActions.classList.add('hidden');
    }
}

function setActiveBarUnits(val) {
    if (!selectedBar) return;
    const newUnits = parseFloat(val);
    if (isNaN(newUnits) || newUnits < 0.5) return;
    selectedBar.units = newUnits;
    selectedBar.el.style.width = `${newUnits * BASE_GRID - 3}px`;
    snapRowTight(selectedBar.y);
    updateGuides();
}

function changeActiveBarUnits(delta) {
    if (!selectedBar) return;
    const newUnits = Math.max(0.5, Math.round((selectedBar.units + delta) * 2) / 2);
    selectedBar.units = newUnits;
    selectedBar.el.style.width = `${newUnits * BASE_GRID - 3}px`;
    const unitInput = document.getElementById('active-bar-units');
    if (unitInput) unitInput.value = newUnits;
    snapRowTight(selectedBar.y);
    updateGuides();
}

function snapRowTight(rowY) {
    const rowBars = bars
        .filter(b => Math.abs(b.y - rowY) < BASE_GRID / 2)
        .sort((a, b) => a.x - b.x);
    if (rowBars.length < 2) return;
    let currX = rowBars[0].x;
    rowBars.forEach(b => {
        b.x = currX;
        b.el.style.transform = `translate(${b.x}px, ${b.y}px)`;
        currX += b.units * BASE_GRID;
    });
}

function addManualBar(val) {
    const units = typeof val === 'number' ? val : 3;
    const color = COLORS[val] || '#f0821e';
    const b = createBar(val, units, color, 0, 0);
    selectBar(b);
    updateGuides();
}

function duplicateActiveBar() {
    if (!selectedBar) return;
    const b = createBar(selectedBar.label, selectedBar.units, selectedBar.color, selectedBar.x + BASE_GRID, selectedBar.y + BASE_GRID);
    selectBar(b);
    updateGuides();
}

function splitActiveBar() {
    if (!selectedBar || selectedBar.units <= 1) return;
    const count = Math.floor(selectedBar.units);
    const { x, y, color } = selectedBar;
    deleteActiveBar();
    for (let i = 0; i < count; i++) {
        createBar(1, 1, color, x + i * BASE_GRID, y);
    }
    updateGuides();
}

function deleteActiveBar() {
    if (!selectedBar) return;
    selectedBar.el.remove();
    bars = bars.filter(b => b.id !== selectedBar.id);
    selectBar(null);
    updateGuides();
}

function editActiveBarLabel() {
    if (!selectedBar) return;
    const newLabel = prompt('Ubah label bar:', selectedBar.label);
    if (newLabel !== null && newLabel.trim() !== '') {
        selectedBar.label = newLabel.trim();
        const span = selectedBar.el.querySelector('.bar-lbl');
        if (span) span.innerText = showLabels ? selectedBar.label : '';
        activeBarLabel.innerText = `Bar: ${selectedBar.label}`;
    }
}

function updateGuides() {
    if (!showGuides || bars.length < 2) {
        guideLeft.classList.add('hidden');
        guideRight.classList.add('hidden');
        return;
    }
    const minX = Math.min(...bars.map(b => b.x));
    const maxX = Math.max(...bars.map(b => b.x + b.units * BASE_GRID));
    const minY = Math.min(...bars.map(b => b.y));
    const maxY = Math.max(...bars.map(b => b.y + BASE_GRID));

    guideLeft.style.left = `${minX}px`;
    guideLeft.style.top = `${minY - 8}px`;
    guideLeft.style.height = `${maxY - minY + 16}px`;
    guideLeft.classList.remove('hidden');

    guideRight.style.left = `${maxX}px`;
    guideRight.style.top = `${minY - 8}px`;
    guideRight.style.height = `${maxY - minY + 16}px`;
    guideRight.classList.remove('hidden');
}

function toggleLabels() {
    showLabels = !showLabels;
    document.getElementById('lbl-status').innerText = showLabels ? 'ON' : 'OFF';
    bars.forEach(b => {
        const span = b.el.querySelector('.bar-lbl');
        if (span) span.innerText = showLabels ? b.label : '';
    });
}

function toggleGuides() {
    showGuides = !showGuides;
    document.getElementById('guide-status').innerText = showGuides ? 'ON' : 'OFF';
    updateGuides();
}

function toggleMobileDrawer() {
    if (window.innerWidth >= 768) return;
    const body = document.getElementById('panel-body');
    const icon = document.getElementById('drawer-chevron');
    body.classList.toggle('hidden');
    icon.classList.toggle('fa-chevron-down');
    icon.classList.toggle('fa-chevron-up');
}

function clearWorkspace(resetText = true) {
    bars.forEach(b => b.el.remove());
    bars = [];
    document.querySelectorAll('.eq-tag').forEach(t => t.remove());
    selectBar(null);
    updateGuides();
    if (resetText) solutionText.innerText = 'Kanvas Kosong';
}

window.addEventListener('load', () => {
    resetView();
    visualizeSystem();
});