/**
 * Suncrest Kart GP - AI Driver Intelligence
 * Implements intelligent rival racing lines, curve anticipation, drift-cornering,
 * hazard avoidance, item tactics, and fair competitive pace scaling.
 */
(function(global) {
    'use strict';

    function computeAiInput(kart, state, track, dt, trackLen) {
        if (kart.finished) {
            return { throttle: 0.65, brake: 0, steer: 0, drift: false, useItem: false };
        }

        if (kart.spinTimer > 0) {
            return { throttle: 0, brake: 0, steer: 0, drift: false, useItem: false };
        }

        const segments = track.segments;
        const numSegs = segments.length;
        const segLen = track.spec ? (track.spec.SEG_LEN || 200) : 200;

        // Look ahead 6 segments to anticipate curves and obstacles
        const lookAheadDist = 600 + kart.speed * 0.16 * kart.skill;
        const targetS = (kart.s + lookAheadDist) % trackLen;
        const targetIdx = Math.floor(targetS / segLen) % numSegs;
        const futureSeg = segments[targetIdx] || segments[0];

        // 1. Desired racing line (lean inside upcoming curves)
        const aheadCurve = futureSeg ? futureSeg.curve : 0;
        let targetD = kart.preferredLine - aheadCurve * 0.24 * kart.skill;

        // Check for nearby hazards (tar slicks) and dodge
        if (state && state.hazards) {
            for (const haz of state.hazards) {
                const ds = haz.s - kart.s;
                const wrappedDs = (ds + trackLen) % trackLen;
                if (wrappedDs > 0 && wrappedDs < 500 && Math.abs(haz.d - kart.d) < 0.45) {
                    targetD = haz.d < 0 ? 0.8 : -0.8; // steer away from tar
                }
            }
        }

        const diffD = targetD - kart.d;
        let steer = Math.max(-1, Math.min(1, diffD * 3.2));

        // 2. Drift cornering on sharp turns
        let drift = false;
        if (Math.abs(aheadCurve) > 1.6 && kart.speed > 2400 && Math.abs(steer) > 0.25) {
            drift = true;
        }

        // 3. Tactical item usage
        let useItem = false;
        if (kart.heldItem) {
            if (kart.heldItem === 'aegis' && (kart.incomingWarning > 0 || Math.random() < 0.05)) {
                useItem = true;
            } else if ((kart.heldItem === 'nitro' || kart.heldItem === 'triple_nitro') && (Math.abs(aheadCurve) < 0.8 || (futureSeg && futureSeg.shortcut))) {
                useItem = true;
            } else if (kart.heldItem === 'seeker' && Math.random() < 0.08) {
                useItem = true;
            } else if (kart.heldItem === 'tar' && Math.random() < 0.06) {
                useItem = true;
            }
        }

        // 4. Fair competitive throttle scaling (rubber-banding modest pace)
        let throttle = 1.0;
        let brake = 0.0;
        if (Math.abs(aheadCurve) > 2.2 && kart.speed > 3600) {
            throttle = 0.88;
            if (Math.abs(steer) > 0.7) brake = 0.15;
        }

        return {
            throttle,
            brake,
            steer: Math.max(-1, Math.min(1, steer)),
            drift,
            useItem
        };
    }

    const SuncrestAI = {
        computeAiInput
    };

    global.SuncrestAI = SuncrestAI;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = SuncrestAI;
    }
})(typeof window !== 'undefined' ? window : globalThis);
