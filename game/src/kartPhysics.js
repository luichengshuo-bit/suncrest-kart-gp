/**
 * Suncrest Kart GP - Kart Physics & Race Simulation Engine
 * Implements arcade drift mechanics, 3-tier mini-turbo boost accumulation, centrifugal curve force,
 * off-road traction penalties, shortcut progress bonuses, spin-out hit recovery, and standings.
 */
(function(global) {
    'use strict';

    const BASE_MAX_SPEED = 4500;
    const BOOST_SPEED = 5950;
    const OFFROAD_MAX_SPEED = 2550;
    const ACCEL = 3200;
    const BRAKE_DECEL = 4400;
    const COAST_DECEL = 1150;

    function createKarts(track, racersOrModule) {
        let racers = null;
        if (Array.isArray(racersOrModule)) {
            racers = racersOrModule;
        } else if (racersOrModule && racersOrModule.RACERS) {
            racers = racersOrModule.RACERS;
        } else if (window.SuncrestTracks && window.SuncrestTracks.RACERS) {
            racers = window.SuncrestTracks.RACERS;
        } else {
            racers = [
                { id: 'player', num: '01', name: 'Mina Vex', isPlayer: true, primary: '#e8453c', secondary: '#fff4e6', helmet: '#ffcf56', skill: 1.0, preferredLine: 0.0 },
                { id: 'ai1', num: '02', name: 'Torin Vale', isPlayer: false, primary: '#2575fc', secondary: '#cde3ff', helmet: '#ffffff', skill: 0.99, preferredLine: -0.28 },
                { id: 'ai2', num: '03', name: 'Sora Kestrel', isPlayer: false, primary: '#f2b705', secondary: '#222631', helmet: '#ff5232', skill: 0.96, preferredLine: 0.25 },
                { id: 'ai3', num: '04', name: 'Bram Oakhart', isPlayer: false, primary: '#19b87a', secondary: '#eafff5', helmet: '#ffe270', skill: 0.93, preferredLine: -0.15 },
                { id: 'ai4', num: '05', name: 'Nia Solis', isPlayer: false, primary: '#8a4fff', secondary: '#efe5ff', helmet: '#62f5d8', skill: 0.90, preferredLine: 0.34 },
                { id: 'ai5', num: '06', name: 'Koji Drift', isPlayer: false, primary: '#ff7a1a', secondary: '#292226', helmet: '#fff2cc', skill: 0.87, preferredLine: -0.38 }
            ];
        }

        const trackLen = (track && track.TRACK_LEN) || 64000;
        const gridOffsets = [
            { sOff: -140, d: -0.38 }, // P1 Torin Vale
            { sOff: -240, d: 0.38 },  // P2 Sora Kestrel
            { sOff: -340, d: -0.38 }, // P3 Bram Oakhart
            { sOff: -440, d: 0.38 },  // P4 Nia Solis
            { sOff: -560, d: -0.38 }, // P5 Mina Vex (Player)
            { sOff: -660, d: 0.38 }   // P6 Koji Drift
        ];

        const karts = [];
        for (let i = 0; i < racers.length; i++) {
            const r = racers[i];
            const grid = gridOffsets[i % gridOffsets.length];
            const startS = (trackLen + grid.sOff) % trackLen;

            karts.push({
                id: r.id || `kart_${i}`,
                num: r.num || String(i + 1).padStart(2, '0'),
                name: r.name || `Racer ${i + 1}`,
                isPlayer: !!r.isPlayer,
                primary: r.primary || '#e8453c',
                secondary: r.secondary || '#fff4e6',
                helmet: r.helmet || '#ffffff',
                skill: r.skill || 0.95,
                preferredLine: r.preferredLine || 0.0,
                s: startS,
                d: grid.d,
                totalProgress: grid.sOff,
                lap: 1,
                maxLap: 3,
                speed: 0,
                steer: 0,
                driftDir: 0,
                driftCharge: 0,
                driftTier: 0,
                boostTimer: 0,
                boostLevel: 0,
                spinTimer: 0,
                spinDuration: 0.85,
                invulnTimer: 0,
                aegisTimer: 0,
                incomingWarning: 0,
                heldItem: null,
                itemCharges: 0,
                itemRouletteTimer: 0,
                finished: false,
                finishTime: 0,
                lapStartTime: 0,
                bestLapTime: Infinity,
                rank: i + 1,
                itemsPicked: 0,
                driftBoosts: 0,
                shortcutsTaken: 0,
                shortcutCooldown: 0
            });
        }

        return karts;
    }

    function getSegmentAt(track, s) {
        const segs = track && track.segments ? track.segments : null;
        if (!segs || segs.length === 0) return { index: 0, s: 0, curve: 0, elev: 0, x2d: 0.5, y2d: 0.5 };
        const trackLen = (track && track.TRACK_LEN) || 64000;
        const segLen = (track && track.SEG_LEN) || (track && track.spec && track.spec.SEG_LEN) || 200;
        const normS = ((s % trackLen) + trackLen) % trackLen;
        const idx = Math.floor(normS / segLen) % segs.length;
        return segs[idx] || segs[0];
    }

    function stepKart(kart, input, track, dt, raceTime, events) {
        if (!kart || kart.finished) return;

        const trackLen = track.TRACK_LEN || 64000;
        const segmentFinder = window.SuncrestTracks && window.SuncrestTracks.getSegmentAt ? window.SuncrestTracks.getSegmentAt : getSegmentAt;
        const seg = segmentFinder(track, kart.s);

        // Decay Timers
        if (kart.boostTimer > 0) kart.boostTimer = Math.max(0, kart.boostTimer - dt);
        if (kart.invulnTimer > 0) kart.invulnTimer = Math.max(0, kart.invulnTimer - dt);
        if (kart.aegisTimer > 0) kart.aegisTimer = Math.max(0, kart.aegisTimer - dt);
        if (kart.incomingWarning > 0) kart.incomingWarning = Math.max(0, kart.incomingWarning - dt);
        if (kart.shortcutCooldown > 0) kart.shortcutCooldown = Math.max(0, kart.shortcutCooldown - dt);
        if (kart.itemRouletteTimer > 0) kart.itemRouletteTimer = Math.max(0, kart.itemRouletteTimer - dt);

        // Spin-Out state
        if (kart.spinTimer > 0) {
            kart.spinTimer -= dt;
            kart.speed = Math.max(400, kart.speed - COAST_DECEL * dt * 2.0);
            kart.totalProgress += kart.speed * dt;
            kart.s = ((kart.totalProgress % trackLen) + trackLen) % trackLen;
            return;
        }

        // Surface Check: Boost Pad
        if (seg.boostPad && Math.abs(kart.d - seg.boostPad.d) < seg.boostPad.width * 0.7) {
            if (kart.boostTimer <= 0) {
                kart.boostTimer = 0.95;
                kart.boostLevel = 2;
                if (events) events.push({ type: 'pad', kartId: kart.id });
            }
        }

        // Surface Check: Shortcut
        let isShortcutZone = false;
        if (seg.shortcut && kart.d >= seg.shortcut.minD && kart.d <= seg.shortcut.maxD) {
            isShortcutZone = true;
            if (kart.shortcutCooldown <= 0) {
                kart.totalProgress += 450;
                kart.shortcutCooldown = 3.5;
                kart.shortcutsTaken++;
                if (events) events.push({ type: 'shortcut', kartId: kart.id, label: seg.shortcut.label });
            }
        }

        // Surface Check: Off-road penalty
        const isOffroad = Math.abs(kart.d) > 1.04 && !isShortcutZone;
        const topLimit = kart.boostTimer > 0 ? BOOST_SPEED : (isOffroad ? OFFROAD_MAX_SPEED : BASE_MAX_SPEED);

        // Throttle & Acceleration
        const throttle = input.throttle || 0;
        const brake = input.brake || 0;
        const steer = input.steer || 0;
        const isDrifting = !!input.drift;

        if (throttle > 0) {
            kart.speed = Math.min(topLimit, kart.speed + ACCEL * dt);
        } else if (brake > 0) {
            kart.speed = Math.max(0, kart.speed - BRAKE_DECEL * dt);
        } else {
            kart.speed = Math.max(0, kart.speed - COAST_DECEL * dt);
        }

        if (kart.boostTimer > 0) {
            kart.speed = Math.max(kart.speed, BOOST_SPEED * (kart.boostLevel > 2 ? 1.08 : 0.96));
        }

        // Intentional Drift Mechanics
        if (isDrifting && kart.speed > 1600 && Math.abs(steer) > 0.1 && kart.driftDir === 0) {
            kart.driftDir = Math.sign(steer);
        }

        if (kart.driftDir !== 0) {
            if (isDrifting && kart.speed > 1200) {
                const effectiveSteer = kart.driftDir * 0.72 + steer * 0.52;
                kart.d += effectiveSteer * 1.35 * dt;
                kart.driftCharge += dt * (0.9 + Math.abs(steer) * 0.6);
                kart.driftTier = kart.driftCharge >= 1.9 ? 3 : (kart.driftCharge >= 1.1 ? 2 : (kart.driftCharge >= 0.45 ? 1 : 0));
            } else {
                // Release drift
                if (kart.driftTier >= 1) {
                    const durations = [0, 0.65, 1.05, 1.55];
                    const dur = durations[kart.driftTier] || 0.8;
                    kart.boostTimer = Math.max(kart.boostTimer, dur);
                    kart.boostLevel = kart.driftTier;
                    kart.driftBoosts++;
                    if (events) events.push({ type: 'driftBoost', kartId: kart.id, tier: kart.driftTier });
                }
                kart.driftDir = 0;
                kart.driftCharge = 0;
                kart.driftTier = 0;
            }
        } else {
            // Normal steering
            kart.d += steer * 1.85 * dt;
        }

        // Centrifugal curve force
        const centrifugal = seg.curve * Math.pow(kart.speed / BASE_MAX_SPEED, 2) * 0.44 * dt;
        kart.d -= centrifugal;

        // Soft lateral boundaries
        kart.d = Math.max(-1.85, Math.min(1.85, kart.d));

        // Progress & Lap Progression
        const prevTotal = kart.totalProgress;
        kart.totalProgress += kart.speed * dt;
        kart.s = ((kart.totalProgress % trackLen) + trackLen) % trackLen;

        const prevLapCount = Math.floor(prevTotal / trackLen);
        const currLapCount = Math.floor(kart.totalProgress / trackLen);

        if (currLapCount >= 1 && currLapCount > prevLapCount) {
            const completedLap = currLapCount;
            const lapDur = raceTime - (kart.lapStartTime || 0);
            if (lapDur > 2.0 && lapDur < kart.bestLapTime) {
                kart.bestLapTime = lapDur;
            }
            kart.lapStartTime = raceTime;

            if (completedLap >= (kart.maxLap || 3) && !kart.finished) {
                kart.finished = true;
                kart.finishTime = raceTime;
                if (events) events.push({ type: 'finish', kartId: kart.id, rank: kart.rank });
            } else if (completedLap + 1 > kart.lap) {
                kart.lap = Math.min(3, completedLap + 1);
                if (events) events.push({ type: 'lap', kartId: kart.id, lap: kart.lap });
            }
        }
    }

    function resolveKartCollisions(karts, trackLenOrEvents, maybeEvents) {
        if (!karts || karts.length < 2) return;
        let trackLen = 64000;
        let events = [];

        if (typeof trackLenOrEvents === 'number') {
            trackLen = trackLenOrEvents;
            events = Array.isArray(maybeEvents) ? maybeEvents : [];
        } else if (Array.isArray(trackLenOrEvents)) {
            events = trackLenOrEvents;
        }

        for (let i = 0; i < karts.length; i++) {
            for (let j = i + 1; j < karts.length; j++) {
                const k1 = karts[i];
                const k2 = karts[j];
                if (k1.finished && k2.finished) continue;

                let ds = Math.abs(k1.s - k2.s);
                if (ds > trackLen * 0.5) ds = trackLen - ds;
                const dd = Math.abs(k1.d - k2.d);

                if (ds < 220 && dd < 0.32) {
                    const pushDir = Math.sign(k1.d - k2.d) || (i % 2 === 0 ? 1 : -1);
                    k1.d += pushDir * 0.08;
                    k2.d -= pushDir * 0.08;
                    const spdAvg = (k1.speed + k2.speed) * 0.5;
                    k1.speed = spdAvg * 0.98;
                    k2.speed = spdAvg * 0.98;
                }
            }
        }
    }

    function updateStandings(karts) {
        if (!karts) return;
        karts.sort((a, b) => {
            if (a.finished && b.finished) {
                return a.finishTime - b.finishTime;
            }
            if (a.finished) return -1;
            if (b.finished) return 1;
            return b.totalProgress - a.totalProgress;
        });

        for (let i = 0; i < karts.length; i++) {
            karts[i].rank = i + 1;
        }
    }

    const SuncrestPhysics = {
        BASE_MAX_SPEED,
        BOOST_SPEED,
        OFFROAD_MAX_SPEED,
        createKarts,
        getSegmentAt,
        stepKart,
        resolveKartCollisions,
        updateStandings
    };

    global.SuncrestPhysics = SuncrestPhysics;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = SuncrestPhysics;
    }
})(typeof window !== 'undefined' ? window : globalThis);
