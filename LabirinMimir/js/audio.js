// Manages the three local MP3 tracks with strict single-channel priority (scare > chase > bgm).
const AudioManager = {
    masterVolume: 0.85,
    silenceDuration: 2.0,
    currentChannel: 'none',
    bgmSilenceTimer: null,
    approachCooldownUntil: 0,
    loadedCount: 0,
    failedFiles: [],

    files: {
        bgm: './french-meme-song.mp3',
        approach: './faaah.mp3',
        scare: './fahhhhhhhhhhhhhh.mp3'
    },

    sounds: {
        bgm: null,
        approach: null,
        scare: null
    },

    sfxCtx: null,

    ensureSfxCtx() {
        if (!this.sfxCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) this.sfxCtx = new Ctx();
        }
        if (this.sfxCtx && this.sfxCtx.state === 'suspended') {
            this.sfxCtx.resume().catch(() => {});
        }
        return this.sfxCtx;
    },

    playSfx(type) {
        const ctx = this.ensureSfxCtx();
        if (!ctx || this.masterVolume <= 0.01) return;
        const now = ctx.currentTime;
        const gainVal = Math.min(1, this.masterVolume);

        if (type === 'ak47') {
            const bufSize = Math.floor(ctx.sampleRate * 0.11);
            const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < bufSize; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.26));
            }
            const noise = ctx.createBufferSource();
            noise.buffer = buf;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1450, now);
            filter.Q.setValueAtTime(0.8, now);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.75 * gainVal, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
            noise.connect(filter);
            filter.connect(g);
            g.connect(ctx.destination);
            noise.start(now);

            const osc = ctx.createOscillator();
            const og = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(210, now);
            osc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
            og.gain.setValueAtTime(0.5 * gainVal, now);
            og.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
            osc.connect(og);
            og.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.095);
            return;
        }

        if (type === 'bonk') {
            // Brief swing whoosh (0..0.06s)
            const whooshLen = Math.floor(ctx.sampleRate * 0.08);
            const wBuf = ctx.createBuffer(1, whooshLen, ctx.sampleRate);
            const wData = wBuf.getChannelData(0);
            for (let i = 0; i < whooshLen; i++) {
                wData[i] = (Math.random() * 2 - 1) * Math.sin((i / whooshLen) * Math.PI);
            }
            const whoosh = ctx.createBufferSource();
            whoosh.buffer = wBuf;
            const wFilter = ctx.createBiquadFilter();
            wFilter.type = 'bandpass';
            wFilter.frequency.setValueAtTime(600, now);
            wFilter.frequency.exponentialRampToValueAtTime(1600, now + 0.07);
            const wGain = ctx.createGain();
            wGain.gain.setValueAtTime(0.32 * gainVal, now);
            whoosh.connect(wFilter);
            wFilter.connect(wGain);
            wGain.connect(ctx.destination);
            whoosh.start(now);

            // Sharp metallic smack + long ringing "TUNGGGG!" resonance
            const hitTime = now + 0.045;
            const smack = ctx.createOscillator();
            const smackG = ctx.createGain();
            smack.type = 'square';
            smack.frequency.setValueAtTime(180, hitTime);
            smack.frequency.exponentialRampToValueAtTime(75, hitTime + 0.06);
            smackG.gain.setValueAtTime(0.45 * gainVal, hitTime);
            smackG.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.07);
            smack.connect(smackG);
            smackG.connect(ctx.destination);
            smack.start(hitTime);
            smack.stop(hitTime + 0.08);

            const partials = [
                { freq: 288, amp: 0.44, dur: 1.15 },
                { freq: 292.5, amp: 0.34, dur: 1.10 },
                { freq: 436, amp: 0.32, dur: 0.92 },
                { freq: 684, amp: 0.24, dur: 0.72 },
                { freq: 1085, amp: 0.16, dur: 0.48 },
                { freq: 1620, amp: 0.10, dur: 0.30 }
            ];
            partials.forEach((p, idx) => {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = idx === 0 ? 'triangle' : 'sine';
                osc.frequency.setValueAtTime(p.freq, hitTime);
                g.gain.setValueAtTime(p.amp * gainVal, hitTime);
                g.gain.exponentialRampToValueAtTime(0.0008, hitTime + p.dur);
                osc.connect(g);
                g.connect(ctx.destination);
                osc.start(hitTime);
                osc.stop(hitTime + p.dur + 0.03);
            });
            return;
        }

        if (type === 'pickup' || type === 'click') {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(type === 'pickup' ? 520 : 660, now);
            osc.frequency.exponentialRampToValueAtTime(type === 'pickup' ? 880 : 780, now + 0.09);
            g.gain.setValueAtTime(0.22 * gainVal, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.12);
            return;
        }

        if (type === 'fuse' || type === 'gate' || type === 'win') {
            const notes = type === 'win' ? [523.25, 659.25, 783.99, 1046.5] : type === 'gate' ? [392, 523.25, 659.25] : [440, 660];
            notes.forEach((f, idx) => {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'triangle';
                const startT = now + idx * 0.09;
                osc.frequency.setValueAtTime(f, startT);
                g.gain.setValueAtTime(0.28 * gainVal, startT);
                g.gain.exponentialRampToValueAtTime(0.001, startT + 0.28);
                osc.connect(g);
                g.connect(ctx.destination);
                osc.start(startT);
                osc.stop(startT + 0.3);
            });
            return;
        }

        if (type === 'ko' || type === 'throw') {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = type === 'ko' ? 'sawtooth' : 'sine';
            osc.frequency.setValueAtTime(type === 'ko' ? 240 : 420, now);
            osc.frequency.exponentialRampToValueAtTime(type === 'ko' ? 58 : 190, now + (type === 'ko' ? 0.45 : 0.14));
            g.gain.setValueAtTime(0.35 * gainVal, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + (type === 'ko' ? 0.48 : 0.15));
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + (type === 'ko' ? 0.5 : 0.16));
        }
    },

    init() {
        if (this.sounds.bgm) return;

        Object.entries(this.files).forEach(([key, src]) => {
            const audio = new Audio(src);
            audio.preload = 'auto';
            audio.volume = this.masterVolume;
            this.sounds[key] = audio;

            audio.addEventListener('canplaythrough', () => {
                if (!audio.dataset.ready) {
                    audio.dataset.ready = 'true';
                    this.loadedCount++;
                    this.updateLoadStatusUI();
                }
            });

            audio.addEventListener('error', () => {
                if (!this.failedFiles.includes(src)) {
                    this.failedFiles.push(src);
                    this.updateLoadStatusUI();
                }
            });

            audio.addEventListener('ended', () => {
                this.onTrackEnded(key);
            });
        });

        this.updateLoadStatusUI();
    },

    updateLoadStatusUI() {
        const statusEl = document.getElementById('audio-asset-status');
        if (!statusEl) return;

        if (this.failedFiles.length > 0) {
            statusEl.textContent = `ERROR: Gagal memuat ${this.failedFiles.join(', ')}. Pastikan file MP3 berada di folder yang sama.`;
            statusEl.className = 'text-xs text-red-300 font-bold';
        } else if (this.loadedCount < 3) {
            statusEl.textContent = `MEMUAT AUDIO LOKAL (${this.loadedCount}/3 MP3)...`;
            statusEl.className = 'text-xs text-yellow-200';
        } else {
            statusEl.textContent = '3 FILE MP3 SIAP (french-meme-song, faaah, fahhhhhhhhhhhhhh)';
            statusEl.className = 'text-xs text-green-300';
        }
    },

    setVolume(val) {
        this.masterVolume = THREE.MathUtils.clamp(val, 0, 1);
        Object.values(this.sounds).forEach(aud => {
            if (aud) aud.volume = this.masterVolume;
        });
    },

    stopAll() {
        if (this.bgmSilenceTimer) {
            clearTimeout(this.bgmSilenceTimer);
            this.bgmSilenceTimer = null;
        }
        Object.values(this.sounds).forEach(aud => {
            if (aud) {
                try {
                    aud.pause();
                    aud.currentTime = 0;
                } catch (e) {}
            }
        });
        this.currentChannel = 'none';
        this.updateHUD('STANDBY');
    },

    updateHUD(label) {
        const el = document.getElementById('audio-channel-readout');
        if (el) el.textContent = label;
    },

    startBGMCycle() {
        if (window.state && window.state.gameStatus !== 'playing') return;
        if (this.currentChannel === 'approach' || this.currentChannel === 'scare') return;
        if (this.currentChannel === 'bgm' || this.currentChannel === 'bgm_silence') return;

        this.init();
        this.stopAll();
        this.currentChannel = 'bgm';
        this.updateHUD('LOOP: FRENCH-MEME-SONG.MP3');

        const bgmAudio = this.sounds.bgm;
        if (bgmAudio) {
            bgmAudio.volume = this.masterVolume * 0.75;
            bgmAudio.play().catch(() => {
                this.updateHUD('KLIK LAYAR UNTUK AKTIFKAN AUDIO');
            });
        }
    },

    triggerApproachFaaah() {
        if (window.state && window.state.gameStatus !== 'playing') return;
        if (this.currentChannel === 'scare' || this.currentChannel === 'approach') return;

        const nowMs = performance.now();
        if (nowMs < this.approachCooldownUntil) return;

        this.init();
        this.stopAll();
        this.currentChannel = 'approach';
        this.approachCooldownUntil = nowMs + 4200;
        this.updateHUD('DIKEJAR: FAAAH.MP3');

        const appAudio = this.sounds.approach;
        if (appAudio) {
            appAudio.volume = this.masterVolume;
            appAudio.play().catch(() => {});
        }
    },

    triggerScareLutador() {
        this.init();
        this.stopAll();
        this.currentChannel = 'scare';
        this.updateHUD('JUMPSCARE: FAHHHHHHHHHHHHHH.MP3');

        const scareAudio = this.sounds.scare;
        if (scareAudio) {
            scareAudio.volume = this.masterVolume;
            scareAudio.play().catch(() => {});
        }
    },

    testPlay(type) {
        this.init();
        this.stopAll();
        if (type === 'bgm' && this.sounds.bgm) {
            this.currentChannel = 'bgm';
            this.updateHUD('TEST: FRENCH-MEME-SONG.MP3');
            this.sounds.bgm.volume = this.masterVolume * 0.8;
            this.sounds.bgm.play().catch(() => {});
        } else if (type === 'approach' && this.sounds.approach) {
            this.currentChannel = 'approach';
            this.updateHUD('TEST: FAAAH.MP3');
            this.sounds.approach.volume = this.masterVolume;
            this.sounds.approach.play().catch(() => {});
        } else if (type === 'scare' && this.sounds.scare) {
            this.currentChannel = 'scare';
            this.updateHUD('TEST: FAHHHHHHHHHHHHHH.MP3');
            this.sounds.scare.volume = this.masterVolume;
            this.sounds.scare.play().catch(() => {});
        }
    },

    onTrackEnded(key) {
        if (key === 'bgm' && this.currentChannel === 'bgm') {
            if (this.silenceDuration <= 0) {
                this.currentChannel = 'none';
                this.startBGMCycle();
                return;
            }
            this.currentChannel = 'bgm_silence';
            this.updateHUD(`JEDA LOOP (${this.silenceDuration}s)`);
            this.bgmSilenceTimer = setTimeout(() => {
                if (this.currentChannel === 'bgm_silence') {
                    this.currentChannel = 'none';
                    this.startBGMCycle();
                }
            }, this.silenceDuration * 1000);
        } else if (key === 'approach' && this.currentChannel === 'approach') {
            this.currentChannel = 'none';
            this.updateHUD('STANDBY');
            this.bgmSilenceTimer = setTimeout(() => {
                if (window.state && window.state.gameStatus === 'playing' && this.currentChannel === 'none') {
                    this.startBGMCycle();
                }
            }, 1200);
        } else if (key === 'scare' && this.currentChannel === 'scare') {
            this.currentChannel = 'none';
            this.updateHUD('SINYAL TERPUTUS');
        }
    }
};

window.AudioManager = AudioManager;
