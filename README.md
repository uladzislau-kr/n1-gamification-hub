# Email Gamification Generator (Customer.io)

Внутренний генератор анимированных GIF и портабельного Email HTML (Gmail Web/iOS + Apple Mail).
Хостится на GitHub Pages и встроен в Google Sites через Embed by URL.

## Структура файлов
- `index.html` — интерфейс, стили, подключение вкладок.
- `core.js` — GIF-кодировщик, цвета, обёртки под iframe Google Sites (не трогать).
- `presets.js` — бренды, цвета и постоянные CDN-ссылки Customer.io.
- `tab-border.js` — вкладка 1: рамка блока бонуса и шапка промокода.
- `tab-progress.js` — вкладка 2: прогресс-бар миссий.

## Какой файл прикреплять в Gemini Gem
- Правка рамки / промокода → `tab-border.js`
- Правка прогресс-бара → `tab-progress.js`
- Новый бренд / CDN-ссылки → `presets.js` (можно править прямо в GitHub)
- Новая вкладка → прикрепить `tab-progress.js` как образец → создать `tab-<name>.js` и добавить 1 строку `import` в `index.html`
- Дизайн самого генератора → `index.html`