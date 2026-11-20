# ЛР8. Каталог книг: поиск и страницы

Запуск в папке `08`: `npm ci`, `npm run seed`, `npm start`. Откройте `http://localhost:3000`. Повторный `seed` не дублирует 24 книги. `server.js` — API и SQLite; `seed.js` — данные; `public/` — интерфейс; `data.db` и `node_modules/` исключены через `.gitignore`.

Поиск выполняется по `title` (названию), фильтр — по логическому `available` (доступности): эти поля уже есть в каталоге ЛР7.

| Параметр | Допустимые значения | По умолчанию |
| --- | --- | --- |
| `search` | строка до 100 символов | пусто |
| `available` | `true`, `false` | все |
| `sort` | `id`, `title`, `author` | `id` |
| `order` | `asc`, `desc` | `asc` |
| `page` | целое от 1 до 1000000 | 1 |
| `limit` | целое от 1 до 50 | 5 |

Пример `GET /api/books?search=Книга&available=true&sort=title&order=asc&page=1&limit=5`:

```json
{"items":[{"id":1,"title":"Книга 01","author":"Автор А","available":true},{"id":2,"title":"Книга 02","author":"Автор Б","available":true},{"id":4,"title":"Книга 04","author":"Автор Б","available":true},{"id":5,"title":"Книга 05","author":"Автор А","available":true},{"id":7,"title":"Книга 07","author":"Автор А","available":true}],"pagination":{"page":1,"limit":5,"total":16,"pages":4}}
```

После `npm run seed` в пустой базе 24 записи, из них 16 доступных. Поиск SQLite `LIKE` трактует `%` и `_` как шаблоны; регистр кириллицы SQLite по умолчанию не сводит.

SQL использует одинаковый `WHERE` для списка и `COUNT(*)`:

```sql
SELECT COUNT(*) AS total FROM books WHERE title LIKE ? AND available = ?;
SELECT id, title, author, available FROM books
WHERE title LIKE ? AND available = ?
ORDER BY title ASC, id ASC LIMIT ? OFFSET ?;
```

Значения передаются через `?`. Поля `ORDER BY` берутся только из списка `id/title/author`, направление — только `asc/desc`: пользовательский текст не становится SQL-кодом. Фильтрация выполняется в SQLite по всей таблице до `LIMIT/OFFSET`, поэтому `total` отражает все подходящие записи; `array.filter()` в браузере работал бы лишь с уже загруженной страницей.

Проверки: страницы 1 и 2 содержат разные книги; поиск и фильтр работают вместе; сортировка по `id` и `title` меняет порядок; пустой поиск показывает «Книги не найдены»; `?sort=nonexistent`, `?page=0`, `?limit=51`, `?order=wrong`, `?available=maybe` возвращают 400. После удаления последней книги страница переходит назад; `data.db` сохраняет изменения после перезапуска. Остальные маршруты ЛР7 (`GET /api/books/:id`, `POST`, `PATCH`, `DELETE`) сохранены.

![Снимок экрана 2026-11-20 в 17.21.43.png](%D0%A1%D0%BD%D0%B8%D0%BC%D0%BE%D0%BA%20%D1%8D%D0%BA%D1%80%D0%B0%D0%BD%D0%B0%202026-11-20%20%D0%B2%2017.21.43.png)
![Снимок экрана 2026-11-20 в 17.22.01.png](%D0%A1%D0%BD%D0%B8%D0%BC%D0%BE%D0%BA%20%D1%8D%D0%BA%D1%80%D0%B0%D0%BD%D0%B0%202026-11-20%20%D0%B2%2017.22.01.png)
![Снимок экрана 2026-11-20 в 17.22.14.png](%D0%A1%D0%BD%D0%B8%D0%BC%D0%BE%D0%BA%20%D1%8D%D0%BA%D1%80%D0%B0%D0%BD%D0%B0%202026-11-20%20%D0%B2%2017.22.14.png)
![Снимок экрана 2026-11-20 в 17.22.21.png](%D0%A1%D0%BD%D0%B8%D0%BC%D0%BE%D0%BA%20%D1%8D%D0%BA%D1%80%D0%B0%D0%BD%D0%B0%202026-11-20%20%D0%B2%2017.22.21.png)
![Снимок экрана 2026-11-20 в 17.25.25.png](%D0%A1%D0%BD%D0%B8%D0%BC%D0%BE%D0%BA%20%D1%8D%D0%BA%D1%80%D0%B0%D0%BD%D0%B0%202026-11-20%20%D0%B2%2017.25.25.png)
![Снимок экрана 2026-11-20 в 17.27.04.png](%D0%A1%D0%BD%D0%B8%D0%BC%D0%BE%D0%BA%20%D1%8D%D0%BA%D1%80%D0%B0%D0%BD%D0%B0%202026-11-20%20%D0%B2%2017.27.04.png)
![Снимок экрана 2026-11-20 в 17.28.02.png](%D0%A1%D0%BD%D0%B8%D0%BC%D0%BE%D0%BA%20%D1%8D%D0%BA%D1%80%D0%B0%D0%BD%D0%B0%202026-11-20%20%D0%B2%2017.28.02.png)
![Снимок экрана 2026-11-20 в 17.30.28.png](%D0%A1%D0%BD%D0%B8%D0%BC%D0%BE%D0%BA%20%D1%8D%D0%BA%D1%80%D0%B0%D0%BD%D0%B0%202026-11-20%20%D0%B2%2017.30.28.png)