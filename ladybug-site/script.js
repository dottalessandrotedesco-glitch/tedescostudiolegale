/* ==========================================================================
   LADYBUG SITE MAIN SCRIPT
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------------------------------------
    // DOM ELEMENTS
    // ----------------------------------------------------------------------
    const canvas = document.getElementById('bg-canvas');
    const ctx = canvas.getContext('2d');
    const container = document.getElementById('ladybug-container');
    const ladybugSvg = document.getElementById('ladybug');
    const wingLeft = document.getElementById('wing-left');
    const wingRight = document.getElementById('wing-right');
    const spotsGroup = document.getElementById('spots-group');
    const clickRipple = container.querySelector('.click-ripple');

    // Controls
    const colorPresets = document.querySelectorAll('input[name="color-preset"]');
    const customColorPicker = document.getElementById('custom-color-picker');
    const sliderSpots = document.getElementById('slider-spots');
    const sliderSize = document.getElementById('slider-size');
    const sliderSpeed = document.getElementById('slider-speed');
    const envBtns = document.querySelectorAll('.env-btn');
    const chkDodge = document.getElementById('chk-dodge');
    const chkWander = document.getElementById('chk-wander');
    const btnReset = document.getElementById('btn-reset');
    const btnShellOpen = document.getElementById('btn-shell-open');
    const btnSoundToggle = document.getElementById('btn-sound-toggle');

    // Values displays
    const valSpots = document.getElementById('val-spots');
    const valSize = document.getElementById('val-size');
    const valSpeed = document.getElementById('val-speed');

    // ----------------------------------------------------------------------
    // GLOBAL STATE
    // ----------------------------------------------------------------------
    const state = {
        // Position & Physics
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        targetX: window.innerWidth / 2,
        targetY: window.innerHeight / 2,
        rotation: 0, // In degrees
        speedLevel: 3,
        speedPixels: 180, // px per second
        size: 120,
        spotCount: 7,
        environment: 'dew',
        
        // Behaviors
        dodgeMode: false,
        autoWander: true,
        wingsOpen: false,
        soundEnabled: false,

        // Interactions
        isDragging: false,
        dragOffsetX: 0,
        dragOffsetY: 0,
        isWalking: false,
        dodgeActive: false,
        
        // Bounds padding
        padding: 40
    };

    // Mouse Tracking (for Dodge Mode)
    let mouseX = -1000;
    let mouseY = -1000;

    // Timer for Auto Wander
    let nextWanderTime = 0;

    // Timer for Crawl Sound Patter
    let lastPatterTime = 0;

    // Wing Flutter audio reference
    let wingSoundRef = null;

    // ----------------------------------------------------------------------
    // WEB AUDIO SYNTHESIZER
    // ----------------------------------------------------------------------
    let audioCtx = null;

    function initAudio() {
        if (audioCtx) return;
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }

    function toggleSound() {
        initAudio();
        state.soundEnabled = !state.soundEnabled;
        
        if (state.soundEnabled) {
            btnSoundToggle.innerHTML = '<i class="fa-solid fa-volume-high"></i>';
            btnSoundToggle.classList.add('sound-active');
            if (audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume();
            }
        } else {
            btnSoundToggle.innerHTML = '<i class="fa-solid fa-volume-xmark"></i>';
            btnSoundToggle.classList.remove('sound-active');
            if (wingSoundRef) {
                wingSoundRef.stop();
                wingSoundRef = null;
            }
        }
    }

    function playRippleSound() {
        if (!audioCtx || !state.soundEnabled) return;
        
        const now = audioCtx.currentTime;
        // Low sine sweep
        const osc1 = audioCtx.createOscillator();
        const gain1 = audioCtx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(140, now);
        osc1.frequency.exponentialRampToValueAtTime(500, now + 0.18);
        gain1.gain.setValueAtTime(0.12, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc1.connect(gain1);
        gain1.connect(audioCtx.destination);
        osc1.start(now);
        osc1.stop(now + 0.2);

        // High triangle ping
        const osc2 = audioCtx.createOscillator();
        const gain2 = audioCtx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(900, now + 0.02);
        gain2.gain.setValueAtTime(0.06, now + 0.02);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc2.connect(gain2);
        gain2.connect(audioCtx.destination);
        osc2.start(now + 0.02);
        osc2.stop(now + 0.25);
    }

    function playWalkPatter() {
        if (!audioCtx || !state.soundEnabled) return;
        const now = audioCtx.currentTime;
        
        // Patter click
        const osc = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const gain = audioCtx.createGain();
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(900 + Math.random() * 500, now);
        
        filter.type = 'bandpass';
        filter.frequency.value = 1600;
        filter.Q.value = 10;
        
        gain.gain.setValueAtTime(0.008, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.start(now);
        osc.stop(now + 0.03);
    }

    function playWingsFlutter() {
        if (!audioCtx || !state.soundEnabled) return null;
        
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const modulator = audioCtx.createOscillator();
        const modGain = audioCtx.createGain();
        const gainNode = audioCtx.createGain();
        
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(55, now); // Deep low buzz
        
        modulator.type = 'sine';
        modulator.frequency.setValueAtTime(26, now); // 26Hz flutter
        
        modGain.gain.setValueAtTime(20, now);
        
        gainNode.gain.setValueAtTime(0.07, now);
        
        modulator.connect(modGain);
        modGain.connect(osc.frequency);
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        modulator.start(now);
        osc.start(now);
        
        return {
            stop: function() {
                const stopNow = audioCtx.currentTime;
                gainNode.gain.setValueAtTime(gainNode.gain.value, stopNow);
                gainNode.gain.exponentialRampToValueAtTime(0.0001, stopNow + 0.12);
                setTimeout(() => {
                    try {
                        modulator.stop();
                        osc.stop();
                    } catch(e) {}
                }, 150);
            }
        };
    }

    // ----------------------------------------------------------------------
    // CANVAS ENVIRONMENT EFFECTS (DEW, RAIN, MEADOW, FIREFLIES)
    // ----------------------------------------------------------------------
    let particles = [];
    let canvasRipples = [];

    class Particle {
        constructor() {
            this.reset(true);
        }

        reset(initial = false) {
            this.x = Math.random() * canvas.width;
            this.y = initial ? Math.random() * canvas.height : -10;
            this.size = Math.random() * 2.5 + 1.2;
            this.alpha = Math.random() * 0.5 + 0.15;
            
            if (state.environment === 'dew') {
                this.vy = Math.random() * 0.4 + 0.2;
                this.vx = (Math.random() - 0.5) * 0.15;
                this.color = `rgba(163, 194, 178, ${this.alpha})`;
            } else if (state.environment === 'rain') {
                this.vy = Math.random() * 7 + 6;
                this.vx = -1.2;
                this.length = Math.random() * 12 + 10;
                this.color = `rgba(144, 164, 174, ${this.alpha * 0.7})`;
            } else if (state.environment === 'meadow') {
                this.vy = Math.random() * 0.3 + 0.15;
                this.vx = Math.random() * 0.5 + 0.3; // Pollen drifting right
                this.color = `rgba(241, 196, 15, ${this.alpha * 0.9})`;
                this.angle = Math.random() * Math.PI * 2;
                this.oscSpeed = Math.random() * 0.015 + 0.005;
                this.oscDist = Math.random() * 1.2 + 0.4;
            } else if (state.environment === 'fireflies') {
                this.x = Math.random() * canvas.width;
                this.y = Math.random() * canvas.height;
                this.vy = -(Math.random() * 0.35 + 0.15); // Float upwards
                this.vx = (Math.random() - 0.5) * 0.4;
                this.alpha = 0;
                this.maxAlpha = Math.random() * 0.7 + 0.25;
                this.fadeSpeed = Math.random() * 0.008 + 0.004;
                this.fadingIn = true;
                this.color = Math.random() > 0.45 ? '#9b59b6' : '#2ecc71';
            }
        }

        update() {
            if (state.environment === 'meadow') {
                this.angle += this.oscSpeed;
                this.x += this.vx + Math.sin(this.angle) * this.oscDist;
                this.y += this.vy;
            } else if (state.environment === 'fireflies') {
                this.x += this.vx;
                this.y += this.vy;
                
                if (this.fadingIn) {
                    this.alpha += this.fadeSpeed;
                    if (this.alpha >= this.maxAlpha) {
                        this.fadingIn = false;
                    }
                } else {
                    this.alpha -= this.fadeSpeed;
                    if (this.alpha <= 0) {
                        this.reset();
                    }
                }
            } else {
                this.x += this.vx;
                this.y += this.vy;
            }

            // Recycle off-screen particles
            if (state.environment !== 'fireflies') {
                if (this.y > canvas.height + 15 || this.x < -15 || this.x > canvas.width + 15) {
                    this.reset(false);
                }
            }
        }

        draw() {
            ctx.beginPath();
            if (state.environment === 'rain') {
                ctx.strokeStyle = this.color;
                ctx.lineWidth = 1.2;
                ctx.moveTo(this.x, this.y);
                ctx.lineTo(this.x + this.vx * 1.5, this.y + this.length);
                ctx.stroke();
            } else if (state.environment === 'fireflies') {
                ctx.fillStyle = this.color;
                ctx.globalAlpha = this.alpha;
                ctx.shadowBlur = 12;
                ctx.shadowColor = this.color;
                ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
                ctx.fill();
                // Reset canvas shadow filter
                ctx.shadowBlur = 0;
                ctx.globalAlpha = 1.0;
            } else {
                ctx.fillStyle = this.color;
                ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    class CanvasRipple {
        constructor(x, y) {
            this.x = x;
            this.y = y;
            this.radius = 0;
            this.maxRadius = Math.random() * 90 + 80;
            this.alpha = 1;
            // Match color accent
            const colorRGB = getComputedStyle(document.body).getPropertyValue('--accent-rgb').trim() || '46, 204, 113';
            this.colorStr = `rgba(${colorRGB}, `;
        }

        update() {
            this.radius += 2.5;
            this.alpha = 1 - (this.radius / this.maxRadius);
        }

        draw() {
            if (this.alpha <= 0) return;
            ctx.beginPath();
            ctx.strokeStyle = this.colorStr + this.alpha * 0.6 + ')';
            ctx.lineWidth = 2.5 * this.alpha;
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    function initCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        
        particles = [];
        const count = state.environment === 'rain' ? 120 : 60;
        for (let i = 0; i < count; i++) {
            particles.push(new Particle());
        }
    }

    function addRipple(x, y) {
        canvasRipples.push(new CanvasRipple(x, y));
        if (canvasRipples.length > 15) {
            canvasRipples.shift();
        }
    }

    window.addEventListener('resize', () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        // Keep ladybug clamped inside resized window
        clampLadybugPosition();
    });

    // ----------------------------------------------------------------------
    // PHYSICS, PATHFINDING & STATE LOOP
    // ----------------------------------------------------------------------
    let lastTime = performance.now();

    function updatePhysics(now) {
        const deltaTime = (now - lastTime) / 1000;
        lastTime = now;

        // Skip calculations if dragging manually
        if (state.isDragging) {
            state.isWalking = true;
            container.classList.add('walking');
            
            // Subtly play walk sound during drags
            if (now - lastPatterTime > 140) {
                playWalkPatter();
                lastPatterTime = now;
            }
            return;
        }

        // 1. DODGE CURSOR BEHAVIOR
        if (state.dodgeMode) {
            const dx = state.x - mouseX;
            const dy = state.y - mouseY;
            const dist = Math.hypot(dx, dy);

            // Dodge trigger distance (180px)
            if (dist < 180 && dist > 1) {
                state.dodgeActive = true;
                const force = (180 - dist) / 180; // Higher speed when cursor is closer
                
                // Vector away from cursor
                const ux = dx / dist;
                const uy = dy / dist;

                // Push target position outwards
                state.targetX = state.x + ux * 160;
                state.targetY = state.y + uy * 160;

                // Clamp target
                clampStateTarget();
            } else {
                state.dodgeActive = false;
            }
        }

        // 2. AUTO WANDER BEHAVIOR
        if (state.autoWander && !state.dodgeActive) {
            const distanceToTarget = Math.hypot(state.targetX - state.x, state.targetY - state.y);
            if (distanceToTarget < 10) {
                if (now > nextWanderTime) {
                    state.targetX = state.padding + Math.random() * (window.innerWidth - state.padding * 2);
                    state.targetY = state.padding + Math.random() * (window.innerHeight - state.padding * 2);
                    // Next random stroll in 2-5 seconds
                    nextWanderTime = now + 2000 + Math.random() * 3500;
                }
            }
        }

        // 3. WALK & ROTATE PHYSICS
        const dx = state.targetX - state.x;
        const dy = state.targetY - state.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 6) {
            state.isWalking = true;
            container.classList.add('walking');

            // Sound patter interval matching walking speed level
            const patterInterval = 280 - (state.speedLevel * 45); // 90ms to 235ms
            if (now - lastPatterTime > patterInterval) {
                playWalkPatter();
                lastPatterTime = now;
            }

            // Calculate rotation. The SVG faces upwards (at -90 deg), so we offset by 90.
            const targetAngleRad = Math.atan2(dy, dx);
            let targetAngleDeg = (targetAngleRad * 180 / Math.PI) + 90;
            
            // Normalize angles
            targetAngleDeg = (targetAngleDeg + 360) % 360;
            state.rotation = (state.rotation + 360) % 360;

            // Interpolate rotation (smooth steering)
            let diff = targetAngleDeg - state.rotation;
            if (diff < -180) diff += 360;
            if (diff > 180) diff -= 360;
            
            // Steering speed factor scales slightly with physical speed
            const steerFactor = 0.08 + (state.speedLevel * 0.015); 
            state.rotation += diff * steerFactor;

            // Move forward along current heading (rotation - 90 converts back to velocity vector)
            const headingRad = (state.rotation - 90) * Math.PI / 180;
            const velocity = state.speedPixels * (state.dodgeActive ? 1.4 : 1.0); // Sprint when dodging
            
            state.x += Math.cos(headingRad) * velocity * deltaTime;
            state.y += Math.sin(headingRad) * velocity * deltaTime;

            // Clamp positions to window boundaries
            clampLadybugPosition();
        } else {
            state.isWalking = false;
            container.classList.remove('walking');
        }

        // Update DOM transform
        container.style.left = `${state.x}px`;
        container.style.top = `${state.y}px`;
        container.style.transform = `translate(-50%, -50%) rotate(${state.rotation}deg)`;
    }

    function clampLadybugPosition() {
        const halfSize = state.size / 2;
        const pad = Math.max(halfSize, state.padding);
        
        state.x = Math.max(pad, Math.min(window.innerWidth - pad, state.x));
        state.y = Math.max(pad, Math.min(window.innerHeight - pad, state.y));
    }

    function clampStateTarget() {
        const halfSize = state.size / 2;
        const pad = Math.max(halfSize, state.padding);
        
        state.targetX = Math.max(pad, Math.min(window.innerWidth - pad, state.targetX));
        state.targetY = Math.max(pad, Math.min(window.innerHeight - pad, state.targetY));
    }

    // ----------------------------------------------------------------------
    // CANVAS ANIMATION FRAME
    // ----------------------------------------------------------------------
    function animateFrame(now) {
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Update & Draw canvas ripples
        for (let i = canvasRipples.length - 1; i >= 0; i--) {
            const rip = canvasRipples[i];
            rip.update();
            if (rip.alpha <= 0) {
                canvasRipples.splice(i, 1);
            } else {
                rip.draw();
            }
        }

        // Update & Draw background particles
        particles.forEach(p => {
            p.update();
            p.draw();
        });

        // Update Ladybug movement calculations
        updatePhysics(now);

        requestAnimationFrame(animateFrame);
    }

    // ----------------------------------------------------------------------
    // USER INTERACTIONS / DRAG & DROP
    // ----------------------------------------------------------------------
    
    // Drag Start
    container.addEventListener('mousedown', (e) => {
        // Prevent trigger walk on control panel
        if (e.target.closest('#control-panel') || e.target.closest('.sound-float-badge')) return;
        
        initAudio();
        state.isDragging = true;
        
        // Offset between click coordinates and ladybug center
        state.dragOffsetX = e.clientX - state.x;
        state.dragOffsetY = e.clientY - state.y;
        
        e.stopPropagation();
    });

    // Touch Drag Start
    container.addEventListener('touchstart', (e) => {
        if (e.target.closest('#control-panel') || e.target.closest('.sound-float-badge')) return;
        
        initAudio();
        state.isDragging = true;
        const touch = e.touches[0];
        
        state.dragOffsetX = touch.clientX - state.x;
        state.dragOffsetY = touch.clientY - state.y;
        
        e.stopPropagation();
    }, { passive: true });

    // Global drag moves
    window.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;

        if (state.isDragging) {
            const nextX = e.clientX - state.dragOffsetX;
            const nextY = e.clientY - state.dragOffsetY;
            
            // Calculate drag direction angle
            const dx = nextX - state.x;
            const dy = nextY - state.y;
            const dist = Math.hypot(dx, dy);

            if (dist > 3) {
                const targetAngleRad = Math.atan2(dy, dx);
                state.rotation = (targetAngleRad * 180 / Math.PI) + 90;
            }

            state.x = nextX;
            state.y = nextY;
            clampLadybugPosition();

            // Align target position immediately to avoid snaps when releasing
            state.targetX = state.x;
            state.targetY = state.y;

            // Render positions
            container.style.left = `${state.x}px`;
            container.style.top = `${state.y}px`;
            container.style.transform = `translate(-50%, -50%) rotate(${state.rotation}deg)`;
        }
    });

    window.addEventListener('touchmove', (e) => {
        const touch = e.touches[0];
        mouseX = touch.clientX;
        mouseY = touch.clientY;

        if (state.isDragging) {
            const nextX = touch.clientX - state.dragOffsetX;
            const nextY = touch.clientY - state.dragOffsetY;
            
            const dx = nextX - state.x;
            const dy = nextY - state.y;
            const dist = Math.hypot(dx, dy);

            if (dist > 3) {
                const targetAngleRad = Math.atan2(dy, dx);
                state.rotation = (targetAngleRad * 180 / Math.PI) + 90;
            }

            state.x = nextX;
            state.y = nextY;
            clampLadybugPosition();

            state.targetX = state.x;
            state.targetY = state.y;

            container.style.left = `${state.x}px`;
            container.style.top = `${state.y}px`;
            container.style.transform = `translate(-50%, -50%) rotate(${state.rotation}deg)`;
        }
    }, { passive: true });

    // Drag ends
    window.addEventListener('mouseup', () => {
        if (state.isDragging) {
            state.isDragging = false;
            container.classList.remove('walking');
            state.targetX = state.x;
            state.targetY = state.y;
        }
    });

    window.addEventListener('touchend', () => {
        if (state.isDragging) {
            state.isDragging = false;
            container.classList.remove('walking');
            state.targetX = state.x;
            state.targetY = state.y;
        }
    });

    // Screen click / Walk to Click
    window.addEventListener('mousedown', (e) => {
        // Do not trigger walks if clicking UI panels, badges, or dragging
        if (e.target.closest('.glass-panel') || e.target.closest('.sound-float-badge') || state.isDragging) {
            return;
        }

        initAudio();
        state.targetX = e.clientX;
        state.targetY = e.clientY;

        // Visual click wave inside ladybug container for click feedback
        clickRipple.style.left = `${e.clientX - state.x + (state.size/2)}px`;
        clickRipple.style.top = `${e.clientY - state.y + (state.size/2)}px`;
        clickRipple.classList.remove('ripple-animate');
        // trigger reflow
        void clickRipple.offsetWidth;
        clickRipple.classList.add('ripple-animate');

        // Draw ripple on background canvas
        addRipple(e.clientX, e.clientY);

        // Sound trigger
        playRippleSound();

        // Delay wander schedule
        nextWanderTime = performance.now() + 5000 + Math.random() * 2000;
    });

    // ----------------------------------------------------------------------
    // UI CONTROL ASSIGNMENTS / BINDINGS
    // ----------------------------------------------------------------------

    // Shell Color selection
    colorPresets.forEach(preset => {
        preset.addEventListener('change', (e) => {
            const theme = e.target.value;
            let primaryHex = '#ff3838';

            switch(theme) {
                case 'classic': primaryHex = '#ff3838'; break;
                case 'orange': primaryHex = '#ff761b'; break;
                case 'yellow': primaryHex = '#f1c40f'; break;
                case 'purple': primaryHex = '#9b59b6'; break;
                case 'green':  primaryHex = '#2ecc71'; break;
                case 'pink':   primaryHex = '#e84393'; break;
            }

            customColorPicker.value = primaryHex;
            applyShellColor(primaryHex);
        });
    });

    customColorPicker.addEventListener('input', (e) => {
        // Deselect presets
        colorPresets.forEach(p => p.checked = false);
        applyShellColor(e.target.value);
    });

    function applyShellColor(primaryHex) {
        const darkerHex = getDarkerColor(primaryHex, 26);
        document.documentElement.style.setProperty('--shell-color', primaryHex);
        document.documentElement.style.setProperty('--shell-color-dark', darkerHex);
    }

    // Helper to calculate darker color (percentages: 0-100)
    function getDarkerColor(hex, percent) {
        let num = parseInt(hex.replace("#",""), 16),
            amt = Math.round(2.55 * percent),
            R = (num >> 16) - amt,
            G = (num >> 8 & 0x00FF) - amt,
            B = (num & 0x0000FF) - amt;
        
        R = R < 0 ? 0 : R;
        G = G < 0 ? 0 : G;
        B = B < 0 ? 0 : B;

        return "#" + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
    }

    // Spots count
    const spots = [
        document.querySelector('.spot-l1'),
        document.querySelector('.spot-l2'),
        document.querySelector('.spot-l3'),
        document.querySelector('.spot-l4'),
        document.querySelector('.spot-l5'),
        document.querySelector('.spot-r1'),
        document.querySelector('.spot-r2'),
        document.querySelector('.spot-r3'),
        document.querySelector('.spot-r4'),
        document.querySelector('.spot-r5')
    ];

    function updateSpotsCount(count) {
        state.spotCount = parseInt(count);
        valSpots.textContent = state.spotCount;

        // Hide all first
        spots.forEach(s => {
            if (s) s.style.opacity = '0';
        });

        // Activate matching index configuration
        const activeIndices = [];
        if (state.spotCount >= 1) activeIndices.push(0); // L1
        if (state.spotCount >= 2) activeIndices.push(5); // R1
        if (state.spotCount >= 3) activeIndices.push(1); // L2
        if (state.spotCount >= 4) activeIndices.push(6); // R2
        if (state.spotCount >= 5) activeIndices.push(2); // L3
        if (state.spotCount >= 6) activeIndices.push(7); // R3
        if (state.spotCount >= 7) activeIndices.push(3); // L4
        if (state.spotCount >= 8) activeIndices.push(8); // R4
        if (state.spotCount >= 9) activeIndices.push(4); // L5
        if (state.spotCount >= 10) activeIndices.push(9); // R5

        activeIndices.forEach(idx => {
            if (spots[idx]) spots[idx].style.opacity = '1';
        });
    }

    sliderSpots.addEventListener('input', (e) => {
        updateSpotsCount(e.target.value);
    });

    // Size Slider
    sliderSize.addEventListener('input', (e) => {
        state.size = parseInt(e.target.value);
        valSize.textContent = `${state.size}px`;
        document.documentElement.style.setProperty('--ladybug-size', `${state.size}px`);
        clampLadybugPosition();
    });

    // Speed Slider
    sliderSpeed.addEventListener('input', (e) => {
        state.speedLevel = parseInt(e.target.value);
        container.setAttribute('data-speed', state.speedLevel);
        
        let label = 'Media';
        switch (state.speedLevel) {
            case 1: state.speedPixels = 70; label = 'Bradipo 🐢'; break;
            case 2: state.speedPixels = 120; label = 'Lenta'; break;
            case 3: state.speedPixels = 180; label = 'Media'; break;
            case 4: state.speedPixels = 260; label = 'Veloce'; break;
            case 5: state.speedPixels = 360; label = 'Ghepardo ⚡'; break;
        }
        valSpeed.textContent = label;
    });

    // Environment Selection Buttons
    envBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Remove active state
            envBtns.forEach(b => b.classList.remove('active'));
            
            const btnEl = e.currentTarget;
            btnEl.classList.add('active');
            
            const env = btnEl.getAttribute('data-env');
            state.environment = env;
            
            // Swap body class
            document.body.className = `theme-${env}`;
            
            // Re-init canvas particles
            initCanvas();
        });
    });

    // Dodge & Wander Checkboxes
    chkDodge.addEventListener('change', (e) => {
        state.dodgeMode = e.target.checked;
        if (state.dodgeMode) {
            // Disable auto wander to prevent fighting
            chkWander.checked = false;
            state.autoWander = false;
        }
    });

    chkWander.addEventListener('change', (e) => {
        state.autoWander = e.target.checked;
        if (state.autoWander) {
            chkDodge.checked = false;
            state.dodgeMode = false;
        }
    });

    // Sound float button
    btnSoundToggle.addEventListener('click', () => {
        toggleSound();
    });

    // Reset center button
    btnReset.addEventListener('click', () => {
        state.targetX = window.innerWidth / 2;
        state.targetY = window.innerHeight / 2;
        nextWanderTime = performance.now() + 4000;
        
        // Draw ripple at target to guide it
        addRipple(state.targetX, state.targetY);
        playRippleSound();
    });

    // Shell Wing toggling
    btnShellOpen.addEventListener('click', () => {
        initAudio();
        state.wingsOpen = !state.wingsOpen;
        
        if (state.wingsOpen) {
            container.classList.add('wings-open');
            btnShellOpen.innerHTML = '<i class="fa-solid fa-plane-arrival"></i> Richiudi Ali';
            
            // Play flying hum noise loop
            if (wingSoundRef) wingSoundRef.stop();
            wingSoundRef = playWingsFlutter();
        } else {
            container.classList.remove('wings-open');
            btnShellOpen.innerHTML = '<i class="fa-solid fa-plane-departure"></i> Spiega Ali';
            
            if (wingSoundRef) {
                wingSoundRef.stop();
                wingSoundRef = null;
            }
        }
    });

    // Collapsible side panel on mobile clicking the header
    const panelToggle = document.getElementById('panel-toggle');
    const controlPanel = document.getElementById('control-panel');
    
    panelToggle.addEventListener('click', () => {
        if (window.innerWidth <= 768) {
            controlPanel.classList.toggle('panel-collapsed');
        }
    });

    // ----------------------------------------------------------------------
    // INITIALIZATION
    // ----------------------------------------------------------------------
    // Set standard settings based on DOM defaults
    updateSpotsCount(state.spotCount);
    applyShellColor('#ff3838');
    container.setAttribute('data-speed', state.speedLevel);
    
    // Position ladybug initially centered
    container.style.left = `${state.x}px`;
    container.style.top = `${state.y}px`;

    // Start systems
    initCanvas();
    requestAnimationFrame(animateFrame);
});
