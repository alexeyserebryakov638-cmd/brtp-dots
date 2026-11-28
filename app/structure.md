# Структура проекта

## Слои

```
src/
├── engine/      чистая логика игры, без React и без браузерных API
├── services/    транспорт: сервер партии (localStorage или REST)
├── game/        React-хуки, связывающие движок и сервер с интерфейсом
├── components/  компоненты интерфейса
├── App.tsx      маршруты
└── index.css    стили

server/          сервер партии для игры по локальной сети (node:http)
tools/           сборка бандла движка и извлечение текста задания
```

Ключевая идея: `engine` не знает ни про React, ни про сеть, поэтому один и тот же
код работает и в игре вдвоём за одним компьютером, и в сетевой партии, и в
консольной проверке границы из части 1.

## engine

| Файл | Содержимое |
| --- | --- |
| `types.ts` | `Color`, `Coord`, `Cell`, `Territory`, `GameState`, `Turn`, `GameEvent`, `BorderError` |
| `geometry.ts` | соседство точек, пересечения отрезков, самопересечения, принадлежность точке и многоугольнику, площадь по формуле шнурков, сравнение границ |
| `board.ts` | доска `(size+1)×(size+1)`, чтение и запись точек, свободные клетки, поиск территории по точке |
| `border.ts` | `validateBorder` — проверка границы с приоритетом ошибок из задания |
| `capture.ts` | `applyCapture` (стирание вложенных стен, перекраска точек), подсчёт площади с учётом кладов (`territoryScore`, `treasureCellValue`), итог партии |
| `game.ts` | конечный автомат хода: поставить точку, начать стену, достроить, отменить, передать ход, завершить; `placeTreasures` — случайные клетки с кладом |
| `index.ts` | публичный API движка |

## services

| Файл | Содержимое |
| --- | --- |
| `types.ts` | `GameServer`, `GameSession`, `Player`, `Seat`, `GameAction`, `isNameTaken` |
| `local.ts` | `LocalGameServer`: партии в `localStorage`, синхронизация вкладок через `BroadcastChannel`, случайный первый игрок, уникальность имён |
| `http.ts` | `HttpGameServer`: REST-клиент бэкенда, `fetchOnline` для счётчика онлайна |
| `index.ts` | выбор реализации по `REACT_APP_SERVER` |

Ожидаемый контракт бэкенда (его реализует `server/index.mjs`):

```
GET  /api/online?playerId=...            -> { online }
GET  /api/games                          -> GameSummary[]
POST /api/games {size, player, turnMs, treasureCount} -> GameSession
POST /api/games/:id/join {player}        -> GameSession (409 — имя занято)
GET  /api/games/:id                      -> GameSession
POST /api/games/:id/leave {playerId}     -> 204 (партия ожидания удаляется)
POST /api/games/:id/actions {playerId, action} -> GameSession
```

## server

| Файл | Содержимое |
| --- | --- |
| `index.mjs` | сервер на `node:http`: API, раздача `build/`, счётчик онлайна, завершение партии при выходе игрока, печать локальных адресов |
| `engine.bundle.mjs` | движок, собранный из `src/engine` (генерируется, в git не хранится) |

Запуск: `npm run build`, затем `npm run server` (порт из `PORT`, по умолчанию
8080, слушает `0.0.0.0`). Внешних зависимостей нет — установка пакетов не нужна.

## game (хуки)

- `usePlayer` — идентификатор вкладки (с защитой от дублирования вкладки) и имя;
- `useHotSeat` — партия вдвоём за одним компьютером;
- `useOnlineGame` — сетевая партия с опросом сервера;
- `useOnline` — счётчик онлайна по меткам присутствия в `localStorage`;
- `describe` — человекочитаемые описания событий и цветов.

## components

- `Board` — SVG-поле: точки, жирные стены территорий с заливкой и подписью
  площади (с учётом кладов), золотые монеты кладов, пунктир текущей стены,
  подсветка наведения;
- `GameList` — лобби: имя игрока, создание партии, список ожидающих игр;
- `GameScreen` — сетевая партия;
- `HotSeatGame` — партия за одним компьютером;
- `GameForm` — создание партии (размер 4–20, время на ход 5–60 секунд, 0–10 кладов);
- `SizeSlider` — выбор размера поля;
- `TurnSlider` — выбор длительности хода;
- `TreasureSlider` — выбор количества кладов;
- `Rules` — правила;
- `Header` — навигация.

## Маршруты

| Путь | Назначение |
| --- | --- |
| `/games` | лобби (часть 3) |
| `/games/:id` | сетевая партия |
| `/play` | игра вдвоём (часть 2) |
| `/rules` | правила |
| `*` | перенаправление на `/games` |

## Инструменты

- `tools/extract_pdf.py` — извлечение текста задания из PDF
  (`python -m pip install -r tools/requirements.txt`);
- `tools/build_server_engine.mjs` — сборка `server/engine.bundle.mjs` из
  `src/engine` (вызывается из `npm run server`);
- `tools/extracted/` — извлечённый текст.

## Тесты

`src/engine/engine.test.ts` — проверка границы (включая пример из задания),
ход партии, захват территории, отмена хода, тайм-аут хода, клады, геометрия.
`src/App.test.tsx` — приложение открывается на списке игр.
# Структура проекта Kakaton2026

## Обзор проекта

Проект **kakaton2026** - это веб-приложение на React с TypeScript для управления играми, точками и территориями.

## Файловая структура
```
kakaton2026/
│
├── frontend/
│   ├── node_modules/
│   ├── public/
│   └── src/
│       ├── components/
│       │   ├── GameDetails.tsx
│       │   ├── GameForm.tsx
│       │   ├── GameList.tsx
│       │   ├── Header.tsx
│       │   ├── PointForm.tsx
│       │   ├── PointList.tsx
│       │   ├── TerritoryForm.tsx
│       │   └── TerritoryList.tsx
│       │
│       ├── interfaces/
│       │   ├── Game.ts
│       │   ├── Point.ts
│       │   └── Territory.ts
│       │
│       ├── services/
│       │   └── gameService.ts
│       │
│       ├── App.css
│       ├── App.test.tsx
│       ├── App.tsx
│       ├── index.css
│       ├── index.tsx
│       ├── logo.svg
│       ├── mockData.ts
│       ├── react-app-env.d.ts
│       ├── reportWebVitals.ts
│       └── setupTests.ts
│
│   ├── .gitignore
│   ├── package-lock.json
│   ├── package.json
│   ├── README.md
│   ├── structure.md
│   └── tsconfig.json
│
├── Nepolnoe_zadanie_na_khakaton_2026.pdf
└── task.txt
```

## Описание компонентов

### Компоненты (components/)

- **GameDetails.tsx** - Отображение детальной информации об игре
- **GameForm.tsx** - Форма для создания и редактирования игр
- **GameList.tsx** - Компонент для отображения списка игр
- **Header.tsx** - Шапка приложения с навигацией
- **PointForm.tsx** - Форма для работы с точками
- **PointList.tsx** - Список точек
- **TerritoryForm.tsx** - Форма для управления территориями
- **TerritoryList.tsx** - Отображение списка территорий

### Интерфейсы (interfaces/)

- **Game.ts** - TypeScript интерфейс для сущности Game
- **Point.ts** - TypeScript интерфейс для сущности Point
- **Territory.ts** - TypeScript интерфейс для сущности Territory

### Сервисы (services/)

- **gameService.ts** - Сервисный слой для работы с данными игр (API calls, бизнес-логика)

## Технологии

- **React** - UI библиотека
- **TypeScript** - Типизированный JavaScript
- **Create React App** - Инструмент сборки
- **CSS** - Стилизация

## Запуск проекта

```bash
cd frontend
npm install
npm start
