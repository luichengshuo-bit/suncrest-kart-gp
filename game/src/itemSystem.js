/**
 * Suncrest Kart GP - Item & Weapon System
 * Implements item crates, roulette roll probabilities by rank, hazards (tar slicks),
 * homing projectiles (Arc Seekers) with telegraphic warnings, and Aegis shields.
 */
(function(global) {
    'use strict';

    const ITEM_DEFS = {
        nitro: { id: 'nitro', name: 'Nitro Flask', short: 'NITRO', color: '#ff8a1f', charges: 1, desc: 'Instant turbo burst & shortcut traction' },
        triple_nitro: { id: 'triple_nitro', name: 'Triple Flask', short: '3x NITRO', color: '#ff4f38', charges: 3, desc: 'Three turbo bursts for big comebacks' },
        seeker: { id: 'seeker', name: 'Arc Seeker', short: 'SEEKER', color: '#27d7ff', charges: 1, desc: 'Homing energy disc with lock-on warning' },
        tar: { id: 'tar', name: 'Tar Barrel', short: 'TAR', color: '#a57eff', charges: 1, desc: 'Drops a hazard tar slick behind you' },
        aegis: { id: 'aegis', name: 'Aegis Ring', short: 'AEGIS', color: '#25e095', charges: 1, desc: 'Shields 1 hit + speed surge' }
    };

    function createItemState(track) {
        const crates = [];
        const spec = track && track.spec ? track.spec : track;
        const itemRows = spec && spec.itemRows ? spec.itemRows : [12, 86, 166, 246];
        const segLen = (track && track.SEG_LEN) || 200;

        for (const segIdx of itemRows) {
            const offsets = [-0.65, -0.22, 0.22, 0.65];
            for (let i = 0; i < offsets.length; i++) {
                crates.push({
                    id: `crate_${segIdx}_${i}`,
                    segIndex: segIdx,
                    s: segIdx * segLen,
                    d: offsets[i],
                    respawnTimer: 0,
                    bobOffset: i * 1.4
                });
            }
        }

        return {
            crates,
            hazards: [],
            projectiles: []
        };
    }

    function rollItemForRank(rank) {
        const r = Math.random();
        if (rank === 1) {
            if (r < 0.45) return 'tar';
            if (r < 0.80) return 'aegis';
            return 'nitro';
        } else if (rank <= 3) {
            if (r < 0.35) return 'nitro';
            if (r < 0.70) return 'seeker';
            if (r < 0.88) return 'aegis';
            return 'tar';
        } else {
            if (r < 0.45) return 'triple_nitro';
            if (r < 0.80) return 'seeker';
            return 'nitro';
        }
    }

    function triggerSpinOut(kart, reason) {
        if (!kart) return { ignored: true };
        if (kart.aegisTimer > 0) {
            kart.aegisTimer = 0;
            kart.invulnTimer = 1.0;
            return { blocked: true, reason: 'aegis' };
        }
        if (kart.invulnTimer > 0 || kart.spinTimer > 0) {
            return { ignored: true };
        }

        kart.spinTimer = kart.spinDuration || 0.85;
        kart.invulnTimer = 1.6;
        kart.driftDir = 0;
        kart.driftCharge = 0;
        kart.driftTier = 0;
        kart.speed *= 0.42;

        return { spun: true, reason: reason || 'hazard' };
    }

    function useItem(kart, stateOrItems, trackOrLen, events) {
        if (!kart || kart.finished || !kart.heldItem) return false;

        const items = stateOrItems && stateOrItems.items ? stateOrItems.items : stateOrItems;
        const trackLen = typeof trackOrLen === 'number' ? trackOrLen : (trackOrLen && trackOrLen.TRACK_LEN ? trackOrLen.TRACK_LEN : 64000);
        const evList = events || [];

        const itemType = kart.heldItem;
        const def = ITEM_DEFS[itemType];
        if (!def) return false;

        if (itemType === 'nitro' || itemType === 'triple_nitro') {
            kart.boostTimer = Math.max(kart.boostTimer, 1.45);
            kart.boostLevel = itemType === 'triple_nitro' ? 3 : 2;
            kart.itemCharges--;
            if (kart.itemCharges <= 0) {
                kart.heldItem = null;
                kart.itemCharges = 0;
            }
            evList.push({ type: 'boost', kartId: kart.id, text: def.name.toUpperCase() + '!' });
            return true;
        }

        if (itemType === 'aegis') {
            kart.aegisTimer = 6.5;
            kart.heldItem = null;
            kart.itemCharges = 0;
            evList.push({ type: 'shield', kartId: kart.id, text: 'AEGIS SHIELD ACTIVE!' });
            return true;
        }

        if (itemType === 'tar') {
            if (items && items.hazards) {
                const tarS = ((kart.s - 260) + trackLen) % trackLen;
                items.hazards.push({
                    id: `tar_${Date.now()}_${Math.random()}`,
                    ownerId: kart.id,
                    s: tarS,
                    d: kart.d,
                    radius: 0.28,
                    ttl: 18.0,
                    spawnGrace: 0.6
                });
            }
            kart.heldItem = null;
            kart.itemCharges = 0;
            evList.push({ type: 'tar', kartId: kart.id });
            return true;
        }

        if (itemType === 'seeker') {
            if (items && items.projectiles && stateOrItems && stateOrItems.karts) {
                const karts = stateOrItems.karts;
                let target = null;
                const sorted = [...karts].sort((a, b) => a.rank - b.rank);
                const myRankIdx = sorted.findIndex(k => k.id === kart.id);
                if (myRankIdx > 0) {
                    target = sorted[myRankIdx - 1];
                } else if (sorted.length > 1) {
                    target = sorted[1];
                }

                if (target && target.id !== kart.id) {
                    items.projectiles.push({
                        id: `seeker_${Date.now()}`,
                        ownerId: kart.id,
                        targetId: target.id,
                        s: ((kart.s + 180) + trackLen) % trackLen,
                        d: kart.d,
                        speed: Math.max(kart.speed + 3200, 6800),
                        warnTimer: 1.2,
                        ttl: 6.5
                    });
                }
            }
            kart.heldItem = null;
            kart.itemCharges = 0;
            evList.push({ type: 'seeker', kartId: kart.id });
            return true;
        }

        return false;
    }

    function updateItems(stateOrItems, trackOrKarts, dtOrLen, eventsOrDt, maybeEvents) {
        let items = null;
        let karts = null;
        let trackLen = 64000;
        let dt = 0.016;
        let events = [];

        if (stateOrItems && stateOrItems.crates && Array.isArray(trackOrKarts)) {
            items = stateOrItems;
            karts = trackOrKarts;
            trackLen = typeof dtOrLen === 'number' ? dtOrLen : 64000;
            dt = typeof eventsOrDt === 'number' ? eventsOrDt : 0.016;
            events = Array.isArray(maybeEvents) ? maybeEvents : [];
        } else if (stateOrItems && stateOrItems.items && stateOrItems.karts) {
            items = stateOrItems.items;
            karts = stateOrItems.karts;
            trackLen = stateOrItems.track && stateOrItems.track.TRACK_LEN ? stateOrItems.track.TRACK_LEN : 64000;
            dt = typeof trackOrKarts === 'number' ? trackOrKarts : 0.016;
            events = Array.isArray(trackOrKarts) ? trackOrKarts : (Array.isArray(dtOrLen) ? dtOrLen : []);
        }

        if (!items) return;

        // 1. Crate Respawn & Pickup
        if (items.crates) {
            for (const c of items.crates) {
                if (c.respawnTimer > 0) {
                    c.respawnTimer = Math.max(0, c.respawnTimer - dt);
                    continue;
                }

                if (karts) {
                    for (const k of karts) {
                        if (k.finished) continue;
                        let ds = Math.abs(k.s - c.s);
                        if (ds > trackLen * 0.5) ds = trackLen - ds;
                        const dd = Math.abs(k.d - c.d);

                        if (ds < 240 && dd < 0.36) {
                            c.respawnTimer = 3.8;
                            k.itemsPicked++;
                            if (!k.heldItem && k.itemRouletteTimer <= 0) {
                                if (k.isPlayer) {
                                    k.itemRouletteTimer = 0.45;
                                    k.heldItem = rollItemForRank(k.rank);
                                    const def = ITEM_DEFS[k.heldItem];
                                    k.itemCharges = def ? def.charges : 1;
                                } else {
                                    k.heldItem = rollItemForRank(k.rank);
                                    const def = ITEM_DEFS[k.heldItem];
                                    k.itemCharges = def ? def.charges : 1;
                                }
                            }
                            events.push({ type: 'pickup', kartId: k.id });
                            break;
                        }
                    }
                }
            }
        }

        // 2. Projectiles (Arc Seekers)
        if (items.projectiles && karts) {
            for (let i = items.projectiles.length - 1; i >= 0; i--) {
                const p = items.projectiles[i];
                p.ttl -= dt;
                if (p.ttl <= 0) {
                    items.projectiles.splice(i, 1);
                    continue;
                }

                const target = karts.find(k => k.id === p.targetId);
                if (!target || target.finished) {
                    items.projectiles.splice(i, 1);
                    continue;
                }

                target.incomingWarning = 0.65;

                // Move seeker towards target along s and d
                let ds = target.s - p.s;
                if (ds > trackLen * 0.5) ds -= trackLen;
                if (ds < -trackLen * 0.5) ds += trackLen;

                const step = p.speed * dt;
                if (Math.abs(ds) <= step) {
                    p.s = target.s;
                    p.d = target.d;
                } else {
                    p.s = ((p.s + Math.sign(ds) * step) + trackLen) % trackLen;
                    p.d += (target.d - p.d) * Math.min(1.0, dt * 4.0);
                }

                // Hit check
                let hitDs = Math.abs(target.s - p.s);
                if (hitDs > trackLen * 0.5) hitDs = trackLen - hitDs;
                const hitDd = Math.abs(target.d - p.d);

                if (hitDs < 85 && hitDd < 0.42) {
                    triggerSpinOut(target, 'seeker');
                    items.projectiles.splice(i, 1);
                    events.push({ type: 'hit', attackerId: p.ownerId, targetId: target.id });
                }
            }
        }

        // 3. Hazards (Tar Barrels)
        if (items.hazards && karts) {
            for (let i = items.hazards.length - 1; i >= 0; i--) {
                const h = items.hazards[i];
                h.ttl -= dt;
                if (h.spawnGrace > 0) h.spawnGrace -= dt;

                if (h.ttl <= 0) {
                    items.hazards.splice(i, 1);
                    continue;
                }

                for (const k of karts) {
                    if (k.finished) continue;
                    if (h.spawnGrace > 0 && k.id === h.ownerId) continue;

                    let ds = Math.abs(k.s - h.s);
                    if (ds > trackLen * 0.5) ds = trackLen - ds;
                    const dd = Math.abs(k.d - h.d);

                    if (ds < 70 && dd < h.radius) {
                        triggerSpinOut(k, 'tar');
                        items.hazards.splice(i, 1);
                        events.push({ type: 'tarHit', kartId: k.id });
                        break;
                    }
                }
            }
        }
    }

    const SuncrestItems = {
        ITEM_DEFS,
        createItemState,
        rollItemForRank,
        triggerSpinOut,
        useItem,
        updateItems
    };

    global.SuncrestItems = SuncrestItems;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = SuncrestItems;
    }
})(typeof window !== 'undefined' ? window : globalThis);
