// Note Highlighter - Подсветка играющих нот и подписи внутри головок
// Как в MuseScore - подписи внутри нотных головок

class NoteHighlighter {
    constructor() {
        this.currentlyPlaying = null;
        this.noteLabels = {
            'C': 'до', 'D': 'ре', 'E': 'ми', 'F': 'фа',
            'G': 'соль', 'A': 'ля', 'B': 'си', 'H': 'си'
        };
    }

    // Добавить подписи внутри нотных головок
    addNoteLabels(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;

        // Ждём пока ABC.js отрендерит ноты
        setTimeout(() => {
            const svg = container.querySelector('svg');
            if (!svg) return;

            // Находим все нотные головки
            const noteHeads = svg.querySelectorAll('.abcjs-note');
            
            noteHeads.forEach((noteHead, index) => {
                // Получаем позицию нотной головки
                const bbox = noteHead.getBoundingClientRect();
                const svgBbox = svg.getBoundingClientRect();
                
                // Относительные координаты
                const x = bbox.left - svgBbox.left + bbox.width / 2;
                const y = bbox.top - svgBbox.top + bbox.height / 2;

                // Создаём текст подписи
                const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                text.setAttribute('x', x);
                text.setAttribute('y', y + 4); // Смещение для центрирования
                text.setAttribute('text-anchor', 'middle');
                text.setAttribute('fill', 'white');
                text.setAttribute('font-size', '10');
                text.setAttribute('font-weight', 'bold');
                text.setAttribute('class', 'note-label');
                text.style.pointerEvents = 'none';
                text.style.textShadow = '0 0 3px rgba(0,0,0,0.8)';
                
                // Определяем название ноты (упрощённо)
                const noteIndex = index % 7;
                const noteNames = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
                const noteName = noteNames[noteIndex];
                text.textContent = this.noteLabels[noteName];
                
                svg.appendChild(text);
            });
        }, 100);
    }

    // Подсветить играющую ноту
    highlightNote(containerId, noteIndex, duration = 500) {
        const container = document.getElementById(containerId);
        if (!container) return;

        const svg = container.querySelector('svg');
        if (!svg) return;

        // Убираем предыдущую подсветку
        this.clearHighlight(containerId);

        // Находим нотную головку
        const noteHeads = svg.querySelectorAll('.abcjs-note');
        if (noteIndex >= noteHeads.length) return;

        const noteHead = noteHeads[noteIndex];
        
        // Создаём круг подсветки
        const bbox = noteHead.getBBox();
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', bbox.x + bbox.width / 2);
        circle.setAttribute('cy', bbox.y + bbox.height / 2);
        circle.setAttribute('r', bbox.width * 0.8);
        circle.setAttribute('fill', 'rgba(0, 255, 136, 0.4)');
        circle.setAttribute('stroke', '#00ff88');
        circle.setAttribute('stroke-width', '2');
        circle.setAttribute('class', 'note-highlight');
        
        // Анимация появления
        circle.style.opacity = '0';
        circle.style.transition = 'opacity 0.2s ease';
        
        svg.insertBefore(circle, noteHead);
        
        // Показываем
        setTimeout(() => {
            circle.style.opacity = '1';
        }, 10);

        // Убираем через duration
        this.currentlyPlaying = setTimeout(() => {
            circle.style.opacity = '0';
            setTimeout(() => {
                if (circle.parentNode) {
                    circle.parentNode.removeChild(circle);
                }
            }, 200);
        }, duration);
    }

    // Очистить все подсветки
    clearHighlight(containerId) {
        if (this.currentlyPlaying) {
            clearTimeout(this.currentlyPlaying);
            this.currentlyPlaying = null;
        }

        const container = document.getElementById(containerId);
        if (!container) return;

        const svg = container.querySelector('svg');
        if (!svg) return;

        const highlights = svg.querySelectorAll('.note-highlight');
        highlights.forEach(h => {
            h.style.opacity = '0';
            setTimeout(() => {
                if (h.parentNode) {
                    h.parentNode.removeChild(h);
                }
            }, 200);
        });
    }

    // Воспроизвести последовательность с подсветкой
    async playSequenceWithHighlight(containerId, notes, noteDuration = 500) {
        for (let i = 0; i < notes.length; i++) {
            this.highlightNote(containerId, i, noteDuration);
            
            // Воспроизводим ноту
            if (window.soundfontAudioEngine) {
                await window.soundfontAudioEngine.playNote(notes[i], noteDuration / 1000);
            }
            
            // Ждём перед следующей нотой
            await new Promise(resolve => setTimeout(resolve, noteDuration));
        }
    }
}

// Глобальный экземпляр
window.noteHighlighter = new NoteHighlighter();

// Функция для быстрого использования
function addNoteLabelsToABC(containerId) {
    window.noteHighlighter.addNoteLabels(containerId);
}

function playWithHighlight(containerId, notes, duration = 500) {
    window.noteHighlighter.playSequenceWithHighlight(containerId, notes, duration);
}
