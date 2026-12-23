/**
 * Suncrest Kart GP - Race Controller & Application Coordinator
 * Manages the main game loop, keyboard/mouse input handlers, track selection,
 * countdown sequence, race state transitions, and screenshot test mode (?shot=grid|drift|boost|finish).
 */
(function(global) {
    'use strict';

    let currentTrackIdx = 0;
    let gameState = null;
    let isRunning = false;
    let isScreenshotMode = false;
    let animFrameId = null;
    let lastTimestamp = 0;
    let testInputOverride = null;

    const inputState = {
        throttle: 0,
        brake: 0,
        steer: 0,
        drift: false,
        useItem: false
    };

    const keysDown = {};
    let mouseSteerEnabled = false;
    let mouseXNorm = 0.5;
    let rightMouseDown = false;

    function init() {
        const urlParams = new URLSearchParams(window.location.search);
        const shotParam = urlParams.get('shot');

        setupEventListeners();

        if (shotParam) {
            isScreenshotMode = true;
            applyScreenshotPreset(shotParam);
            const canvas = document.getElementById('race-canvas');
            if (canvas) {
                const ctx = canvas.getContext('2d');
                if (window.SuncrestRenderer && window.SuncrestRenderer.renderFrame) {
                    window.SuncrestRenderer.renderFrame(ctx, gameState, performance.now());
                }
                if (window.SuncrestHud && window.SuncrestHud.renderHud) {
                    window.SuncrestHud.renderHud(gameState);
                }
            }
            return;
        }

        selectTrack(0);
        updateTitleSelectionUI();
    }

    function selectTrack(idx) {
        currentTrackIdx = Math.max(0, Math.min(2, idx));
        const trackModule = window.SuncrestTracks;
        if (!trackModule) return;

        const track = trackModule.buildTrack(currentTrackIdx);
        const karts = window.SuncrestPhysics.createKarts(track, trackModule.RACERS);
        const items = window.SuncrestItems.createItemState(track);
        const playerKart = karts.find(k => k.isPlayer) || karts[0];

        gameState = {
            track: track,
            karts: karts,
            items: items,
            playerKart: playerKart,
            phase: 'title',
            raceTime: 0,
            countdown: 3.0,
            activeCallout: '',
            activeCalloutTimer: 0
        };

        const trackNameEl = document.getElementById('track-name');
        if (trackNameEl) trackNameEl.textContent = track.spec.name;
    }

    function startRace() {
        const trackModule = window.SuncrestTracks;
        const track = trackModule.buildTrack(currentTrackIdx);
        const karts = window.SuncrestPhysics.createKarts(track, trackModule.RACERS);
        const items = window.SuncrestItems.createItemState(track);
        const playerKart = karts.find(k => k.isPlayer) || karts[0];

        gameState = {
            track: track,
            karts: karts,
            items: items,
            playerKart: playerKart,
            phase: 'countdown',
            raceTime: 0,
            countdown: 3.5,
            activeCallout: 'READY',
            activeCalloutTimer: 1.2
        };

        const titleOverlay = document.getElementById('title-overlay');
        if (titleOverlay) titleOverlay.classList.add('hidden');

        const finishOverlay = document.getElementById('finish-overlay');
        if (finishOverlay) finishOverlay.classList.add('hidden');

        if (window.SuncrestAudio) {
            window.SuncrestAudio.unlock();
            window.SuncrestAudio.playCountdown(false);
        }

        if (!isRunning) {
            isRunning = true;
            lastTimestamp = performance.now();
            animFrameId = requestAnimationFrame(mainLoop);
        }
    }

    function restartRace() {
        startRace();
    }

    function setupEventListeners() {
        window.addEventListener('keydown', (e) => {
            keysDown[e.code] = true;

            if (e.code === 'KeyR') {
                restartRace();
            }
            if (e.code === 'KeyM') {
                if (window.SuncrestAudio) window.SuncrestAudio.toggle();
            }
            if (e.code === 'Escape') {
                const helpModal = document.getElementById('help-modal');
                if (helpModal) helpModal.classList.add('hidden');
            }
            if (gameState && gameState.phase === 'title') {
                if (e.code === 'Digit1') selectTrack(0);
                if (e.code === 'Digit2') selectTrack(1);
                if (e.code === 'Digit3') selectTrack(2);
                if (e.code === 'Enter') startRace();
            }
        });

        window.addEventListener('keyup', (e) => {
            keysDown[e.code] = false;
        });

        const canvas = document.getElementById('race-canvas');
        if (canvas) {
            canvas.addEventListener('mousemove', (e) => {
                const rect = canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                mouseXNorm = Math.max(0, Math.min(1, x / rect.width));
            });

            canvas.addEventListener('mousedown', (e) => {
                if (e.button === 2) {
                    rightMouseDown = true;
                    e.preventDefault();
                } else if (e.button === 0) {
                    if (gameState && gameState.phase === 'racing') {
                        usePlayerItem();
                    }
                }
            });

            canvas.addEventListener('mouseup', (e) => {
                if (e.button === 2) {
                    rightMouseDown = false;
                    e.preventDefault();
                }
            });

            canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        }

        bindClick('btn-start-race', () => startRace());
        bindClick('btn-restart', () => restartRace());
        bindClick('btn-race-again', () => startRace());
        bindClick('btn-next-track', () => {
            selectTrack((currentTrackIdx + 1) % 3);
            startRace();
        });

        bindClick('btn-tracks', () => {
            gameState.phase = 'title';
            const titleOverlay = document.getElementById('title-overlay');
            if (titleOverlay) titleOverlay.classList.remove('hidden');
            const finishOverlay = document.getElementById('finish-overlay');
            if (finishOverlay) finishOverlay.classList.add('hidden');
        });

        bindClick('btn-audio', () => {
            if (window.SuncrestAudio) {
                const enabled = window.SuncrestAudio.toggle();
                const btn = document.getElementById('btn-audio');
                if (btn) btn.textContent = enabled ? 'AUDIO ON' : 'AUDIO OFF';
            }
        });

        bindClick('btn-help', () => {
            const helpModal = document.getElementById('help-modal');
            if (helpModal) helpModal.classList.remove('hidden');
        });

        bindClick('btn-close-help', () => {
            const helpModal = document.getElementById('help-modal');
            if (helpModal) helpModal.classList.add('hidden');
        });

        bindClick('btn-mouse-steer', () => {
            mouseSteerEnabled = !mouseSteerEnabled;
            const btn = document.getElementById('btn-mouse-steer');
            if (btn) {
                btn.textContent = mouseSteerEnabled ? 'MOUSE STEER: ON' : 'MOUSE STEER: OFF';
                btn.style.borderColor = mouseSteerEnabled ? '#38bdf8' : 'rgba(255,255,255,0.18)';
            }
        });

        bindClick('hud-item-slot', () => {
            if (gameState && gameState.phase === 'racing') {
                usePlayerItem();
            }
        });

        document.querySelectorAll('.track-card').forEach((card) => {
            card.addEventListener('click', () => {
                const idx = parseInt(card.getAttribute('data-track') || '0', 10);
                selectTrack(idx);
                updateTitleSelectionUI();
            });
        });
    }

    function bindClick(id, handler) {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', handler);
    }

    function updateTitleSelectionUI() {
        document.querySelectorAll('.track-card').forEach((card, idx) => {
            if (idx === currentTrackIdx) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });
    }

    function usePlayerItem() {
        const player = gameState.playerKart;
        if (!player || !player.heldItem) return;

        const events = [];
        window.SuncrestItems.useItem(player, gameState, gameState.track, events);

        if (window.SuncrestAudio && window.SuncrestAudio.isEnabled()) {
            window.SuncrestAudio.playBoost(2);
        }

        for (const ev of events) {
            triggerEventCallout(ev);
        }
    }

    function triggerEventCallout(ev) {
        if (!gameState) return;
        if (ev.type === 'shortcut') {
            gameState.activeCallout = ev.label ? `${ev.label.toUpperCase()}!` : 'SHORTCUT!';
            gameState.activeCalloutTimer = 2.0;
        } else if (ev.type === 'boost' || ev.type === 'pad') {
            gameState.activeCallout = 'NITRO BOOST!';
            gameState.activeCalloutTimer = 1.8;
        } else if (ev.type === 'drift') {
            gameState.activeCallout = 'DRIFT BOOST!';
            gameState.activeCalloutTimer = 1.5;
        }
    }

    function setTestInput(inputObj) {
        testInputOverride = inputObj;
    }

    function getState() {
        return gameState;
    }

    function mainLoop(timestamp) {
        if (!isRunning) return;

        const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
        lastTimestamp = timestamp;

        if (!isScreenshotMode) {
            stepFixed(dt);
        }

        const canvas = document.getElementById('race-canvas');
        if (canvas) {
            const ctx = canvas.getContext('2d');
            if (window.SuncrestRenderer && window.SuncrestRenderer.renderFrame) {
                window.SuncrestRenderer.renderFrame(ctx, gameState, timestamp);
            }
        }

        if (window.SuncrestHud && window.SuncrestHud.renderHud) {
            window.SuncrestHud.renderHud(gameState);
        }

        if (window.SuncrestAudio && window.SuncrestAudio.updateEngine) {
            const player = gameState.playerKart;
            const speedRatio = player ? player.speed / 5950 : 0;
            const isDrifting = player ? player.driftDir !== 0 : false;
            const isBoosting = player ? player.boostTimer > 0 : false;
            window.SuncrestAudio.updateEngine(speedRatio, isDrifting, isBoosting);
        }

        animFrameId = requestAnimationFrame(mainLoop);
    }

    function stepFixed(dt) {
        if (!gameState) return;

        const events = [];

        if (gameState.phase === 'countdown') {
            gameState.countdown -= dt;
            if (gameState.countdown <= 2.0 && gameState.countdown > 1.0) {
                gameState.activeCallout = '2';
            } else if (gameState.countdown <= 1.0 && gameState.countdown > 0.0) {
                gameState.activeCallout = '1';
            } else if (gameState.countdown <= 0.0) {
                gameState.phase = 'racing';
                gameState.activeCallout = 'GO!';
                gameState.activeCalloutTimer = 1.2;
                if (window.SuncrestAudio) window.SuncrestAudio.playCountdown(true);
            }
        } else if (gameState.phase === 'racing') {
            gameState.raceTime += dt;

            if (gameState.activeCalloutTimer > 0) {
                gameState.activeCalloutTimer -= dt;
                if (gameState.activeCalloutTimer <= 0) {
                    gameState.activeCallout = '';
                }
            }

            let throttle = 0;
            let brake = 0;
            let steer = 0;
            let drift = false;
            let useItemFlag = false;

            if (testInputOverride) {
                throttle = testInputOverride.throttle || 0;
                brake = testInputOverride.brake || 0;
                steer = testInputOverride.steer || 0;
                drift = !!testInputOverride.drift;
                useItemFlag = !!testInputOverride.useItem;
            } else {
                if (keysDown['KeyW'] || keysDown['ArrowUp']) throttle = 1;
                if (keysDown['KeyS'] || keysDown['ArrowDown']) brake = 1;

                if (mouseSteerEnabled) {
                    steer = (mouseXNorm - 0.5) * 2.4;
                    throttle = Math.max(throttle, 0.95);
                } else {
                    if (keysDown['KeyA'] || keysDown['ArrowLeft']) steer -= 1;
                    if (keysDown['KeyD'] || keysDown['ArrowRight']) steer += 1;
                }

                if (keysDown['ShiftLeft'] || keysDown['ShiftRight'] || rightMouseDown) {
                    drift = true;
                }

                if (keysDown['Space'] || keysDown['KeyE']) {
                    if (!inputState._itemKeyHeld) {
                        useItemFlag = true;
                        inputState._itemKeyHeld = true;
                    }
                } else {
                    inputState._itemKeyHeld = false;
                }
            }

            const playerInput = { throttle, brake, steer, drift, useItem: useItemFlag };
            const player = gameState.playerKart;

            if (playerInput.useItem && player.heldItem) {
                window.SuncrestItems.useItem(player, gameState, gameState.track, events);
                if (window.SuncrestAudio && window.SuncrestAudio.isEnabled()) {
                    window.SuncrestAudio.playBoost(2);
                }
            }

            window.SuncrestPhysics.stepKart(player, playerInput, gameState.track, dt, gameState.raceTime, events);

            for (const kart of gameState.karts) {
                if (kart.isPlayer) continue;
                const aiInput = window.SuncrestAI.computeAiInput(kart, gameState, gameState.track, dt, gameState.track.TRACK_LEN || 64000);
                if (aiInput.useItem && kart.heldItem) {
                    window.SuncrestItems.useItem(kart, gameState, gameState.track, events);
                }
                window.SuncrestPhysics.stepKart(kart, aiInput, gameState.track, dt, gameState.raceTime, events);
            }

            window.SuncrestPhysics.resolveKartCollisions(gameState.karts, gameState.track.TRACK_LEN, events);
            window.SuncrestItems.updateItems(gameState, gameState.track, dt, events);
            window.SuncrestPhysics.updateStandings(gameState.karts);

            let allFinished = true;
            for (const k of gameState.karts) {
                if (!k.finished) allFinished = false;
            }

            if (player.finished && gameState.phase !== 'finished') {
                gameState.phase = 'finished';
                if (window.SuncrestAudio) window.SuncrestAudio.playFinish(player.rank === 1);
                if (window.SuncrestHud) window.SuncrestHud.showFinishOverlay(gameState);
            } else if (allFinished && gameState.phase !== 'finished') {
                gameState.phase = 'finished';
                if (window.SuncrestHud) window.SuncrestHud.showFinishOverlay(gameState);
            }

            for (const ev of events) {
                triggerEventCallout(ev);
                if (ev.type === 'lap' && ev.isFinal && window.SuncrestAudio) {
                    window.SuncrestAudio.playLap(true);
                }
            }
        }
    }

    function applyScreenshotPreset(shotName) {
        selectTrack(shotName === 'boost' ? 1 : 0);

        const titleOverlay = document.getElementById('title-overlay');
        if (titleOverlay) titleOverlay.classList.add('hidden');
        const helpModal = document.getElementById('help-modal');
        if (helpModal) helpModal.classList.add('hidden');

        const trackLen = gameState.track.TRACK_LEN;
        const player = gameState.playerKart;
        const rivals = gameState.karts.filter(k => !k.isPlayer);

        if (shotName === 'grid') {
            gameState.phase = 'countdown';
            gameState.countdown = 1.0;
            gameState.activeCallout = 'READY · GO!';
            gameState.activeCalloutTimer = 2.5;
            player.s = trackLen - 2200;
            player.d = -0.35;
            player.rank = 5;
            player.speed = 0;

            const gridOffsets = [-1720, -1420, -1120, -820, -520];
            const gridDs = [0.36, -0.36, 0.36, -0.36, 0.36];
            for (let i = 0; i < rivals.length; i++) {
                rivals[i].s = trackLen + gridOffsets[i];
                rivals[i].d = gridDs[i];
                rivals[i].rank = i + 1;
                rivals[i].speed = 0;
            }
        } else if (shotName === 'drift') {
            gameState.phase = 'racing';
            gameState.raceTime = 19.4;
            player.lap = 2;
            player.rank = 2;
            player.s = 13200;
            player.d = 0.16;
            player.speed = 4440;
            player.driftDir = -1;
            player.driftCharge = 1.55;
            player.driftTier = 2;
            player.heldItem = 'seeker';
            player.itemCharges = 1;
            gameState.activeCallout = 'DRIFT BOOST!';
            gameState.activeCalloutTimer = 2.0;

            if (rivals[0]) { rivals[0].s = 14150; rivals[0].d = -0.32; rivals[0].rank = 1; rivals[0].incomingWarning = 0.6; }
            if (rivals[1]) { rivals[1].s = 15200; rivals[1].d = 0.30; rivals[1].rank = 3; }
            if (rivals[2]) { rivals[2].s = 16100; rivals[2].d = -0.18; rivals[2].rank = 4; }

            gameState.items.projectiles.push({
                type: 'seeker',
                s: 13850,
                d: -0.18,
                targetId: rivals[0] ? rivals[0].id : 'ai1'
            });
        } else if (shotName === 'boost') {
            gameState.phase = 'racing';
            gameState.raceTime = 34.8;
            player.lap = 3;
            player.rank = 1;
            player.s = 15600;
            player.d = -0.18;
            player.speed = 5940;
            player.boostTimer = 1.3;
            player.boostLevel = 3;
            player.aegisTimer = 4.5;
            player.heldItem = 'triple_nitro';
            player.itemCharges = 2;
            gameState.activeCallout = 'NITRO BOOST!';
            gameState.activeCalloutTimer = 2.0;

            if (rivals[0]) { rivals[0].s = 16550; rivals[0].d = 0.38; rivals[0].rank = 2; rivals[0].spinTimer = 0.45; rivals[0].spinDuration = 0.85; }
            if (rivals[1]) { rivals[1].s = 17600; rivals[1].d = -0.28; rivals[1].rank = 3; }
            if (rivals[2]) { rivals[2].s = 18500; rivals[2].d = 0.20; rivals[2].rank = 4; }

            gameState.items.hazards.push({
                type: 'tar',
                s: 17050,
                d: 0.35
            });
        } else if (shotName === 'finish') {
            gameState.phase = 'finished';
            gameState.raceTime = 44.82;
            player.lap = 3;
            player.rank = 1;
            player.finished = true;
            player.finishTime = 44.82;
            player.bestLapTime = 14.35;
            player.driftBoosts = 8;
            player.shortcutsTaken = 2;
            player.s = trackLen - 1450;
            player.d = 0.0;
            player.speed = 4680;
            player.boostTimer = 0.9;
            player.boostLevel = 2;

            const rTimes = [45.41, 46.18, 47.05, 48.20, 49.64];
            const rOffsets = [-900, -650, -1120, -1350, -1650];
            const rDs = [-0.36, 0.42, -0.22, 0.34, -0.42];

            for (let i = 0; i < rivals.length; i++) {
                rivals[i].rank = i + 2;
                rivals[i].finished = true;
                rivals[i].finishTime = rTimes[i] || (45 + i);
                rivals[i].s = trackLen + rOffsets[i];
                rivals[i].d = rDs[i];
            }

            if (window.SuncrestHud) {
                window.SuncrestHud.showFinishOverlay(gameState);
            }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        init();
    });

    global.SuncrestApp = {
        init,
        getState,
        startRace,
        selectTrack,
        restartRace,
        stepFixed,
        setTestInput
    };

})(window);
