/**
 * Suncrest Kart GP - Pseudo-3D OutRun-Style Track & Kart Renderer
 * Renders atmospheric skies, multi-stop horizons, pseudo-3D projected road strips,
 * apex curbs, shortcut dirt paths, boost pads, gantry arches, roadside props, item crates,
 * hazards, 6 distinct color-coded karts with drift sparks/turbo flames, and the 2D minimap.
 */
(function(global) {
    'use strict';

    const DRAW_DISTANCE = 95;
    const ROAD_WIDTH_WORLD = 1100;

    function renderFrame(ctx, state, animMs) {
        const width = ctx.canvas.width;
        const height = ctx.canvas.height;
        const track = state.track;
        const karts = state.karts || [];
        const player = state.playerKart || karts[0] || { s: 0, d: 0, speed: 0, driftDir: 0, boostTimer: 0 };

        ctx.clearRect(0, 0, width, height);

        const trackSpec = track && track.spec ? track.spec : {};
        const palette = trackSpec.palette || {
            skyTop: '#0e5cad',
            skyMid: '#3aa0e8',
            skyBot: '#ffe0a8',
            horizonGlow: '#ffb703',
            mountainFar: '#2c5f8a',
            mountainNear: '#1d4b6e',
            grassA: '#2ec4b6',
            grassB: '#25a18e',
            roadA: '#334155',
            roadB: '#1e293b',
            curbA: '#e63946',
            curbB: '#f1faee'
        };

        const horizonY = 292;

        // 1. SKY & HORIZON GRADIENT
        const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
        skyGrad.addColorStop(0, palette.skyTop);
        skyGrad.addColorStop(0.5, palette.skyMid || '#2a82d8');
        skyGrad.addColorStop(0.85, palette.skyBot);
        skyGrad.addColorStop(1, palette.horizonGlow || '#ffb703');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, width, horizonY);

        // Sun Disc
        ctx.save();
        ctx.fillStyle = '#fff9db';
        ctx.shadowColor = palette.horizonGlow || '#ffb703';
        ctx.shadowBlur = 40;
        ctx.beginPath();
        ctx.arc(width * 0.72, horizonY - 85, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Stylized Clouds
        ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
        const cloudScroll = (player.s * 0.02) % width;
        for (let c = -1; c <= 2; c++) {
            const cx = c * 500 - cloudScroll;
            ctx.beginPath();
            ctx.ellipse(cx + 180, 85, 95, 24, 0, 0, Math.PI * 2);
            ctx.ellipse(cx + 240, 75, 70, 18, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.beginPath();
            ctx.ellipse(cx + 720, 130, 110, 28, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Parallax Mountains & Hills
        const camCurveOffset = player.s * 0.001;
        drawMountainRange(ctx, width, horizonY, palette.mountainFar, 0.35, camCurveOffset, 120);
        drawMountainRange(ctx, width, horizonY, palette.mountainNear, 0.75, camCurveOffset * 1.6, 75);

        // Water / Ocean Horizon shimmer strip
        ctx.fillStyle = '#199bd4';
        ctx.fillRect(0, horizonY - 10, width, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(0, horizonY - 4, width, 3);

        // 2. PSEUDO-3D ROAD PROJECTION (OutRun Style)
        const segments = track && track.segments ? track.segments : [];
        const numSegs = segments.length;
        if (numSegs === 0) return;

        // Reset segment screen caches
        for (let i = 0; i < numSegs; i++) {
            segments[i].screen = null;
        }

        const baseIndex = Math.floor(player.s / (track.SEG_LEN || 200)) % numSegs;
        const basePercent = (player.s % (track.SEG_LEN || 200)) / (track.SEG_LEN || 200);

        const camHeight = 1080 + (player.boostTimer > 0 ? -65 : 0);
        const camDepth = player.boostTimer > 0 ? 0.78 : 0.86;
        const playerX = player.d * ROAD_WIDTH_WORLD;
        const baseSeg = segments[baseIndex] || segments[0];
        const baseElev = baseSeg.elev || 0;

        let x = 0;
        let dx = -(baseSeg.curve || 0) * basePercent;
        let maxY = height;

        const projected = [];

        // Forward Pass: Project segments from near to far
        for (let i = 0; i < DRAW_DISTANCE; i++) {
            const segIndex = (baseIndex + i) % numSegs;
            const seg = segments[segIndex];
            const camZ = (i - basePercent) * (track.SEG_LEN || 200) + 220;

            x += dx;
            dx += (seg.curve || 0) * 0.55;

            const worldX = x - playerX;
            const worldY = (seg.elev || 0) - baseElev - camHeight;
            const worldZ = Math.max(15, camZ);

            const scale = (camDepth * 1000) / worldZ;
            const screenX = width / 2 + scale * worldX * (width / 2000);
            const screenY = horizonY - scale * worldY * (height / 1400);
            const screenW = scale * ROAD_WIDTH_WORLD * (width / 2000);

            const screen = {
                index: segIndex,
                distIndex: i,
                x: screenX,
                y: Math.max(0, Math.min(height, screenY)),
                w: Math.max(0.5, screenW),
                scale: scale,
                clipY: maxY
            };

            seg.screen = screen;
            projected.push({ seg, screen, worldZ });

            if (screenY < maxY) {
                maxY = screenY;
            }
        }

        // Backward Pass (Painter's Algorithm): Draw road strips from far to near
        for (let i = projected.length - 1; i > 0; i--) {
            const far = projected[i];
            const near = projected[i - 1];

            const s1 = far.screen;
            const s2 = near.screen;
            const seg1 = far.seg;

            if (!s1 || !s2 || s1.y >= s2.y) continue;

            const alt = (seg1.index % 2 === 0);
            const grassColor = alt ? palette.grassA : palette.grassB;
            const roadColor = alt ? palette.roadA : palette.roadB;
            const curbColor = alt ? palette.curbA : palette.curbB;

            // 1. Grass Ground Band
            ctx.fillStyle = grassColor;
            ctx.fillRect(0, s1.y, width, s2.y - s1.y + 1);

            // 2. Shortcut Dirt Cutoff Lane
            if (seg1.shortcut) {
                const side = seg1.shortcut.side || 1;
                ctx.fillStyle = '#d4a373';
                ctx.beginPath();
                ctx.moveTo(s1.x + side * s1.w * 1.0, s1.y);
                ctx.lineTo(s1.x + side * s1.w * 1.82, s1.y);
                ctx.lineTo(s2.x + side * s2.w * 1.82, s2.y);
                ctx.lineTo(s2.x + side * s2.w * 1.0, s2.y);
                ctx.closePath();
                ctx.fill();

                // Tire ruts / edge markers
                ctx.strokeStyle = '#bc6c25';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(s1.x + side * s1.w * 1.4, s1.y);
                ctx.lineTo(s2.x + side * s2.w * 1.4, s2.y);
                ctx.stroke();
            }

            // 3. Apex Curbs (Red and Cream Striped)
            const curbAlt = (Math.floor(seg1.index / 2) % 2 === 0);
            ctx.fillStyle = curbAlt ? curbColor : '#ffffff';
            // Left Curb
            ctx.beginPath();
            ctx.moveTo(s1.x - s1.w * 1.15, s1.y);
            ctx.lineTo(s1.x - s1.w * 1.0, s1.y);
            ctx.lineTo(s2.x - s2.w * 1.0, s2.y);
            ctx.lineTo(s2.x - s2.w * 1.15, s2.y);
            ctx.closePath();
            ctx.fill();

            // Right Curb
            ctx.beginPath();
            ctx.moveTo(s1.x + s1.w * 1.0, s1.y);
            ctx.lineTo(s1.x + s1.w * 1.15, s1.y);
            ctx.lineTo(s2.x + s2.w * 1.15, s2.y);
            ctx.lineTo(s2.x + s2.w * 1.0, s2.y);
            ctx.closePath();
            ctx.fill();

            // 4. Main Asphalt Road Strip
            ctx.fillStyle = roadColor;
            ctx.beginPath();
            ctx.moveTo(s1.x - s1.w, s1.y);
            ctx.lineTo(s1.x + s1.w, s1.y);
            ctx.lineTo(s2.x + s2.w, s2.y);
            ctx.lineTo(s2.x - s2.w, s2.y);
            ctx.closePath();
            ctx.fill();

            // Subtle rubber racing line
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            ctx.beginPath();
            ctx.moveTo(s1.x - s1.w * 0.22, s1.y);
            ctx.lineTo(s1.x + s1.w * 0.22, s1.y);
            ctx.lineTo(s2.x + s2.w * 0.22, s2.y);
            ctx.lineTo(s2.x - s2.w * 0.22, s2.y);
            ctx.closePath();
            ctx.fill();

            // 5. Center Dashed Lane
            if (seg1.index % 4 < 2) {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(s1.x - s1.w * 0.04, s1.y);
                ctx.lineTo(s1.x + s1.w * 0.04, s1.y);
                ctx.lineTo(s2.x + s2.w * 0.04, s2.y);
                ctx.lineTo(s2.x - s2.w * 0.04, s2.y);
                ctx.closePath();
                ctx.fill();
            }

            // 6. Checkered Start / Finish Strip (segments 0..1)
            if (seg1.index <= 1) {
                const cols = 10;
                for (let c = 0; c < cols; c++) {
                    if ((c + seg1.index) % 2 === 0) {
                        const fx1 = s1.x - s1.w + (c / cols) * (s1.w * 2);
                        const fx2 = s1.x - s1.w + ((c + 1) / cols) * (s1.w * 2);
                        const nx1 = s2.x - s2.w + (c / cols) * (s2.w * 2);
                        const nx2 = s2.x - s2.w + ((c + 1) / cols) * (s2.w * 2);

                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.moveTo(fx1, s1.y);
                        ctx.lineTo(fx2, s1.y);
                        ctx.lineTo(nx2, s2.y);
                        ctx.lineTo(nx1, s2.y);
                        ctx.closePath();
                        ctx.fill();
                    }
                }
            }

            // 7. Staggered Starting Grid Boxes (last 5 segments)
            if (seg1.index >= numSegs - 5) {
                ctx.fillStyle = 'rgba(255,255,255,0.75)';
                [-0.38, 0.38].forEach(offD => {
                    const gx1 = s1.x + offD * s1.w;
                    const gx2 = s2.x + offD * s2.w;
                    ctx.fillRect(gx1 - 18, s1.y, 36, Math.max(2, s2.y - s1.y));
                });
            }

            // 8. Boost Pad Chevron Surface
            if (seg1.boostPad) {
                ctx.fillStyle = '#27d7ff';
                ctx.shadowColor = '#27d7ff';
                ctx.shadowBlur = 15;
                ctx.beginPath();
                ctx.moveTo(s1.x - s1.w * 0.45, s1.y);
                ctx.lineTo(s1.x + s1.w * 0.45, s1.y);
                ctx.lineTo(s2.x + s2.w * 0.35, s2.y);
                ctx.lineTo(s2.x - s2.w * 0.35, s2.y);
                ctx.closePath();
                ctx.fill();
                ctx.shadowBlur = 0;
            }
        }

        // 3. SPRITES, PROPS, ITEMS, HAZARDS & KARTS (Back-to-Front)
        renderSpritesAndKarts(ctx, projected, state, animMs);

        // 4. 2D TRACK MINIMAP (Top-Right)
        drawMinimap(ctx, track, karts, player);

        // 5. CELEBRATORY CONFETTI (Finish Phase)
        if (state.phase === 'finished') {
            renderConfetti(ctx, animMs);
        }
    }

    function drawMountainRange(ctx, width, horizonY, color, speedFactor, offset, heightScale) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, horizonY);
        const segmentsCount = 12;
        for (let i = 0; i <= segmentsCount; i++) {
            const x = (i / segmentsCount) * width;
            const norm = i / segmentsCount + offset * speedFactor;
            const y = horizonY - (Math.sin(norm * Math.PI * 3.5) * 45 + Math.cos(norm * Math.PI * 7) * 25 + heightScale);
            ctx.lineTo(x, y);
        }
        ctx.lineTo(width, horizonY);
        ctx.closePath();
        ctx.fill();
    }

    function renderSpritesAndKarts(ctx, projected, state, animMs) {
        const width = ctx.canvas.width;
        const height = ctx.canvas.height;
        const track = state.track;
        const itemsState = state.items || { crates: [], hazards: [], projectiles: [] };
        const karts = state.karts || [];

        // Collect all renderable entities with depth sorting
        const renderQueue = [];

        // Add Roadside Props
        projected.forEach(item => {
            const seg = item.seg;
            const scr = item.screen;
            if (!seg || !scr || scr.scale <= 0.01) return;

            if (seg.props) {
                seg.props.forEach(prop => {
                    renderQueue.push({
                        type: 'prop',
                        z: item.worldZ,
                        scr: scr,
                        prop: prop
                    });
                });
            }

            // Gantry at segment 0
            if (seg.index === 0) {
                renderQueue.push({
                    type: 'gantry',
                    z: item.worldZ,
                    scr: scr
                });
            }

            // Item Crates
            if (itemsState.crates) {
                itemsState.crates.forEach(c => {
                    if (c.segIndex === seg.index && c.respawnTimer <= 0) {
                        renderQueue.push({
                            type: 'crate',
                            z: item.worldZ,
                            scr: scr,
                            crate: c
                        });
                    }
                });
            }

            // Hazards
            if (itemsState.hazards) {
                itemsState.hazards.forEach(h => {
                    const hSegIdx = Math.floor(h.s / (track.SEG_LEN || 200)) % track.segments.length;
                    if (hSegIdx === seg.index) {
                        renderQueue.push({
                            type: 'hazard',
                            z: item.worldZ,
                            scr: scr,
                            hazard: h
                        });
                    }
                });
            }

            // Projectiles
            if (itemsState.projectiles) {
                itemsState.projectiles.forEach(p => {
                    const pSegIdx = Math.floor(p.s / (track.SEG_LEN || 200)) % track.segments.length;
                    if (pSegIdx === seg.index) {
                        renderQueue.push({
                            type: 'projectile',
                            z: item.worldZ,
                            scr: scr,
                            proj: p
                        });
                    }
                });
            }

            // Karts on this segment (except player who is rendered fixed foreground)
            karts.forEach(k => {
                if (k.isPlayer && state.phase !== 'finished') return; // Player drawn at foreground
                const kSegIdx = Math.floor(k.s / (track.SEG_LEN || 200)) % track.segments.length;
                if (kSegIdx === seg.index) {
                    renderQueue.push({
                        type: 'kart',
                        z: item.worldZ,
                        scr: scr,
                        kart: k
                    });
                }
            });
        });

        // Sort back to front (highest z first)
        renderQueue.sort((a, b) => b.z - a.z);

        // Render queue
        renderQueue.forEach(item => {
            ctx.save();
            if (item.type === 'prop') {
                drawProp(ctx, item.scr, item.prop);
            } else if (item.type === 'gantry') {
                drawGantry(ctx, item.scr);
            } else if (item.type === 'crate') {
                drawCrate(ctx, item.scr, item.crate, animMs);
            } else if (item.type === 'hazard') {
                drawHazard(ctx, item.scr, item.hazard);
            } else if (item.type === 'projectile') {
                drawProjectile(ctx, item.scr, item.proj, animMs);
            } else if (item.type === 'kart') {
                drawRivalKart(ctx, item.scr, item.kart, animMs);
            }
            ctx.restore();
        });

        // Draw Player Kart at fixed foreground (unless finished and positioned elsewhere)
        const player = state.playerKart || karts[0];
        if (player && (state.phase !== 'finished' || player.finished)) {
            ctx.save();
            const px = width / 2 + (player.d * 32) + (player.driftDir * 24) + (state.phase === 'finished' ? 140 : 0);
            const py = height * 0.84;
            drawKartSprite(ctx, px, py, 0.62, player, animMs, true);
            ctx.restore();
        }
    }

    function drawProp(ctx, scr, prop) {
        const scale = Math.max(0.04, scr.scale);
        const sideOff = typeof prop.offset === 'number' ? prop.offset : ((prop.side || 1) * 1.75);
        const px = scr.x + sideOff * scr.w;
        const py = scr.y;
        const h = Math.max(12, scale * 260);
        const w = h * 0.7;

        if (scr.y <= 0 || scr.y > ctx.canvas.height + 100) return;

        if (prop.type === 'palm') {
            // Palm Tree
            ctx.fillStyle = '#8d5524';
            ctx.beginPath();
            ctx.moveTo(px - w * 0.15, py);
            ctx.quadraticCurveTo(px + w * 0.25, py - h * 0.6, px + w * 0.4, py - h);
            ctx.lineTo(px + w * 0.55, py - h);
            ctx.quadraticCurveTo(px + w * 0.35, py - h * 0.6, px + w * 0.05, py);
            ctx.closePath();
            ctx.fill();

            // Fronds
            ctx.fillStyle = '#2a9d8f';
            for (let f = 0; f < 6; f++) {
                const angle = (f / 6) * Math.PI * 2;
                ctx.beginPath();
                ctx.ellipse(px + w * 0.45 + Math.cos(angle) * w * 0.4, py - h + Math.sin(angle) * w * 0.25, w * 0.4, w * 0.12, angle, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (prop.type === 'cypress') {
            // Cypress Tree
            ctx.fillStyle = '#1b4332';
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.quadraticCurveTo(px - w * 0.5, py - h * 0.5, px, py - h);
            ctx.quadraticCurveTo(px + w * 0.5, py - h * 0.5, px, py);
            ctx.closePath();
            ctx.fill();
        } else if (prop.type === 'grandstand') {
            // Grandstand Bleachers
            ctx.fillStyle = '#475569';
            ctx.fillRect(px - w * 0.8, py - h * 0.5, w * 1.6, h * 0.5);
            ctx.fillStyle = '#e63946';
            ctx.fillRect(px - w * 0.8, py - h * 0.65, w * 1.6, h * 0.15);
        } else if (prop.type === 'rock' || prop.type === 'arch') {
            // Terracotta Rock Formation
            ctx.fillStyle = '#b45309';
            ctx.beginPath();
            ctx.moveTo(px - w * 0.6, py);
            ctx.lineTo(px - w * 0.3, py - h * 0.7);
            ctx.lineTo(px + w * 0.4, py - h * 0.85);
            ctx.lineTo(px + w * 0.7, py);
            ctx.closePath();
            ctx.fill();
        } else {
            // Default Sign / Lantern Post
            ctx.fillStyle = '#334155';
            ctx.fillRect(px - 3, py - h * 0.6, 6, h * 0.6);
            ctx.fillStyle = '#ffb703';
            ctx.beginPath();
            ctx.arc(px, py - h * 0.6, Math.max(4, w * 0.25), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawGantry(ctx, scr) {
        const scale = Math.max(0.05, scr.scale);
        const px = scr.x;
        const py = scr.y;
        const w = scr.w * 1.18;
        const gantryH = Math.max(110, scale * 450);

        if (py <= 0 || py > ctx.canvas.height + 150) return;

        // Left Pillar
        ctx.fillStyle = '#334155';
        ctx.fillRect(px - w - 12, py - gantryH, 18, gantryH);
        // Right Pillar
        ctx.fillRect(px + w - 6, py - gantryH, 18, gantryH);

        // Crossbeam Banner
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(px - w - 24, py - gantryH - 32, w * 2 + 48, 42);

        // Checkered border on crossbeam
        const cols = 14;
        const boxW = (w * 2 + 48) / cols;
        for (let c = 0; c < cols; c++) {
            ctx.fillStyle = c % 2 === 0 ? '#ffffff' : '#000000';
            ctx.fillRect(px - w - 24 + c * boxW, py - gantryH - 32, boxW, 10);
            ctx.fillRect(px - w - 24 + c * boxW, py - gantryH, boxW, 10);
        }

        // Gantry Text
        ctx.fillStyle = '#ffb703';
        ctx.font = `900 ${Math.max(11, Math.min(22, scale * 24))}px system-ui`;
        ctx.textAlign = 'center';
        ctx.fillText('SUNCREST GP · FINISH', px, py - gantryH - 8);

        // Hanging Start Lights
        for (let l = -1; l <= 1; l++) {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(px + l * 28 - 7, py - gantryH + 10, 14, 24);
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(px + l * 28, py - gantryH + 22, 5, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawCrate(ctx, scr, crate, animMs) {
        const scale = Math.max(0.04, scr.scale);
        const px = scr.x + crate.d * scr.w;
        const py = scr.y;
        const size = Math.max(12, scale * 65);

        if (py <= 0 || py > ctx.canvas.height + 50) return;

        // Shadow on asphalt
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(px, py + 4, size * 0.7, size * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();

        const bob = Math.sin(animMs * 0.006 + crate.segIndex) * 6;

        ctx.save();
        ctx.translate(px, py - size * 0.6 + bob);
        ctx.rotate(Math.PI / 4); // Rotate 45 deg for diamond prism

        // Crystal Prism Box
        const grad = ctx.createLinearGradient(-size/2, -size/2, size/2, size/2);
        grad.addColorStop(0, '#27d7ff');
        grad.addColorStop(0.5, '#ffb703');
        grad.addColorStop(1, '#ff2df7');
        ctx.fillStyle = grad;
        ctx.shadowColor = '#27d7ff';
        ctx.shadowBlur = 12;
        ctx.fillRect(-size/2, -size/2, size, size);

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(-size/2, -size/2, size, size);

        // Un-rotate for upright Question Mark
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.max(12, size * 0.8)}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, 0);
        ctx.restore();
    }

    function drawHazard(ctx, scr, hazard) {
        const scale = Math.max(0.04, scr.scale);
        const px = scr.x + hazard.d * scr.w;
        const py = scr.y;
        const rx = Math.max(14, scale * 75);
        const ry = rx * 0.38;

        if (py <= 0 || py > ctx.canvas.height + 50) return;

        ctx.fillStyle = '#a57eff';
        ctx.shadowColor = '#a57eff';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffb703';
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    function drawProjectile(ctx, scr, proj, animMs) {
        const scale = Math.max(0.04, scr.scale);
        const px = scr.x + proj.d * scr.w;
        const py = scr.y;
        const r = Math.min(24, Math.max(6, scale * 34));

        if (py <= 0 || py > ctx.canvas.height + 50) return;

        ctx.save();
        ctx.fillStyle = '#27d7ff';
        ctx.shadowColor = '#27d7ff';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(px, py - r, r, 0, Math.PI * 2);
        ctx.fill();

        // Inner glowing core
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py - r, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawRivalKart(ctx, scr, kart, animMs) {
        const scale = Math.max(0.04, scr.scale);
        const px = scr.x + kart.d * scr.w;
        const py = scr.y;
        const rivalScale = Math.min(0.72, Math.max(0.14, scale * 0.62));

        if (py <= 20 || py > ctx.canvas.height + 40) return;

        drawKartSprite(ctx, px, py, rivalScale, kart, animMs, false);
    }

    function drawKartSprite(ctx, x, y, scale, kart, animMs, isPlayer) {
        ctx.save();
        ctx.translate(x, y);

        const w = 180 * scale;
        const h = 110 * scale;

        // 1. Ground contact shadow
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 12 * scale, w * 0.52, h * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();

        // 2. Incoming Seeker Target Reticle (if warned)
        if (kart.incomingWarning > 0) {
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.arc(0, -h * 0.4, w * 0.75, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // 3. Aegis Shield Aura
        if (kart.aegisTimer > 0) {
            ctx.strokeStyle = '#27d7ff';
            ctx.fillStyle = 'rgba(39, 215, 255, 0.15)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, -h * 0.35, w * 0.82, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        // 4. Spin-Out Rotation
        if (kart.spinTimer > 0) {
            const spinAngle = (1 - kart.spinTimer / (kart.spinDuration || 0.85)) * Math.PI * 2;
            ctx.rotate(spinAngle);
        }

        // 5. Drift Sparks
        if (kart.driftTier > 0 && kart.driftDir !== 0) {
            const sparkColor = kart.driftTier === 1 ? '#27d7ff' : (kart.driftTier === 2 ? '#ffb703' : '#ff2df7');
            ctx.fillStyle = sparkColor;
            ctx.shadowColor = sparkColor;
            ctx.shadowBlur = 12;
            for (let s = 0; s < 6; s++) {
                const sx = (-kart.driftDir * w * 0.55) + (Math.random() - 0.5) * 20;
                const sy = (Math.random() - 0.5) * 20;
                ctx.beginPath();
                ctx.arc(sx, sy, Math.max(2, scale * 6), 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.shadowBlur = 0;
        }

        // 6. Turbo Boost Flames
        if (kart.boostTimer > 0) {
            ctx.fillStyle = '#ff8a1f';
            ctx.shadowColor = '#ff4f38';
            ctx.shadowBlur = 16;
            ctx.beginPath();
            ctx.moveTo(-w * 0.25, h * 0.15);
            ctx.lineTo(-w * 0.45, h * 0.45 + Math.sin(animMs * 0.05) * 8);
            ctx.lineTo(-w * 0.15, h * 0.25);
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(w * 0.25, h * 0.15);
            ctx.lineTo(w * 0.45, h * 0.45 + Math.sin(animMs * 0.05 + 1) * 8);
            ctx.lineTo(w * 0.15, h * 0.25);
            ctx.fill();
            ctx.shadowBlur = 0;
        }

        // 7. Tires (Rear & Front)
        ctx.fillStyle = '#0f172a';
        // Rear Tires
        ctx.fillRect(-w * 0.52, -h * 0.2, w * 0.22, h * 0.45);
        ctx.fillRect(w * 0.3, -h * 0.2, w * 0.22, h * 0.45);
        // Front Tires (angled)
        ctx.save();
        ctx.translate(-w * 0.38, -h * 0.45);
        ctx.rotate((kart.wheelAngle || 0) * 0.5);
        ctx.fillRect(-w * 0.08, -h * 0.15, w * 0.16, h * 0.35);
        ctx.restore();

        ctx.save();
        ctx.translate(w * 0.38, -h * 0.45);
        ctx.rotate((kart.wheelAngle || 0) * 0.5);
        ctx.fillRect(-w * 0.08, -h * 0.15, w * 0.16, h * 0.35);
        ctx.restore();

        // 8. Low-Slung Motorsport Chassis Body
        ctx.fillStyle = kart.primary || '#e8453c';
        ctx.beginPath();
        ctx.moveTo(-w * 0.4, -h * 0.3);
        ctx.lineTo(w * 0.4, -h * 0.3);
        ctx.lineTo(w * 0.32, h * 0.3);
        ctx.lineTo(-w * 0.32, h * 0.3);
        ctx.closePath();
        ctx.fill();

        // Racing Stripe (Secondary)
        ctx.fillStyle = kart.secondary || '#fff4e6';
        ctx.fillRect(-w * 0.08, -h * 0.32, w * 0.16, h * 0.65);

        // Rear Wing Spoiler & Number Plate
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-w * 0.44, -h * 0.42, w * 0.88, h * 0.12);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-w * 0.25, -h * 0.45, w * 0.5, h * 0.14);
        ctx.fillStyle = '#0f172a';
        ctx.font = `800 ${Math.max(9, scale * 24)}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(kart.num || '01', 0, -h * 0.38);

        // Twin Exhaust Pipes
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-w * 0.22, h * 0.25, w * 0.12, h * 0.15);
        ctx.fillRect(w * 0.1, h * 0.25, w * 0.12, h * 0.15);

        // 9. Driver Shoulders & Helmet (Rear View)
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(0, -h * 0.12, w * 0.26, 0, Math.PI * 2);
        ctx.fill();

        // Helmet Dome
        ctx.fillStyle = kart.helmet || '#ffcf56';
        ctx.beginPath();
        ctx.arc(0, -h * 0.3, w * 0.22, 0, Math.PI * 2);
        ctx.fill();

        // Helmet Rear Stripe & Highlight
        ctx.fillStyle = kart.primary || '#e8453c';
        ctx.fillRect(-w * 0.05, -h * 0.5, w * 0.1, h * 0.22);

        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(-w * 0.08, -h * 0.38, w * 0.06, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    function drawMinimap(ctx, track, karts, player) {
        const width = ctx.canvas.width;
        const mapX = width - 188;
        const mapY = 66;
        const mapW = 168;
        const mapH = 168;

        ctx.save();
        // Background Panel
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(mapX, mapY, mapW, mapH, 14);
        ctx.fill();
        ctx.stroke();

        // Header label
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 9px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('TRACK MAP', mapX + mapW / 2, mapY + 16);

        const segments = track && track.segments ? track.segments : [];
        if (segments.length === 0) {
            ctx.restore();
            return;
        }

        // Compute track bounds for scaling
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        segments.forEach(s => {
            const px = s.x2d || 0;
            const py = s.y2d || 0;
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
        });

        const spanX = Math.max(0.01, maxX - minX);
        const spanY = Math.max(0.01, maxY - minY);
        const scaleX = (mapW - 36) / spanX;
        const scaleY = (mapH - 42) / spanY;
        const mapScale = Math.min(scaleX, scaleY);

        const centerX = mapX + mapW / 2;
        const centerY = mapY + mapH / 2 + 6;
        const midX = (minX + maxX) / 2;
        const midY = (minY + maxY) / 2;

        // Draw Circuit Path
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        segments.forEach((s, idx) => {
            const sx = centerX + ((s.x2d || 0) - midX) * mapScale;
            const sy = centerY + ((s.y2d || 0) - midY) * mapScale;
            if (idx === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.stroke();

        // Draw Shortcut dashed lines
        segments.forEach(s => {
            if (s.shortcut) {
                const sx = centerX + ((s.x2d || 0) - midX) * mapScale;
                const sy = centerY + ((s.y2d || 0) - midY) * mapScale;
                ctx.fillStyle = '#ffb703';
                ctx.fillRect(sx - 2, sy - 2, 4, 4);
            }
        });

        // Draw Racers on Minimap
        const trackLen = track.TRACK_LEN || 64000;
        karts.forEach(k => {
            const segIdx = Math.floor(k.s / (track.SEG_LEN || 200)) % segments.length;
            const seg = segments[segIdx] || segments[0];
            const kx = centerX + ((seg.x2d || 0) - midX) * mapScale;
            const ky = centerY + ((seg.y2d || 0) - midY) * mapScale;

            ctx.fillStyle = k.primary || '#ffffff';
            ctx.beginPath();
            ctx.arc(kx, ky, k.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
            ctx.fill();

            if (k.isPlayer) {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
        });

        ctx.restore();
    }

    function renderConfetti(ctx, animMs) {
        const width = ctx.canvas.width;
        const height = ctx.canvas.height;
        const colors = ['#ffb703', '#38bdf8', '#27d7ff', '#e8453c', '#25e095', '#ff2df7'];

        ctx.save();
        for (let i = 0; i < 75; i++) {
            const cx = (Math.sin(i * 13.7 + animMs * 0.002) * 0.5 + 0.5) * width;
            const cy = ((animMs * 0.18 + i * 45) % (height + 100)) - 50;
            const size = 6 + (i % 7);
            ctx.fillStyle = colors[i % colors.length];
            ctx.fillRect(cx, cy, size, size * 0.6);
        }
        ctx.restore();
    }

    global.SuncrestRenderer = {
        renderFrame
    };

})(window);
