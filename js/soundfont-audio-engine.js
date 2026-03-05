// Soundfont Audio Engine - Real instrument samples

class SoundfontAudioEngine {
    constructor() {
        this.currentInstrument = 'piano';
        this.instruments = {};
        this.isInitialized = false;
        this.audioContext = null;
        this.currentlyPlaying = [];
        this.isPlaying = false;
        this.availableInstruments = {
            piano: 'acoustic_grand_piano',
            violin: 'violin',
            cello: 'cello',
            flute: 'flute',
            guitar: 'acoustic_guitar_nylon',
            trumpet: 'trumpet'
        };
    }

    async init() {
        if (this.isInitialized) return;

        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            console.log('✅ Audio context created');

            const savedInstrument = localStorage.getItem('selectedInstrument');
            if (savedInstrument && this.availableInstruments[savedInstrument]) {
                this.currentInstrument = savedInstrument;
            }

            this.isInitialized = true;
            console.log('✅ Soundfont Audio Engine initialized');
        } catch (error) {
            console.error('❌ Audio engine initialization failed:', error);
            throw error;
        }
    }

    async loadInstrument(name) {
        const instrumentName = this.availableInstruments[name];
        if (!instrumentName) {
            console.error(`❌ Unknown instrument: ${name}`);
            return;
        }

        if (this.instruments[name]) {
            console.log(`✅ Instrument ${name} already loaded`);
            return;
        }

        try {
            console.log(`🎵 Loading instrument: ${name}...`);

            const instrument = await Soundfont.instrument(this.audioContext, instrumentName, {
                soundfont: 'MusyngKite',
                format: 'mp3',
                nameToUrl: (name, soundfont, format) => {
                    return `https://gleitz.github.io/midi-js-soundfonts/${soundfont}/${name}-${format}.js`;
                }
            });

            this.instruments[name] = instrument;
            console.log(`✅ Instrument ${name} loaded successfully`);
        } catch (error) {
            console.error(`❌ Failed to load instrument ${name}:`, error);
        }
    }

    async setInstrument(name) {
        await this.loadInstrument(name);
        this.currentInstrument = name;
        localStorage.setItem('selectedInstrument', name);
        console.log(`🎵 Switched to instrument: ${name}`);
    }

    async playNote(note, duration = 1) {
        if (!this.isInitialized) {
            console.warn('⚠️ Audio engine not initialized');
            await this.init();
        }

        // Prevent overlapping playback
        if (this.isPlaying) {
            console.log('⏸️ Already playing, stopping previous playback');
            this.stopAll();
        }

        this.isPlaying = true;

        if (!this.instruments[this.currentInstrument]) {
            console.log(`🎵 Loading ${this.currentInstrument} on demand...`);
            await this.loadInstrument(this.currentInstrument);
        }

        const instrument = this.instruments[this.currentInstrument];
        if (!instrument) {
            console.warn(`⚠️ Instrument ${this.currentInstrument} failed to load`);
            this.isPlaying = false;
            return;
        }

        try {
            const playingNote = instrument.play(note, this.audioContext.currentTime, { duration });
            this.currentlyPlaying.push(playingNote);
            console.log(`🎵 Playing ${note} on ${this.currentInstrument}`);

            setTimeout(() => {
                const index = this.currentlyPlaying.indexOf(playingNote);
                if (index > -1) this.currentlyPlaying.splice(index, 1);
                if (this.currentlyPlaying.length === 0) {
                    this.isPlaying = false;
                }
            }, duration * 1000);
        } catch (error) {
            console.error('❌ Error playing note:', error);
            this.isPlaying = false;
        }
    }

    stopAll() {
        this.currentlyPlaying.forEach(note => {
            if (note && note.stop) {
                try {
                    note.stop();
                } catch (e) {
                    // Ignore errors
                }
            }
        });
        this.currentlyPlaying = [];
        this.isPlaying = false;
    }

    async playChord(notes, duration = 1) {
        if (!this.isInitialized) return;

        const instrument = this.instruments[this.currentInstrument];
        if (!instrument) {
            await this.loadInstrument(this.currentInstrument);
            return this.playChord(notes, duration);
        }

        try {
            notes.forEach(note => {
                instrument.play(note, this.audioContext.currentTime, { duration });
            });
            console.log(`🎵 Playing chord on ${this.currentInstrument}`);
        } catch (error) {
            console.error('❌ Error playing chord:', error);
        }
    }
}

// Global instance
window.soundfontAudioEngine = new SoundfontAudioEngine();

// Auto-initialize on first user interaction
let autoInitAttempted = false;
document.addEventListener('click', async () => {
    if (!autoInitAttempted) {
        autoInitAttempted = true;
        await window.soundfontAudioEngine.init();
    }
}, { once: true });

console.log('🎵 Soundfont Audio Engine loaded. Click anywhere to initialize.');
