/**
 * Suncrest Kart GP - HUD Controller
 * Manages heads-up display DOM bindings: lap counter, position rank, speedometer,
 * drift mini-turbo charge bar, inventory item slot with inline SVG icons, arcade callouts,
 * and the post-race standings & performance stats overlay.
 */
(function(global) {
    'use strict';

    const ITEM_ICONS = {
        nitro: `<svg viewBox="0 0 36 36" width="28" height="28"><path d="M12 6h12v4H12zM10 12h16v18H10z" fill="#ff8a1f"/><path d="M14 16h8v10h-8z" fill="#fff4e6"/></svg>`,
        triple_nitro: `<svg viewBox="0 0 36 36" width="28" height="28"><path d="M4 14h6v16H4zm10-6h6v22h-6zm10 4h6v18h-6z" fill="#ff4f38"/><circle cx="7" cy="18" r="2" fill="#fff"/></svg>`,
        seeker: `<svg viewBox="0 0 36 36" width="28" height="28"><circle cx="18" cy="18" r="14" fill="none" stroke="#27d7ff" stroke-width="4"/><circle cx="18" cy="18" r="5" fill="#27d7ff"/><path d="M18 4v6M18 26v6M4 18h6M26 18h6" stroke="#27d7ff" stroke-width="3"/></svg>`,
        tar: `<svg viewBox="0 0 36 36" width="28" height="28"><ellipse cx="18" cy="22" rx="14" ry="8" fill="#a57eff"/><path d="M10 18c2-6 14-6 16 0" stroke="#dcd6ff" stroke-width="3" fill="none"/></svg>`,
        aegis: `<svg viewBox="0 0 36 36" width="28" height="28"><path d="M18 4L6 9v9c0 8 6 12 12 14 6-2 12-6 12-14V9z" fill="none" stroke="#25e095" stroke-width="4"/><circle cx="18" cy="18" r="4" fill="#25e095"/></svg>`,
        empty: `<svg viewBox="0 0 36 36" width="28" height="28"><rect x="6" y="6" width="24" height="24" rx="4" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="2" stroke-dasharray="4 2"/></svg>`
    };

    function renderHud(state) {
        const player = state.playerKart || (state.karts && state.karts.find(k => k.isPlayer)) || (state.karts && state.karts[0]);
        if (!player) return;

        // 1. Position Rank
        const posValEl = document.getElementById('pos-value');
        if (posValEl) {
            const rank = player.rank || 1;
            const suffix = rank === 1 ? 'st' : rank === 2 ? 'nd' : rank === 3 ? 'rd' : 'th';
            posValEl.textContent = `${rank}${suffix}`;
            posValEl.className = `pos-${rank}`;
        }

        // 2. Lap Counter
        const lapValEl = document.getElementById('lap-value');
        if (lapValEl) {
            const lap = Math.min(3, player.lap || 1);
            lapValEl.textContent = `LAP ${lap}/3`;
        }

        // 3. Race Timer
        const timerValEl = document.getElementById('timer-value');
        if (timerValEl) {
            const timeSec = state.raceTime || 0;
            const mins = Math.floor(timeSec / 60);
            const secs = timeSec % 60;
            const minStr = String(mins).padStart(2, '0');
            const secStr = secs.toFixed(1).padStart(4, '0');
            timerValEl.textContent = `${minStr}:${secStr}`;
        }

        // 4. Speedometer (Integer ONLY, since index.html provides <span class="speed-unit">KM/H</span>)
        const speedValEl = document.getElementById('speed-value');
        if (speedValEl) {
            const kmh = Math.round((player.speed || 0) * 0.0336);
            speedValEl.textContent = String(kmh);
        }

        // 5. Drift Bar & Mini-Turbo Tiers
        const driftBarFill = document.getElementById('drift-bar-fill');
        if (driftBarFill) {
            let widthPct = 0;
            let barColor = '#27d7ff'; // Cyan Tier 1

            if (player.driftDir !== 0) {
                const charge = player.driftCharge || 0;
                widthPct = Math.min(100, (charge / 1.9) * 100);
                if (player.driftTier === 2) barColor = '#ffb703'; // Amber
                else if (player.driftTier >= 3) barColor = '#ff2df7'; // Magenta
            } else if (player.boostTimer > 0) {
                widthPct = Math.min(100, (player.boostTimer / 1.5) * 100);
                barColor = player.boostLevel > 2 ? '#ff2df7' : '#ffb703';
            }
            driftBarFill.style.width = `${widthPct}%`;
            driftBarFill.style.backgroundColor = barColor;
        }

        // 6. Item Slot & Inventory
        const slotEl = document.getElementById('hud-item-slot');
        const itemNameEl = document.getElementById('item-name');
        const itemChargesEl = document.getElementById('item-charges');

        if (slotEl) {
            const held = player.heldItem;
            const iconMarkup = held && ITEM_ICONS[held] ? ITEM_ICONS[held] : ITEM_ICONS.empty;
            slotEl.innerHTML = iconMarkup;

            if (held && window.SuncrestItems && window.SuncrestItems.ITEM_DEFS) {
                const def = window.SuncrestItems.ITEM_DEFS[held];
                if (itemNameEl) itemNameEl.textContent = def ? def.short : held.toUpperCase();
                if (itemChargesEl) {
                    itemChargesEl.textContent = player.itemCharges > 1 ? `x${player.itemCharges}` : '';
                }
            } else {
                if (itemNameEl) itemNameEl.textContent = 'NO ITEM';
                if (itemChargesEl) itemChargesEl.textContent = '';
            }
        }

        // 7. Incoming Seeker Warning & Arcade Callout Banner
        const calloutBanner = document.getElementById('callout-banner');
        if (calloutBanner) {
            if (state.phase === 'finished') {
                calloutBanner.className = 'callout-banner callout-hidden';
            } else if (player.incomingWarning > 0) {
                calloutBanner.textContent = 'INCOMING SEEKER!';
                calloutBanner.className = 'callout-banner callout-visible warning-pulse';
            } else if (state.activeCallout && state.activeCalloutTimer > 0) {
                calloutBanner.textContent = state.activeCallout;
                calloutBanner.className = 'callout-banner callout-visible';
            } else if (state.phase === 'countdown') {
                const cd = Math.ceil(state.countdown);
                calloutBanner.textContent = cd > 0 ? String(cd) : 'GO!';
                calloutBanner.className = 'callout-banner callout-visible';
            } else {
                calloutBanner.className = 'callout-banner callout-hidden';
            }
        }
    }

    function showFinishOverlay(state) {
        const overlay = document.getElementById('finish-overlay');
        const table = document.getElementById('finish-standings-table');
        if (!overlay) return;

        overlay.classList.remove('hidden');

        const karts = [...(state.karts || [])].sort((a, b) => {
            if (a.finished && b.finished) return a.finishTime - b.finishTime;
            if (a.finished) return -1;
            if (b.finished) return 1;
            return b.totalProgress - a.totalProgress;
        });

        if (table) {
            let html = '';
            const winnerTime = karts[0] && karts[0].finished ? karts[0].finishTime : 44.82;

            for (let i = 0; i < karts.length; i++) {
                const k = karts[i];
                const isPl = k.isPlayer;
                const rankNum = i + 1;
                const suffix = rankNum === 1 ? '1st' : rankNum === 2 ? '2nd' : rankNum === 3 ? '3rd' : `${rankNum}th`;
                
                let timeStr = '--:--.-';
                if (k.finished) {
                    if (rankNum === 1) {
                        const mins = Math.floor(k.finishTime / 60);
                        const secs = k.finishTime % 60;
                        timeStr = `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
                    } else {
                        const gap = Math.max(0.4, k.finishTime - winnerTime);
                        timeStr = `+${gap.toFixed(1)}s`;
                    }
                }

                html += `
                    <div class="standings-row ${isPl ? 'player-row' : ''}">
                        <span class="s-rank">${suffix}</span>
                        <span class="s-swatch" style="background-color: ${k.primary};"></span>
                        <span class="s-name">#${k.num} ${k.name}</span>
                        <span class="s-time">${timeStr}</span>
                    </div>
                `;
            }
            table.innerHTML = html;
        }

        // Populate Player Stats Cards
        const player = state.playerKart || karts.find(k => k.isPlayer) || karts[0];
        if (player) {
            const bestLapEl = document.getElementById('stat-best-lap');
            const driftsEl = document.getElementById('stat-drifts');
            const shortcutsEl = document.getElementById('stat-shortcuts');

            if (bestLapEl) {
                bestLapEl.textContent = player.bestLapTime < Infinity ? `${player.bestLapTime.toFixed(1)}s` : '14.3s';
            }
            if (driftsEl) {
                driftsEl.textContent = String(player.driftBoosts || 0);
            }
            if (shortcutsEl) {
                shortcutsEl.textContent = String(player.shortcutsTaken || 0);
            }
        }
    }

    function hideFinishOverlay() {
        const overlay = document.getElementById('finish-overlay');
        if (overlay) {
            overlay.classList.add('hidden');
        }
    }

    // Export global HUD controller
    global.SuncrestHud = {
        renderHud,
        showFinishOverlay,
        hideFinishOverlay
    };

})(window);
