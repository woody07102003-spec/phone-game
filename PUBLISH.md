# Публикация

Игра живёт: **https://woody07102003-spec.github.io/phone-game/**

## Как устроено

| Что | Где |
|---|---|
| Репозиторий | `woody07102003-spec/phone-game` (публичный) |
| Хостинг | GitHub Pages, HTTPS принудительно |
| Сборка | GitHub Actions: `.github/workflows/pages.yml` |
| Обновление | `git push` в `main` → Actions пересобирает и выкладывает |

Кода сборки нет: workflow пакует содержимое репозитория (`path: "."`) и отдаёт его Pages.

## Как открыть на iPhone

1. Safari → `https://woody07102003-spec.github.io/phone-game/`
2. «Поделиться» → «На экран „Домой“» — появится иконка, игра откроется без адресной строки
   (манифест: `display: standalone`, `orientation: portrait`, `apple-touch-icon` 180×180).

В Telegram встроенный браузер тоже откроет, но для установки на домашний экран нужен именно Safari.

## Грабли

- Pages включается не `PUT .../pages`, а `POST .../pages -f build_type=workflow` на новом репозитории:
  `PUT` отвечает 404, пока сайт не создан.
- `build_type=workflow` обязателен: легаси-сборка на первом коммите падала (см. `../site/PUBLISH.md`).
- При каждом пуше смотри `gh run list --repo ... --limit 3` — деплой занимает ~1 минуту,
  статус `completed success`; проверка адреса — `curl -s -o /dev/null -w '%{http_code}'`.
- **`Found 0 artifact(s)` при живом артефакте.** 14.12 шаг `deploy-pages` упал с «No artifacts named
  github-pages were found», хотя `upload-pages-artifact` отчитался «Finished uploading…» и
  `gh api .../runs/<id>/artifacts` показывал 2 артефакта. Это сбой на стороне GitHub, не код:
  лечится `gh run rerun <run-id>` (перезапуск всего run, не только --failed). После рерна — success.
