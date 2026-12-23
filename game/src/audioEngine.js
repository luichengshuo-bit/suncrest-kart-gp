/**
 * Suncrest Kart GP - Web Audio Procedural Sound Synthesizer
 * Generates all arcade sound effects, engine roars, countdowns, and musical stingers
 * dynamically via Web Audio API with zero external audio files.
 */
(function(global) {
    'use strict';

    let audioCtx = null;
    let masterGain = null;
    let enabled = true;
    let engineOsc = null;
    let engineGain = null;
    let driftNoiseNode = null;
    let driftGainNode = null;

    function unlock() {
        if (!audioCtx) {
            try {
                const AudioContextClass = window.AudioContext || window.webkitAudioContext;
                if (!AudioContextClass) return;
                audioCtx = new AudioContextClass();
                masterGain = audioCtx.createGain();
                masterGain.gain.value = 0.4;
                masterGain.connect(audioCtx.destination);

                // Setup continuous engine synth
                engineOsc = audioCtx.createOscillator();
                engineOsc.type = 'sawtooth';
                engineOsc.frequency.value = 75;

                const filter = audioCtx.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.value = 450;

                engineGain = audioCtx.createGain();
                engineGain.gain.value = 0.0;

                engineOsc.connect(filter);
                filter.connect(engineGain);
                engineGain.connect(masterGain);
                engineOsc.start();
            } catch (e) {
                console.warn('AudioContext init failed:', e);
            }
        }
        if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    }

    function toggle() {
        enabled = !enabled;
        if (masterGain) {
            masterGain.gain.value = enabled ? 0.4 : 0.0;
        }
        return enabled;
    }

    function isEnabled() {
        return enabled;
    }

    function updateEngine(speedRatio, isDrifting, isBoosting) {
        if (!audioCtx || !enabled || !engineOsc || !engineGain) return;
        const freq = 65 + speedRatio * 190 + (isBoosting ? 140 : 0);
        engineOsc.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.05);
        engineGain.gain.setTargetAtTime(0.12 + speedRatio * 0.18, audioCtx.currentTime, 0.05);
    }

    function stopEngine() {
        if (engineGain) {
            engineGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.1);
        }
    }

    function playTone(freq, type, duration, vol = 0.2, freqEnd = null) {
        if (!audioCtx || !enabled) return;
        unlock();

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        if (freqEnd !== null) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), audioCtx.currentTime + duration);
        }

        gain.gain.setValueAtTime(vol, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    }

    function playCountdown(isGo) {
        playTone(isGo ? 880 : 440, 'sine', isGo ? 0.45 : 0.15, 0.35);
    }

    function playItemPickup() {
        if (!audioCtx || !enabled) return;
        playTone(440, 'triangle', 0.12, 0.25, 880);
        setTimeout(() => playTone(880, 'triangle', 0.18, 0.25, 1320), 75);
    }

    function playBoost(level) {
        playTone(350 + level * 120, 'sawtooth', 0.35, 0.3, 140);
    }

    function playWarning() {
        playTone(1200, 'sine', 0.1, 0.2);
        setTimeout(() => playTone(1200, 'sine', 0.1, 0.2), 150);
    }

    function playSpinOut() {
        playTone(280, 'sawtooth', 0.45, 0.3, 50);
    }

    function playShieldBlock() {
        playTone(1400, 'sine', 0.25, 0.25, 2200);
    }

    function playLap(isFinal) {
        playTone(660, 'triangle', 0.2, 0.3);
        setTimeout(() => playTone(isFinal ? 990 : 880, 'triangle', 0.35, 0.3), 150);
    }

    function playFinish(isWin) {
        if (!audioCtx || !enabled) return;
        const notes = isWin ? [523, 659, 784, 1046] : [440, 392, 330, 220];
        notes.forEach((freq, i) => {
            setTimeout(() => playTone(freq, 'triangle', 0.25, 0.35), i * 150);
        });
    }

    const SuncrestAudio = {
        isEnabled,
        toggle,
        unlock,
        updateEngine,
        stopEngine,
        playCountdown,
        playItemPickup,
        playBoost,
        playWarning,
        playSpinOut,
        playShieldBlock,
        playLap,
        playFinish
    };

    global.SuncrestAudio = SuncrestAudio;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = SuncrestAudio;
    }
})(typeof window !== 'undefined' ? window : globalThis);
