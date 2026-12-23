/**
 * Suncrest Kart GP - Track Data & Circuit Generator
 * Defines 6 original racers, 3 original tracks (Suncrest Bay, Cinderbend Canyon, Lantern Harbor),
 * closed Catmull-Rom spline circuits, deterministic segment raycaster properties,
 * elevation, boost pads, shortcut ranges, and roadside scenery props.
 */
(function(global) {
    'use strict';

    const SEG_LEN = 200;
    const NUM_SEGS = 320;
    const TRACK_LEN = SEG_LEN * NUM_SEGS; // 64000
    const TOTAL_LAPS = 3;
    const ROAD_HALF_WIDTH = 1.0;

    const RACERS = [
        { id: 'player', num: '01', name: 'Mina Vex', isPlayer: true, primary: '#e8453c', secondary: '#fff4e6', helmet: '#ffcf56', skill: 1.0, preferredLine: 0.0 },
        { id: 'ai1', num: '02', name: 'Torin Vale', isPlayer: false, primary: '#2575fc', secondary: '#cde3ff', helmet: '#ffffff', skill: 0.99, preferredLine: -0.28 },
        { id: 'ai2', num: '03', name: 'Sora Kestrel', isPlayer: false, primary: '#f2b705', secondary: '#222631', helmet: '#ff5232', skill: 0.96, preferredLine: 0.25 },
        { id: 'ai3', num: '04', name: 'Bram Oakhart', isPlayer: false, primary: '#19b87a', secondary: '#eafff5', helmet: '#ffe270', skill: 0.93, preferredLine: -0.15 },
        { id: 'ai4', num: '05', name: 'Nia Solis', isPlayer: false, primary: '#8a4fff', secondary: '#efe5ff', helmet: '#62f5d8', skill: 0.90, preferredLine: 0.34 },
        { id: 'ai5', num: '06', name: 'Koji Drift', isPlayer: false, primary: '#ff7a1a', secondary: '#292226', helmet: '#fff2cc', skill: 0.87, preferredLine: -0.38 }
    ];

    const TRACK_SPECS = [
        {
            id: 'suncrest',
            name: 'Suncrest Bay',
            subtitle: 'Mediterranean Turquoise Waters & Terracotta Cliffs',
            shortcutHint: 'Coastal Dirt Cutoff at Hairpin Turn 3',
            palette: {
                skyTop: '#1fa2ff',
                skyBot: '#12d8fa',
                horizonGlow: '#ffefba',
                sunColor: '#fff9e6',
                mountainFar: '#2b580c',
                mountainNear: '#3b7a12',
                grassA: '#1eb842',
                grassB: '#189c37',
                roadA: '#383b44',
                roadB: '#2f323a',
                curbA: '#e8453c',
                curbB: '#fff4e6',
                laneColor: '#fff4e6',
                dirtA: '#d4a373',
                dirtB: '#bc6c25',
                bannerPrimary: '#e8453c',
                bannerAccent: '#fff4e6'
            },
            waypoints: [
                [0, 0, 0], [4000, 100, 20], [8000, 400, 40], [12000, 800, 10],
                [15000, 3000, -20], [18000, 6000, -40], [20000, 10000, 0],
                [21000, 14000, 60], [20000, 18000, 100], [17000, 21000, 50],
                [13000, 22000, 0], [8000, 21000, -30], [4000, 18000, -20],
                [1500, 12000, 0], [500, 6000, 10], [0, 0, 0]
            ],
            shortcutRanges: [
                { startSeg: 62, endSeg: 88, side: -1, label: 'COASTAL CUT' },
                { startSeg: 205, endSeg: 232, side: 1, label: 'CLIFF PASS' }
            ],
            boostPads: [
                { seg: 24, d: 0.0, width: 0.8 },
                { seg: 86, d: -1.3, width: 0.7 },
                { seg: 145, d: 0.2, width: 0.8 },
                { seg: 218, d: 1.3, width: 0.7 },
                { seg: 290, d: -0.4, width: 0.8 }
            ],
            itemRows: [12, 86, 166, 246]
        },
        {
            id: 'cinderbend',
            name: 'Cinderbend Canyon',
            subtitle: 'Burnt Ochre Mesas & Sunset Red-Sand Gaps',
            shortcutHint: 'Red-Sand Mesa Canyon Cut',
            palette: {
                skyTop: '#ff4e50',
                skyBot: '#f9d423',
                horizonGlow: '#ff9966',
                sunColor: '#ffffff',
                mountainFar: '#8b2600',
                mountainNear: '#b33900',
                grassA: '#c45c3d',
                grassB: '#a84c31',
                roadA: '#423632',
                roadB: '#382e2b',
                curbA: '#f2b705',
                curbB: '#222631',
                laneColor: '#f2b705',
                dirtA: '#e76f51',
                dirtB: '#f4a261',
                bannerPrimary: '#f2b705',
                bannerAccent: '#ff4e50'
            },
            waypoints: [
                [0, 0, 0], [2000, 3000, 40], [4000, 7000, 80], [7000, 11000, 120],
                [11000, 14000, 60], [16000, 15000, 0], [21000, 14000, -60],
                [25000, 11000, -20], [28000, 7000, 40], [29000, 3000, 80],
                [27000, 1000, 40], [23000, 200, 0], [17000, 0, -20],
                [10000, 200, -10], [4000, 100, 0], [0, 0, 0]
            ],
            shortcutRanges: [
                { startSeg: 55, endSeg: 82, side: 1, label: 'MESA GAP' },
                { startSeg: 195, endSeg: 222, side: -1, label: 'CANYON CUT' }
            ],
            boostPads: [
                { seg: 30, d: 0.2, width: 0.8 },
                { seg: 95, d: 1.2, width: 0.7 },
                { seg: 155, d: -0.3, width: 0.8 },
                { seg: 210, d: -1.2, width: 0.7 },
                { seg: 280, d: 0.0, width: 0.8 }
            ],
            itemRows: [14, 92, 172, 252]
        },
        {
            id: 'lantern',
            name: 'Lantern Harbor',
            subtitle: 'Twilight Indigo Sea & Glowing Paper Lanterns',
            shortcutHint: 'Timber Boardwalk Pier Dock Cut',
            palette: {
                skyTop: '#0f0c29',
                skyBot: '#302b63',
                horizonGlow: '#ff7a1a',
                sunColor: '#ffbb33',
                mountainFar: '#111936',
                mountainNear: '#1c284f',
                grassA: '#1a3a4b',
                grassB: '#142d3a',
                roadA: '#2d3238',
                roadB: '#24282c',
                curbA: '#ff7a1a',
                curbB: '#27d7ff',
                laneColor: '#ff7a1a',
                dirtA: '#8d6e63',
                dirtB: '#6d4c41',
                bannerPrimary: '#ff7a1a',
                bannerAccent: '#27d7ff'
            },
            waypoints: [
                [0, 0, 0], [0, 5000, 20], [2000, 10000, 40], [6000, 14000, 20],
                [12000, 16000, 0], [18000, 15000, -20], [23000, 12000, 10],
                [26000, 8000, 40], [27000, 4000, 20], [25000, 1500, 0],
                [20000, 200, -10], [15000, 0, 0], [10000, 200, 10],
                [5000, 100, 0], [2000, 50, 0], [0, 0, 0]
            ],
            shortcutRanges: [
                { startSeg: 48, endSeg: 75, side: -1, label: 'DOCK CUT' },
                { startSeg: 188, endSeg: 215, side: 1, label: 'PIER PASS' }
            ],
            boostPads: [
                { seg: 20, d: -0.3, width: 0.8 },
                { seg: 78, d: 1.2, width: 0.7 },
                { seg: 140, d: 0.4, width: 0.8 },
                { seg: 205, d: -1.2, width: 0.7 },
                { seg: 275, d: 0.1, width: 0.8 }
            ],
            itemRows: [10, 80, 160, 240]
        }
    ];

    function buildTrack(trackIndex) {
        const spec = TRACK_SPECS[trackIndex % TRACK_SPECS.length];
        const segments = [];
        const wp = spec.waypoints;
        const totalWp = wp.length;

        // Sample closed spline into NUM_SEGS segments
        for (let i = 0; i < NUM_SEGS; i++) {
            const t = (i / NUM_SEGS) * totalWp;
            const pIdx = Math.floor(t);
            const pNext1 = (pIdx + 1) % totalWp;
            const pNext2 = (pIdx + 2) % totalWp;
            const pPrev = (pIdx - 1 + totalWp) % totalWp;
            const frac = t - pIdx;

            const p0 = wp[pPrev];
            const p1 = wp[pIdx];
            const p2 = wp[pNext1];
            const p3 = wp[pNext2];

            // Catmull-Rom spline interpolation for smooth 2D world coordinates & elevation
            const x = catmullRom(p0[0], p1[0], p2[0], p3[0], frac);
            const y = catmullRom(p0[1], p1[1], p2[1], p3[1], frac);
            const elev = catmullRom(p0[2], p1[2], p2[2], p3[2], frac);

            segments.push({
                index: i,
                s: i * SEG_LEN,
                x,
                y,
                elev,
                curve: 0,
                x2d: 0,
                y2d: 0,
                boostPad: null,
                shortcut: null,
                itemRow: spec.itemRows.includes(i),
                props: []
            });
        }

        // Compute tangent heading, curvature, and normalized 2D minimap coordinates
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < NUM_SEGS; i++) {
            const curr = segments[i];
            const next = segments[(i + 1) % NUM_SEGS];
            const prev = segments[(i - 1 + NUM_SEGS) % NUM_SEGS];

            const dx1 = next.x - curr.x;
            const dy1 = next.y - curr.y;
            const dx2 = curr.x - prev.x;
            const dy2 = curr.y - prev.y;

            const angle1 = Math.atan2(dy1, dx1);
            const angle2 = Math.atan2(dy2, dx2);
            let diff = angle1 - angle2;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;

            curr.curve = Math.max(-3.2, Math.min(3.2, diff * 14.0));
            if (i < 22 || i > 300) curr.curve *= 0.15; // smooth start/finish straight

            if (curr.x < minX) minX = curr.x;
            if (curr.x > maxX) maxX = curr.x;
            if (curr.y < minY) minY = curr.y;
            if (curr.y > maxY) maxY = curr.y;
        }

        // Normalize minimap coords into [0.08 .. 0.92]
        const rangeX = Math.max(1, maxX - minX);
        const rangeY = Math.max(1, maxY - minY);
        for (let i = 0; i < NUM_SEGS; i++) {
            const seg = segments[i];
            seg.x2d = 0.1 + 0.8 * ((seg.x - minX) / rangeX);
            seg.y2d = 0.1 + 0.8 * ((seg.y - minY) / rangeY);
        }

        // Assign Boost Pads
        for (const bp of spec.boostPads) {
            if (segments[bp.seg]) {
                segments[bp.seg].boostPad = { d: bp.d, width: bp.width };
            }
        }

        // Assign Shortcuts
        for (const sc of spec.shortcutRanges) {
            for (let i = sc.startSeg; i <= sc.endSeg; i++) {
                const idx = (i + NUM_SEGS) % NUM_SEGS;
                segments[idx].shortcut = {
                    side: sc.side,
                    minD: sc.side < 0 ? -1.85 : 0.95,
                    maxD: sc.side < 0 ? -0.95 : 1.85,
                    label: sc.label
                };
            }
        }

        // Assign Scenery Props
        for (let i = 0; i < NUM_SEGS; i += 4) {
            const seg = segments[i];
            if (Math.abs(seg.curve) > 1.4) {
                seg.props.push({ type: seg.curve > 0 ? 'sign_left' : 'sign_right', offset: seg.curve > 0 ? -1.35 : 1.35 });
            }
            if (i % 12 === 0) {
                const propType = spec.id === 'suncrest' ? (i % 24 === 0 ? 'palm' : 'villa') : (spec.id === 'cinderbend' ? 'arch' : 'lantern');
                seg.props.push({ type: propType, offset: -1.65 });
                seg.props.push({ type: propType, offset: 1.65 });
            }
        }

        return {
            spec,
            name: spec.name,
            SEG_LEN,
            NUM_SEGS,
            TRACK_LEN,
            segments
        };
    }

    function catmullRom(p0, p1, p2, p3, t) {
        const v0 = (p2 - p0) * 0.5;
        const v1 = (p3 - p1) * 0.5;
        const t2 = t * t;
        const t3 = t2 * t;
        return (2 * p1 - 2 * p2 + v0 + v1) * t3 +
               (-3 * p1 + 3 * p2 - 2 * v0 - v1) * t2 +
               v0 * t + p1;
    }

    function getSegmentAt(trackOrS, sOrSegments) {
        let trackLen = TRACK_LEN;
        let segs = null;
        let targetS = 0;

        if (typeof trackOrS === 'number') {
            targetS = trackOrS;
            segs = sOrSegments;
            if (segs && segs.length && segs[0].track) trackLen = segs[0].track.TRACK_LEN;
        } else if (trackOrS && typeof trackOrS === 'object') {
            const trk = trackOrS;
            trackLen = trk.TRACK_LEN || TRACK_LEN;
            segs = trk.segments;
            targetS = typeof sOrSegments === 'number' ? sOrSegments : 0;
        }

        if (!segs || segs.length === 0) return { index: 0, s: 0, curve: 0, elev: 0, x2d: 0.5, y2d: 0.5 };
        const normS = ((targetS % trackLen) + trackLen) % trackLen;
        const idx = Math.floor(normS / SEG_LEN) % segs.length;
        return segs[idx] || segs[0];
    }

    const SuncrestTracks = {
        SEG_LEN,
        NUM_SEGS,
        TRACK_LEN,
        TOTAL_LAPS,
        ROAD_HALF_WIDTH,
        RACERS,
        TRACK_SPECS,
        buildTrack,
        getSegmentAt
    };

    global.SuncrestTracks = SuncrestTracks;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = SuncrestTracks;
    }
})(typeof window !== 'undefined' ? window : globalThis);
