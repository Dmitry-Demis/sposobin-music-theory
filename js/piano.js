/**
 * MiniPiano - Interactive piano keyboard widget
 * Pure vanilla JS with Web Audio API
 *
 * Usage:
 *   MiniPiano.create('container-id', {
 *     startNote: 'C4',
 *     endNote: 'B5',
 *     showLabels: true,
 *     labelType: 'both',        // 'russian' | 'latin' | 'both'
 *     highlightNotes: ['C4', 'E4', 'G4'],
 *     onNotePlay: function(note) { console.log(note); }
 *   });
 */
var MiniPiano = (function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  var NOTE_NAMES_LATIN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  var RUSSIAN_MAP = {
    C: '\u0414\u043e',   // До
    D: '\u0420\u0435',   // Ре
    E: '\u041c\u0438',   // Ми
    F: '\u0424\u0430',   // Фа
    G: '\u0421\u043e\u043b\u044c', // Соль
    A: '\u041b\u044f',   // Ля
    B: '\u0421\u0438'    // Си
  };

  // White-key base names (no sharps/flats)
  var WHITE_NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

  // Keyboard-to-white-note mapping (one octave)
  var KEY_MAP = {
    z: 0, // C
    x: 1, // D
    c: 2, // E
    v: 3, // F
    b: 4, // G
    n: 5, // A
    m: 6  // B
  };

  // ADSR envelope defaults (seconds)
  var ENVELOPE = {
    attack: 0.005,
    decay: 0.15,
    sustainLevel: 0.4,
    release: 0.6
  };

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /**
   * Parse a note string like "C#4" into { name, octave, midi }.
   */
  function parseNote(noteStr) {
    var match = noteStr.match(/^([A-Ga-g]#?)(\d+)$/);
    if (!match) {
      throw new Error('Invalid note: ' + noteStr);
    }
    var name = match[1].toUpperCase();
    var octave = parseInt(match[2], 10);
    var semitone = NOTE_NAMES_LATIN.indexOf(name);
    if (semitone === -1) {
      throw new Error('Unknown note name: ' + name);
    }
    var midi = (octave + 1) * 12 + semitone;
    return { name: name, octave: octave, midi: midi };
  }

  /**
   * Build a note string from a MIDI number.
   */
  function midiToNote(midi) {
    var semitone = midi % 12;
    var octave = Math.floor(midi / 12) - 1;
    return NOTE_NAMES_LATIN[semitone] + octave;
  }

  /**
   * Equal temperament frequency from MIDI number.
   * f = 440 * 2^((n - 69) / 12)
   */
  function midiToFrequency(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Return true if a note name is a black key (contains #).
   */
  function isBlackKey(noteName) {
    return noteName.indexOf('#') !== -1;
  }

  /**
   * Return the base letter of a note (strip the sharp).
   */
  function baseLetter(noteName) {
    return noteName.charAt(0);
  }

  // ---------------------------------------------------------------------------
  // Audio Engine (Web Audio API)
  // ---------------------------------------------------------------------------

  var audioCtx = null;

  function ensureAudioContext() {
    if (!audioCtx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctor();
    }
    // Resume if suspended (autoplay policy)
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  /**
   * Play a note with a triangle oscillator and ADSR envelope.
   *
   * @param {number} midi  - MIDI note number
   * @param {number} [duration] - sustain time in seconds (default 0.5)
   */
  function playNote(midi, duration) {
    var ctx = ensureAudioContext();
    var freq = midiToFrequency(midi);
    var now = ctx.currentTime;
    duration = typeof duration === 'number' ? duration : 0.5;

    // Oscillator
    var osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    // Gain for ADSR envelope
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    // Attack
    gain.gain.linearRampToValueAtTime(0.6, now + ENVELOPE.attack);
    // Decay -> sustain
    gain.gain.linearRampToValueAtTime(
      0.6 * ENVELOPE.sustainLevel,
      now + ENVELOPE.attack + ENVELOPE.decay
    );
    // Hold sustain
    gain.gain.setValueAtTime(
      0.6 * ENVELOPE.sustainLevel,
      now + ENVELOPE.attack + ENVELOPE.decay + duration
    );
    // Release
    gain.gain.linearRampToValueAtTime(
      0,
      now + ENVELOPE.attack + ENVELOPE.decay + duration + ENVELOPE.release
    );

    // A subtle second oscillator one octave higher for brightness
    var osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    var gain2 = ctx.createGain();
    gain2.gain.setValueAtTime(0, now);
    gain2.gain.linearRampToValueAtTime(0.08, now + ENVELOPE.attack);
    gain2.gain.linearRampToValueAtTime(
      0.08 * ENVELOPE.sustainLevel,
      now + ENVELOPE.attack + ENVELOPE.decay
    );
    gain2.gain.setValueAtTime(
      0.08 * ENVELOPE.sustainLevel,
      now + ENVELOPE.attack + ENVELOPE.decay + duration
    );
    gain2.gain.linearRampToValueAtTime(
      0,
      now + ENVELOPE.attack + ENVELOPE.decay + duration + ENVELOPE.release
    );

    // Connect
    osc.connect(gain);
    osc2.connect(gain2);
    gain.connect(ctx.destination);
    gain2.connect(ctx.destination);

    // Start / stop
    var totalTime = ENVELOPE.attack + ENVELOPE.decay + duration + ENVELOPE.release + 0.05;
    osc.start(now);
    osc2.start(now);
    osc.stop(now + totalTime);
    osc2.stop(now + totalTime);
  }

  // ---------------------------------------------------------------------------
  // Keyboard Renderer
  // ---------------------------------------------------------------------------

  /**
   * Build the list of note objects between startNote and endNote (inclusive).
   */
  function buildNoteRange(startStr, endStr) {
    var start = parseNote(startStr);
    var end = parseNote(endStr);
    if (end.midi < start.midi) {
      throw new Error('endNote must be >= startNote');
    }
    var notes = [];
    for (var m = start.midi; m <= end.midi; m++) {
      var semitone = m % 12;
      var octave = Math.floor(m / 12) - 1;
      var name = NOTE_NAMES_LATIN[semitone];
      notes.push({
        midi: m,
        name: name,
        octave: octave,
        fullName: name + octave,
        isBlack: isBlackKey(name)
      });
    }
    return notes;
  }

  /**
   * Create the piano DOM inside the given container.
   *
   * @param {string} containerId
   * @param {Object} opts
   * @returns {Object} instance with helper methods
   */
  function createPiano(containerId, opts) {
    opts = opts || {};
    var startNote = opts.startNote || 'C4';
    var endNote = opts.endNote || 'B5';
    var showLabels = opts.showLabels !== false;
    var labelType = opts.labelType || 'both';
    var highlightNotes = opts.highlightNotes || [];
    var onNotePlay = typeof opts.onNotePlay === 'function' ? opts.onNotePlay : null;

    var container = document.getElementById(containerId);
    if (!container) {
      throw new Error('MiniPiano: container #' + containerId + ' not found');
    }

    var notes = buildNoteRange(startNote, endNote);

    // Build a set of highlighted note names for fast lookup
    var highlightSet = {};
    for (var h = 0; h < highlightNotes.length; h++) {
      highlightSet[highlightNotes[h]] = true;
    }

    // Determine the first octave for keyboard mapping
    var firstWhiteNote = null;
    for (var fw = 0; fw < notes.length; fw++) {
      if (!notes[fw].isBlack) {
        firstWhiteNote = notes[fw];
        break;
      }
    }
    var keyboardOctave = firstWhiteNote ? firstWhiteNote.octave : 4;

    // Wrapper
    var keyboard = document.createElement('div');
    keyboard.className = 'piano-keyboard';
    keyboard.setAttribute('tabindex', '0');
    keyboard.setAttribute('role', 'group');
    keyboard.setAttribute('aria-label', 'Piano keyboard');

    // We'll collect references to key elements by fullName for highlighting / keyboard
    var keyElements = {};

    // Separate white and black note data so we can position blacks over whites
    var whiteNotes = [];
    var blackNotes = [];

    for (var i = 0; i < notes.length; i++) {
      if (notes[i].isBlack) {
        blackNotes.push(notes[i]);
      } else {
        whiteNotes.push(notes[i]);
      }
    }

    var whiteKeyWidth = 100 / whiteNotes.length; // percentage

    // Render white keys
    for (var w = 0; w < whiteNotes.length; w++) {
      var wNote = whiteNotes[w];
      var wKey = document.createElement('div');
      wKey.className = 'piano-key piano-key--white';
      wKey.setAttribute('data-note', wNote.fullName);
      wKey.setAttribute('data-midi', wNote.midi);
      wKey.setAttribute('role', 'button');
      wKey.setAttribute('aria-label', wNote.fullName);
      wKey.style.width = whiteKeyWidth + '%';
      wKey.style.left = (w * whiteKeyWidth) + '%';

      if (highlightSet[wNote.fullName]) {
        wKey.classList.add('active');
      }

      // Label
      if (showLabels) {
        var label = document.createElement('span');
        label.className = 'piano-key__label';
        var letter = baseLetter(wNote.name);
        var russian = RUSSIAN_MAP[letter] || '';
        var latin = wNote.fullName;
        if (labelType === 'russian') {
          label.textContent = russian;
        } else if (labelType === 'latin') {
          label.textContent = latin;
        } else {
          // 'both'
          label.innerHTML = russian + '<br><small>' + latin + '</small>';
        }
        wKey.appendChild(label);
      }

      keyboard.appendChild(wKey);
      keyElements[wNote.fullName] = wKey;
    }

    // Render black keys — positioned relative to surrounding white keys
    // Black key sits between two white keys. We need to find its position.
    for (var bk = 0; bk < blackNotes.length; bk++) {
      var bNote = blackNotes[bk];

      // Find the index of the white key immediately before this black key
      // That is the white key whose midi is bNote.midi - 1
      var prevWhiteMidi = bNote.midi - 1;
      var prevWhiteIdx = -1;
      for (var pw = 0; pw < whiteNotes.length; pw++) {
        if (whiteNotes[pw].midi === prevWhiteMidi) {
          prevWhiteIdx = pw;
          break;
        }
      }
      if (prevWhiteIdx === -1) {
        // Edge case: black key at start with no preceding white key in range
        continue;
      }

      var bKey = document.createElement('div');
      bKey.className = 'piano-key piano-key--black';
      bKey.setAttribute('data-note', bNote.fullName);
      bKey.setAttribute('data-midi', bNote.midi);
      bKey.setAttribute('role', 'button');
      bKey.setAttribute('aria-label', bNote.fullName);

      // Position: centered over the boundary between prevWhiteIdx and prevWhiteIdx+1
      var blackWidth = whiteKeyWidth * 0.58;
      var leftPos = (prevWhiteIdx + 1) * whiteKeyWidth - blackWidth / 2;
      bKey.style.width = blackWidth + '%';
      bKey.style.left = leftPos + '%';

      if (highlightSet[bNote.fullName]) {
        bKey.classList.add('active');
      }

      keyboard.appendChild(bKey);
      keyElements[bNote.fullName] = bKey;
    }

    container.appendChild(keyboard);

    // ------------------------------------------------------------------
    // Event handling helpers
    // ------------------------------------------------------------------

    function triggerNote(noteFullName) {
      var el = keyElements[noteFullName];
      if (!el) return;
      var midi = parseInt(el.getAttribute('data-midi'), 10);
      playNote(midi);
      // Visual feedback
      el.classList.add('pressed');
      setTimeout(function () {
        el.classList.remove('pressed');
      }, 200);
      if (onNotePlay) {
        onNotePlay(noteFullName);
      }
    }

    // ------------------------------------------------------------------
    // Mouse events
    // ------------------------------------------------------------------

    keyboard.addEventListener('mousedown', function (e) {
      var key = e.target.closest('.piano-key');
      if (!key) return;
      e.preventDefault();
      triggerNote(key.getAttribute('data-note'));
    });

    // ------------------------------------------------------------------
    // Touch events (mobile support)
    // ------------------------------------------------------------------

    keyboard.addEventListener('touchstart', function (e) {
      var touch = e.changedTouches[0];
      var key = document.elementFromPoint(touch.clientX, touch.clientY);
      if (key) key = key.closest('.piano-key');
      if (!key) return;
      e.preventDefault();
      triggerNote(key.getAttribute('data-note'));
    }, { passive: false });

    keyboard.addEventListener('touchmove', function (e) {
      // Allow sliding across keys
      var touch = e.changedTouches[0];
      var key = document.elementFromPoint(touch.clientX, touch.clientY);
      if (key) key = key.closest('.piano-key');
      if (!key) return;
      var note = key.getAttribute('data-note');
      if (note && !key.classList.contains('pressed')) {
        e.preventDefault();
        triggerNote(note);
      }
    }, { passive: false });

    // ------------------------------------------------------------------
    // Keyboard events (z,x,c,v,b,n,m -> C,D,E,F,G,A,B of first octave)
    // ------------------------------------------------------------------

    var pressedKeys = {};

    keyboard.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (KEY_MAP.hasOwnProperty(k) && !pressedKeys[k]) {
        pressedKeys[k] = true;
        var idx = KEY_MAP[k];
        var noteName = WHITE_NOTES[idx] + keyboardOctave;
        triggerNote(noteName);
      }
    });

    keyboard.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (KEY_MAP.hasOwnProperty(k)) {
        delete pressedKeys[k];
      }
    });

    // Also listen on document so it works when keyboard has focus
    document.addEventListener('keydown', function (e) {
      // Only if no input/textarea is focused
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      var k = e.key.toLowerCase();
      if (KEY_MAP.hasOwnProperty(k) && !pressedKeys[k]) {
        pressedKeys[k] = true;
        var idx = KEY_MAP[k];
        var noteName = WHITE_NOTES[idx] + keyboardOctave;
        triggerNote(noteName);
      }
    });

    document.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (KEY_MAP.hasOwnProperty(k)) {
        delete pressedKeys[k];
      }
    });

    // ------------------------------------------------------------------
    // Public instance API
    // ------------------------------------------------------------------

    var instance = {
      /** The keyboard container DOM element */
      element: keyboard,

      /** Play a note programmatically by name, e.g. 'C4' */
      play: function (noteFullName) {
        triggerNote(noteFullName);
      },

      /**
       * Highlight (or un-highlight) specific notes.
       * @param {string[]} noteNames - e.g. ['C4','E4','G4']
       * @param {boolean} [on=true] - true to add .active, false to remove
       */
      highlight: function (noteNames, on) {
        var add = on !== false;
        for (var i = 0; i < noteNames.length; i++) {
          var el = keyElements[noteNames[i]];
          if (el) {
            if (add) {
              el.classList.add('active');
            } else {
              el.classList.remove('active');
            }
          }
        }
      },

      /** Clear all .active highlights */
      clearHighlight: function () {
        var allKeys = keyboard.querySelectorAll('.piano-key.active');
        for (var i = 0; i < allKeys.length; i++) {
          allKeys[i].classList.remove('active');
        }
      },

      /** Set the octave used for keyboard (z-m) input */
      setKeyboardOctave: function (oct) {
        keyboardOctave = oct;
      },

      /** Destroy the widget and remove DOM */
      destroy: function () {
        container.removeChild(keyboard);
      }
    };

    return instance;
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  return {
    create: createPiano,

    /**
     * Utility: convert a note name to its frequency.
     * @param {string} note - e.g. 'A4'
     * @returns {number} frequency in Hz
     */
    noteToFrequency: function (note) {
      return midiToFrequency(parseNote(note).midi);
    },

    /**
     * Utility: convert a note name to its MIDI number.
     * @param {string} note - e.g. 'C4'
     * @returns {number}
     */
    noteToMidi: function (note) {
      return parseNote(note).midi;
    },

    /**
     * Utility: get the Russian name for a note letter.
     * @param {string} letter - e.g. 'C'
     * @returns {string} e.g. 'До'
     */
    russianName: function (letter) {
      return RUSSIAN_MAP[letter.toUpperCase()] || '';
    }
  };
})();
