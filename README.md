# Бонарівка 1460 — V4
Статичний атлас на основі V3. Leaflet і sql.js локальні; React та npm не потрібні.

## Запуск
У корені: `python3 -m http.server 8000`, потім http://localhost:8000/. Не відкривайте index.html через file://: fetch і WASM потребують HTTP.

## GitHub Pages
Завантажте весь вміст архіву в корінь репозиторію (включно з .nojekyll). Settings → Pages → Deploy from a branch → main / root. Усі локальні шляхи відносні.

## Структура
- index.html — розмітка карти; about.html — авторська сторінка.
- css/atlas.css — оригінальні стилі; header.css — навігація; pages.css — інформаційна сторінка.
- js/app.js — логіка карти, фільтрів та SQLite (залишена одним модулем, щоб не порушити порядок ініціалізації).
- data/ — SQLite, кадастрові дані houses.json, резервна вибірка snapshot.json, індекси зображень і SQL-запити.
- assets/ — кадастрові тайли, фрагменти метрик, мінікарта, шрифти.
- vendor/ — Leaflet, sql.js, WASM.

## Перевірка
`node --check js/app.js`. Для браузерного smoke-тесту: `pip install playwright`, `playwright install chromium`, запустіть HTTP-сервер, потім `python tests/smoke.py`. У середовищі створення Chromium заблокував навігацію (ERR_BLOCKED_BY_ADMINISTRATOR), тому тест не завершено. SQLite integrity_check = ok; файл ідентичний вихідному; кількість рядків усіх дев'яти SQL-вибірок збігається з JSON.

## Перед публікацією
SQLite та JSON доступні відвідувачам, навіть без кнопки завантаження. Перевірте дослідницькі примітки, research_links та права на архівні скани. Кнопка підтримки веде безпосередньо на надану банку Monobank. Платіж не тестувався.
