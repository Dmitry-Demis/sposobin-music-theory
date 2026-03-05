/* ============================================
   NotationPlayer — ABC Notation Player Engine
   Wraps ABCjs for music theory education.

   Features:
   - Green highlighting of active notes during playback
   - Moving blue cursor line over the staff
   - Russian + Latin note labels below notation
   - Play/Stop button control

   Usage:
     NotationPlayer.render('container-id', abcString, {
       showLabels: true,
       responsive: 'resize',
       tempo: 120
     });

   Requires: ABCjs 6.x loaded via CDN (window.ABCJS)
   ============================================ */

(function () {
    'use strict';

    // ── Note name mappings ──────────────────────────────────────────

    var NOTE_NAMES_RU = {
        'C': 'До', 'D': 'Ре', 'E': 'Ми', 'F': 'Фа',
        'G': 'Соль', 'A': 'Ля', 'B': 'Си'
    };

    var ACCIDENTAL_RU = {
        '#': '-диез',
        'b': '-бемоль',
        '##': '-дубль-диез',
        'bb': '-дубль-бемоль'
    };

    // Unique instance counter for generating IDs
    var instanceCounter = 0;

    // ── Helpers ─────────────────────────────────────────────────────

    /**
     * Parse a note letter + accidental from an ABC pitch string.
     * Accepts forms like "C", "C#", "Db", "^C", "_D", "^^C", "__D", etc.
     * Returns { letter: 'C', accidental: '#', latin: 'C#', russian: 'До-диез' }
     * or null if unparseable.
     */
    function parseNoteName(abcPitch) {
        if (!abcPitch || typeof abcPitch !== 'string') return null;

        var cleaned = abcPitch.replace(/[,'\d]/g, '').trim();
        if (!cleaned) return null;

        var letter = null;
        var accidental = '';

        // ABCjs internal format: ^C (sharp), _D (flat), ^^C (double sharp), __D (double flat)
        if (/^\^{1,2}/.test(cleaned)) {
            var caretCount = cleaned.match(/^\^+/)[0].length;
            accidental = caretCount === 2 ? '##' : '#';
            letter = cleaned.replace(/^\^+/, '').charAt(0).toUpperCase();
        } else if (/^_{1,2}/.test(cleaned)) {
            var underCount = cleaned.match(/^_+/)[0].length;
            accidental = underCount === 2 ? 'bb' : 'b';
            letter = cleaned.replace(/^_+/, '').charAt(0).toUpperCase();
        } else if (/^=/.test(cleaned)) {
            // Natural sign
            letter = cleaned.replace(/^=/, '').charAt(0).toUpperCase();
            accidental = '';
        } else {
            // Plain letter or letter + accidental suffix
            letter = cleaned.charAt(0).toUpperCase();
            var rest = cleaned.substring(1).toLowerCase();
            if (rest === '#' || rest === 'sharp') accidental = '#';
            else if (rest === 'b' || rest === 'flat') accidental = 'b';
            else if (rest === '##' || rest === 'x') accidental = '##';
            else if (rest === 'bb') accidental = 'bb';
        }

        if (!letter || !NOTE_NAMES_RU[letter]) return null;

        var latin = letter + (accidental || '');
        var russian = NOTE_NAMES_RU[letter] + (ACCIDENTAL_RU[accidental] || '');

        return { letter: letter, accidental: accidental, latin: latin, russian: russian };
    }

    /**
     * Extract an ordered list of note names from an ABC string.
     * This is a best-effort parser that pulls pitch letters from the
     * melody portion (after the header lines).
     */
    function extractNotesFromAbc(abcString) {
        if (!abcString) return [];

        // Strip header lines (lines starting with a letter followed by colon)
        var lines = abcString.split('\n');
        var melodyLines = [];
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line) continue;
            // Header lines: X:, T:, M:, K:, L:, Q:, etc.
            if (/^[A-Za-z]:/.test(line) && line.charAt(1) === ':') continue;
            melodyLines.push(line);
        }
        var melody = melodyLines.join(' ');

        // Extract note tokens: optional accidentals (^, _, =) then a letter A-Ga-g
        // followed by optional octave markers (, ')
        var noteRegex = /(\^{1,2}|_{1,2}|=)?([A-Ga-g])[,']*(\d*)/g;
        var notes = [];
        var match;
        while ((match = noteRegex.exec(melody)) !== null) {
            var prefix = match[1] || '';
            var noteLetter = match[2];

            // Skip bar lines, decorations, etc. — filter to valid note letters
            var upperLetter = noteLetter.toUpperCase();
            if (!NOTE_NAMES_RU[upperLetter]) continue;

            // Convert prefix to accidental for parseNoteName
            var accidentalStr = '';
            if (prefix === '^') accidentalStr = '#';
            else if (prefix === '^^') accidentalStr = '##';
            else if (prefix === '_') accidentalStr = 'b';
            else if (prefix === '__') accidentalStr = 'bb';

            var parsed = parseNoteName(upperLetter + accidentalStr);
            if (parsed) {
                notes.push(parsed);
            }
        }
        return notes;
    }

    // ── CursorControl for ABCjs synth ───────────────────────────────

    /**
     * CursorControl implements the event listener interface that
     * ABCJS.synth.SynthController expects. It handles:
     * - Drawing/moving a vertical cursor line
     * - Highlighting active notes in green
     */
    function CursorControl(renderDiv) {
        this.renderDiv = renderDiv;
        this.cursor = null;
        this.previousSelection = [];
    }

    CursorControl.prototype.onStart = function () {
        // Create cursor line if not exists
        var svg = this.renderDiv.querySelector('svg');
        if (!svg) return;

        this.cursor = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        this.cursor.setAttribute('class', 'abcjs-cursor');
        this.cursor.setAttribute('x1', '0');
        this.cursor.setAttribute('x2', '0');
        this.cursor.setAttribute('y1', '0');
        this.cursor.setAttribute('y2', '0');
        this.cursor.style.stroke = '#58a6ff';
        this.cursor.style.strokeWidth = '2';
        this.cursor.style.opacity = '0.8';
        svg.appendChild(this.cursor);
    };

    CursorControl.prototype.onBeat = function (beatInfo) {
        // beatInfo may contain position info, but we mainly use onEvent
    };

    CursorControl.prototype.onEvent = function (event) {
        // Clear previous highlighting
        this._clearHighlights();

        if (!event || !event.elements) return;

        // event.elements is an array of arrays of DOM elements
        for (var i = 0; i < event.elements.length; i++) {
            var voiceElements = event.elements[i];
            if (!voiceElements) continue;
            for (var j = 0; j < voiceElements.length; j++) {
                var el = voiceElements[j];
                if (!el) continue;
                this._highlightElement(el);
            }
        }

        // Move cursor to the position of the current event
        if (event.left !== undefined && event.left !== null) {
            this._moveCursor(event);
        }
    };

    CursorControl.prototype.onFinished = function () {
        this._clearHighlights();
        this._removeCursor();
    };

    CursorControl.prototype._highlightElement = function (element) {
        // ABCjs wraps note elements; we need to color all child paths/circles
        if (!element) return;

        var targets = [];

        // element itself might be an SVG group or element
        if (element.querySelectorAll) {
            var paths = element.querySelectorAll('path, circle, ellipse, line, rect');
            for (var k = 0; k < paths.length; k++) {
                targets.push(paths[k]);
            }
        }
        // Also target the element directly if it is an SVG shape
        if (element.tagName && /^(path|circle|ellipse|line|rect)$/i.test(element.tagName)) {
            targets.push(element);
        }

        for (var t = 0; t < targets.length; t++) {
            var node = targets[t];
            // Save original styles for restoration
            node.setAttribute('data-np-orig-fill', node.getAttribute('fill') || '');
            node.setAttribute('data-np-orig-stroke', node.getAttribute('stroke') || '');
            node.style.fill = '#3fb950';
            node.style.stroke = '#3fb950';
            this.previousSelection.push(node);
        }
    };

    CursorControl.prototype._clearHighlights = function () {
        for (var i = 0; i < this.previousSelection.length; i++) {
            var node = this.previousSelection[i];
            var origFill = node.getAttribute('data-np-orig-fill');
            var origStroke = node.getAttribute('data-np-orig-stroke');
            node.style.fill = origFill || '';
            node.style.stroke = origStroke || '';
            node.removeAttribute('data-np-orig-fill');
            node.removeAttribute('data-np-orig-stroke');
        }
        this.previousSelection = [];
    };

    CursorControl.prototype._moveCursor = function (event) {
        if (!this.cursor) return;

        var svg = this.renderDiv.querySelector('svg');
        if (!svg) return;

        var x = event.left || 0;
        var top = event.top || 0;
        var height = event.height || 50;

        this.cursor.setAttribute('x1', x);
        this.cursor.setAttribute('x2', x);
        this.cursor.setAttribute('y1', top);
        this.cursor.setAttribute('y2', top + height);
        this.cursor.style.display = '';
    };

    CursorControl.prototype._removeCursor = function () {
        if (this.cursor && this.cursor.parentNode) {
            this.cursor.parentNode.removeChild(this.cursor);
        }
        this.cursor = null;
    };

    // ── Main render function ────────────────────────────────────────

    /**
     * Render an ABC notation block with playback controls.
     *
     * @param {string} containerId  - ID of the container element
     * @param {string} abcString    - ABC notation string
     * @param {Object} [options]    - Configuration options
     * @param {boolean} [options.showLabels=true]   - Show note name labels
     * @param {string}  [options.responsive='resize'] - ABCjs responsive mode
     * @param {number}  [options.tempo]             - Playback tempo (QPM)
     * @param {string}  [options.title]             - Optional title above notation
     */
    function render(containerId, abcString, options) {
        if (!containerId || !abcString) {
            console.error('[NotationPlayer] containerId and abcString are required.');
            return null;
        }

        var opts = options || {};
        var showLabels = opts.showLabels !== false;
        var responsive = opts.responsive || 'resize';
        var tempo = opts.tempo || null;
        var title = opts.title || null;

        var container = document.getElementById(containerId);
        if (!container) {
            console.error('[NotationPlayer] Container element not found: #' + containerId);
            return null;
        }

        // Generate unique IDs for sub-elements
        instanceCounter++;
        var uid = 'np-' + instanceCounter;
        var renderId = uid + '-render';
        var controlsId = uid + '-controls';
        var labelsId = uid + '-labels';

        // Build DOM structure
        container.classList.add('notation-block');
        container.innerHTML = '';

        // Optional title
        if (title) {
            var titleEl = document.createElement('div');
            titleEl.className = 'notation-title';
            titleEl.innerHTML = '<span class="icon">\u266B</span> ' + escapeHtml(title);
            container.appendChild(titleEl);
        }

        // Notation render area (white background)
        var renderDiv = document.createElement('div');
        renderDiv.className = 'notation-render';
        renderDiv.id = renderId;
        container.appendChild(renderDiv);

        // Note labels container
        var labelsDiv = null;
        if (showLabels) {
            labelsDiv = document.createElement('div');
            labelsDiv.className = 'note-labels-container';
            labelsDiv.id = labelsId;
            container.appendChild(labelsDiv);
        }

        // Controls
        var controlsDiv = document.createElement('div');
        controlsDiv.className = 'notation-controls';
        controlsDiv.id = controlsId;

        var playBtn = document.createElement('button');
        playBtn.className = 'btn-play';
        playBtn.type = 'button';
        playBtn.innerHTML = '\u25B6 \u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0441\u0442\u0438';
        playBtn.setAttribute('aria-label', '\u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0441\u0442\u0438 \u043D\u043E\u0442\u0430\u0446\u0438\u044E');
        controlsDiv.appendChild(playBtn);

        container.appendChild(controlsDiv);

        // State object for this instance
        var state = {
            container: container,
            renderDiv: renderDiv,
            labelsDiv: labelsDiv,
            playBtn: playBtn,
            abcString: abcString,
            tempo: tempo,
            responsive: responsive,
            showLabels: showLabels,
            visualObj: null,
            synthControl: null,
            cursorControl: null,
            isPlaying: false,
            isInitialized: false
        };

        // Attempt rendering (with ABCJS availability check)
        _whenAbcjsReady(function () {
            _doRender(state);
        });

        return {
            /** Re-render with new ABC string */
            update: function (newAbcString, newOptions) {
                state.abcString = newAbcString || state.abcString;
                if (newOptions) {
                    if (newOptions.tempo !== undefined) state.tempo = newOptions.tempo;
                    if (newOptions.showLabels !== undefined) state.showLabels = newOptions.showLabels;
                }
                _stopPlayback(state);
                _whenAbcjsReady(function () {
                    _doRender(state);
                });
            },
            /** Programmatic play */
            play: function () {
                if (!state.isPlaying) {
                    _startPlayback(state);
                }
            },
            /** Programmatic stop */
            stop: function () {
                _stopPlayback(state);
            },
            /** Destroy instance and clean up */
            destroy: function () {
                _stopPlayback(state);
                container.innerHTML = '';
                container.classList.remove('notation-block');
            }
        };
    }

    // ── Internal: rendering ─────────────────────────────────────────

    function _doRender(state) {
        if (typeof ABCJS === 'undefined') {
            console.error('[NotationPlayer] ABCJS is not available.');
            state.renderDiv.innerHTML = '<p style="color:#f85149;padding:1em;">ABCjs \u043D\u0435 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 CDN.</p>';
            return;
        }

        // Render the notation
        try {
            var renderOptions = {
                responsive: state.responsive,
                add_classes: true,
                staffwidth: undefined // let responsive handle it
            };

            var visualObjs = ABCJS.renderAbc(state.renderDiv.id, state.abcString, renderOptions);
            state.visualObj = visualObjs && visualObjs[0] ? visualObjs[0] : null;
        } catch (err) {
            console.error('[NotationPlayer] Render error:', err);
            state.renderDiv.innerHTML = '<p style="color:#f85149;padding:1em;">\u041E\u0448\u0438\u0431\u043A\u0430 \u0440\u0435\u043D\u0434\u0435\u0440\u0438\u043D\u0433\u0430 \u043D\u043E\u0442\u0430\u0446\u0438\u0438.</p>';
            return;
        }

        // Build note labels
        if (state.showLabels && state.labelsDiv) {
            _buildNoteLabels(state);
        }

        // Wire up play/stop button
        state.playBtn.onclick = function () {
            if (state.isPlaying) {
                _stopPlayback(state);
            } else {
                _startPlayback(state);
            }
        };

        state.isInitialized = true;
    }

    // ── Internal: note labels ───────────────────────────────────────

    function _buildNoteLabels(state) {
        var labelsDiv = state.labelsDiv;
        labelsDiv.innerHTML = '';

        var notes = extractNotesFromAbc(state.abcString);
        if (notes.length === 0) {
            labelsDiv.style.display = 'none';
            return;
        }

        labelsDiv.style.display = '';
        for (var i = 0; i < notes.length; i++) {
            var note = notes[i];
            var labelEl = document.createElement('span');
            labelEl.className = 'note-label';

            var ruSpan = document.createElement('span');
            ruSpan.className = 'ru';
            ruSpan.textContent = note.russian;

            var latSpan = document.createElement('span');
            latSpan.className = 'lat';
            latSpan.textContent = note.latin;

            labelEl.appendChild(ruSpan);
            labelEl.appendChild(latSpan);
            labelsDiv.appendChild(labelEl);
        }
    }

    // ── Internal: playback ──────────────────────────────────────────

    function _startPlayback(state) {
        if (!state.visualObj) {
            console.warn('[NotationPlayer] No visual object available for playback.');
            return;
        }

        if (typeof ABCJS === 'undefined' || !ABCJS.synth) {
            console.error('[NotationPlayer] ABCJS synth module is not available.');
            return;
        }

        // AudioContext may require user gesture
        if (ABCJS.synth.supportsAudio()) {
            _initSynthAndPlay(state);
        } else {
            console.warn('[NotationPlayer] Audio is not supported in this browser.');
        }
    }

    function _initSynthAndPlay(state) {
        // Create cursor control for this instance
        state.cursorControl = new CursorControl(state.renderDiv);

        // Create SynthController if not exists or create fresh
        if (state.synthControl) {
            try {
                state.synthControl.destroy();
            } catch (e) {
                // ignore
            }
        }

        state.synthControl = new ABCJS.synth.SynthController();

        // We do not use a built-in ABCjs control widget; we drive it manually.
        // SynthController needs a target element for its internal state but
        // we handle UI ourselves. Create a hidden dummy target.
        var dummyTarget = document.createElement('div');
        dummyTarget.style.display = 'none';
        state.container.appendChild(dummyTarget);

        try {
            state.synthControl.load(dummyTarget, state.cursorControl, {
                displayRestart: false,
                displayPlay: false,
                displayProgress: false,
                displayWarp: false
            });
        } catch (err) {
            console.error('[NotationPlayer] SynthController.load failed:', err);
            _cleanupDummy(dummyTarget);
            return;
        }

        // Build synth buffer
        var midiBuffer = new ABCJS.synth.CreateSynth();
        var audioContext = ABCJS.synth.activeAudioContext();

        var synthOptions = {};
        if (state.tempo) {
            synthOptions.qpm = state.tempo;
        }

        midiBuffer.init({
            visualObj: state.visualObj,
            audioContext: audioContext,
            millisecondsPerMeasure: state.tempo ? undefined : undefined,
            options: synthOptions
        }).then(function () {
            return state.synthControl.setTune(state.visualObj, false, synthOptions);
        }).then(function () {
            // Update UI state
            state.isPlaying = true;
            state.playBtn.classList.add('playing');
            state.playBtn.innerHTML = '\u25A0 \u0421\u0442\u043E\u043F';
            state.playBtn.setAttribute('aria-label', '\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435');

            state.synthControl.play();

            // Listen for playback end
            _pollPlaybackEnd(state, dummyTarget);
        }).catch(function (err) {
            console.error('[NotationPlayer] Synth initialization failed:', err);
            _cleanupDummy(dummyTarget);
        });
    }

    /**
     * Poll for playback completion since ABCjs SynthController
     * does not always fire a clean "finished" callback in all versions.
     */
    function _pollPlaybackEnd(state, dummyTarget) {
        var pollInterval = setInterval(function () {
            if (!state.isPlaying) {
                clearInterval(pollInterval);
                _cleanupDummy(dummyTarget);
                return;
            }

            // Check if synth controller status indicates completion
            try {
                var status = state.synthControl.getStatus();
                if (!status || status === 'done' || status === 'not-loaded') {
                    clearInterval(pollInterval);
                    _resetPlaybackUI(state);
                    _cleanupDummy(dummyTarget);
                }
            } catch (e) {
                // getStatus may not exist in all ABCjs versions; use timer fallback
            }
        }, 300);

        // Safety timeout: stop polling after 5 minutes max
        setTimeout(function () {
            clearInterval(pollInterval);
        }, 300000);
    }

    function _stopPlayback(state) {
        if (state.synthControl) {
            try {
                state.synthControl.pause();
            } catch (e) {
                // ignore
            }
            try {
                state.synthControl.restart();
            } catch (e) {
                // ignore
            }
        }

        // Clear cursor and highlights
        if (state.cursorControl) {
            state.cursorControl.onFinished();
            state.cursorControl = null;
        }

        _resetPlaybackUI(state);
    }

    function _resetPlaybackUI(state) {
        state.isPlaying = false;
        state.playBtn.classList.remove('playing');
        state.playBtn.innerHTML = '\u25B6 \u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0441\u0442\u0438';
        state.playBtn.setAttribute('aria-label', '\u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0441\u0442\u0438 \u043D\u043E\u0442\u0430\u0446\u0438\u044E');
    }

    function _cleanupDummy(el) {
        if (el && el.parentNode) {
            el.parentNode.removeChild(el);
        }
    }

    // ── Internal: ABCJS readiness ───────────────────────────────────

    /**
     * Wait for window.ABCJS to become available, then invoke callback.
     * Polls every 100ms up to 15 seconds, then gives up with an error.
     */
    function _whenAbcjsReady(callback) {
        if (typeof ABCJS !== 'undefined') {
            callback();
            return;
        }

        var attempts = 0;
        var maxAttempts = 150; // 15 seconds
        var timer = setInterval(function () {
            attempts++;
            if (typeof ABCJS !== 'undefined') {
                clearInterval(timer);
                callback();
            } else if (attempts >= maxAttempts) {
                clearInterval(timer);
                console.error(
                    '[NotationPlayer] ABCjs did not load within 15 seconds. ' +
                    'Ensure the ABCjs CDN script is included before this file.'
                );
            }
        }, 100);
    }

    // ── Utility ─────────────────────────────────────────────────────

    function escapeHtml(str) {
        var div = document.createElement('div');
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
    }

    // ── Public API ──────────────────────────────────────────────────

    window.NotationPlayer = {
        /**
         * Render an ABC notation block inside a container element.
         *
         * @param {string} containerId  - ID of the target container element
         * @param {string} abcString    - ABC notation string
         * @param {Object} [options]    - Optional configuration
         * @param {boolean} [options.showLabels=true]     - Show Russian+Latin note labels
         * @param {string}  [options.responsive='resize'] - ABCjs responsive mode
         * @param {number}  [options.tempo]               - Playback tempo (quarter notes per minute)
         * @param {string}  [options.title]               - Optional title displayed above the notation
         * @returns {Object|null} Instance with update(), play(), stop(), destroy() methods
         */
        render: render,

        /**
         * Parse a note name to get Russian and Latin representations.
         *
         * @param {string} noteName - e.g. "C#", "Db", "^F", "_B"
         * @returns {Object|null} { letter, accidental, latin, russian } or null
         */
        parseNote: parseNoteName,

        /**
         * Extract note names from an ABC string.
         *
         * @param {string} abcString - ABC notation
         * @returns {Array} Array of { letter, accidental, latin, russian }
         */
        extractNotes: extractNotesFromAbc
    };

})();
