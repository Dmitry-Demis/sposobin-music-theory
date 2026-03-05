# MiniPiano - Модуль интерактивного пианино

## Описание

MiniPiano — это легковесный модуль для создания интерактивной клавиатуры фортепиано на веб-странице. Использует Web Audio API для генерации звука и поддерживает как мышь/тач, так и клавиатуру компьютера.

## Использование

### Базовое использование

```javascript
MiniPiano.create('piano-container-id', {
    startNote: 'C3',
    endNote: 'C6',
    showLabels: true,
    labelType: 'both'
});
```

### Параметры

- `startNote` (string) - Начальная нота диапазона (например, 'C3')
- `endNote` (string) - Конечная нота диапазона (например, 'C6')
- `showLabels` (boolean) - Показывать ли подписи на клавишах (по умолчанию: true)
- `labelType` (string) - Тип подписей:
  - `'russian'` - только русские названия (До, Ре, Ми...)
  - `'latin'` - только латинские названия (C4, D4, E4...)
  - `'both'` - оба варианта (по умолчанию)
- `highlightNotes` (array) - Массив нот для подсветки (например, ['C4', 'E4', 'G4'])
- `onNotePlay` (function) - Callback-функция, вызываемая при нажатии на ноту

### Методы экземпляра

```javascript
const piano = MiniPiano.create('container-id', options);

// Воспроизвести ноту программно
piano.play('C4');

// Подсветить ноты
piano.highlight(['C4', 'E4', 'G4'], true);

// Убрать подсветку
piano.highlight(['C4', 'E4', 'G4'], false);

// Очистить всю подсветку
piano.clearHighlight();

// Установить октаву для клавиатуры (z-m)
piano.setKeyboardOctave(4);

// Удалить пианино
piano.destroy();
```

### Управление с клавиатуры

Клавиши компьютера `z, x, c, v, b, n, m` соответствуют нотам `C, D, E, F, G, A, B` текущей октавы.

## Интеграция с Soundfont

Для использования реальных звуков инструментов вместо синтезированных, можно интегрировать с `soundfont-audio-engine.js`:

```javascript
const piano = MiniPiano.create('container-id', {
    startNote: 'C3',
    endNote: 'C6',
    onNotePlay: async function(note) {
        await window.soundfontAudioEngine.init();
        await window.soundfontAudioEngine.setInstrument('piano');
        window.soundfontAudioEngine.playNote(note, 0.5);
    }
});
```

## Стили

Модуль использует следующие CSS классы:

- `.piano-container` - контейнер пианино
- `.piano-keyboard` - клавиатура
- `.piano-key` - базовый класс клавиши
- `.piano-key--white` - белая клавиша
- `.piano-key--black` - чёрная клавиша
- `.piano-key__label` - подпись на клавише
- `.pressed` - класс для нажатой клавиши
- `.active` - класс для подсвеченной клавиши

## Примеры использования

### Пример 1: Простое пианино

```html
<div id="my-piano"></div>

<script>
    MiniPiano.create('my-piano', {
        startNote: 'C4',
        endNote: 'B5'
    });
</script>
```

### Пример 2: Пианино с подсветкой аккорда

```html
<div id="chord-piano"></div>

<script>
    const piano = MiniPiano.create('chord-piano', {
        startNote: 'C3',
        endNote: 'C6',
        highlightNotes: ['C4', 'E4', 'G4'] // До мажор
    });
</script>
```

### Пример 3: Пианино с callback

```html
<div id="interactive-piano"></div>
<div id="note-display"></div>

<script>
    MiniPiano.create('interactive-piano', {
        startNote: 'C3',
        endNote: 'C6',
        onNotePlay: function(note) {
            document.getElementById('note-display').textContent = 
                'Сыграна нота: ' + note;
        }
    });
</script>
```

## Технические детали

- **Звуковой движок**: Web Audio API
- **Тип осциллятора**: Triangle wave (основной) + Sine wave (обертон)
- **ADSR огибающая**: 
  - Attack: 5ms
  - Decay: 150ms
  - Sustain: 40% от пиковой громкости
  - Release: 600ms
- **Частота настройки**: A4 = 440 Hz (равномерная темперация)

## Совместимость

- Современные браузеры с поддержкой Web Audio API
- Chrome 34+
- Firefox 25+
- Safari 14.1+
- Edge 79+

## Зависимости

Нет внешних зависимостей. Модуль написан на чистом JavaScript (ES5).
