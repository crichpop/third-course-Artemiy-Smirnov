ЛР8 (книги, поиск, сортировка, пагинация) дополнена переносом количества между складами. Три связанных SQL-изменения — уменьшение, увеличение и запись истории — выполняются в одной `db.transaction()` из `transfer.js`.

## Запуск

Node.js 24.22.2: `npm ci`, `npm run seed`, `npm start` → `http://localhost:3000`. Для проверки отката: `node test-rollback.js`.

## Схема и инварианты

- `books`: `id PRIMARY KEY`, `title/author/available NOT NULL`.
- `inventories`: `id PRIMARY KEY`, `name NOT NULL UNIQUE`, `quantity NOT NULL CHECK(quantity>=0)`.
- `transfers`: `id PRIMARY KEY`, `from_id/to_id NOT NULL REFERENCES inventories`, `quantity NOT NULL CHECK(quantity>0)`, `created_at NOT NULL`, `CHECK(from_id<>to_id)`. Включено `foreign_keys=ON`.

Инварианты: остатки неотрицательны, их сумма неизменна, журнал увеличивается на одну запись. `UPDATE` источника требует `quantity>=?`; `transferTx` фиксирует данные только после всех трёх SQL-запросов, при исключении откатывает их.

`POST /api/transfers`: `{"fromId":1,"toId":2,"quantity":3}` → **201** `{"id":1,"fromId":1,"toId":2,"quantity":3}`. Пример ошибки: **409** `{"error":"Источник не найден или недостаточный остаток"}`. Также: **400** неверные параметры, **404** отсутствующий получатель, **500** неожиданный сбой без текста SQLite. `GET /api/inventories` и `GET /api/transfers` читают остатки и журнал; после успеха интерфейс запрашивает их заново, после ошибки показывает сообщение.

Браузер проверяет `required/min/step`; Express — типы и правила переноса; SQLite — `CHECK/UNIQUE/FOREIGN KEY` независимо от интерфейса.

## Результаты

| Сценарий | Данные до | Данные после |
| --- | --- | --- |
| Перенос 3 | A=10, B=5, журнал=0 | A=7, B=8, журнал=1; сумма 15 |
| Перенос 99 | A=7, B=8, журнал=1 | HTTP 409; без изменений |
| Получатель ID 999 | A=10, B=5, журнал=0 | HTTP 404; первый UPDATE откатан |
| `quantity=0`, `-2`, `"abc"`; одинаковые ID | A=10, B=5, журнал=0 | HTTP 400; без изменений |
| Сбой после первого UPDATE | A=10, B=5, журнал=0 | A=10, B=5, журнал=0 |
| Корректный запрос после 409 | A=10, B=5, журнал=0 | HTTP 201; A=7, B=8, журнал=1 |
| Серия переносов | Сумма остатков 15 | Сумма 15, журнал=3 |
| Перезапуск сервера | A=7, B=8, журнал=1 | Те же остатки и журнал после нового запуска |

`test-rollback.js` вызывает ту же транзакцию, что и сервер, с исключением после первого UPDATE в SQLite `:memory:`. Рабочая `data.db` и `node_modules` исключены из Git через `.gitignore`.

![Интерфейс: форма](interface1.png)
![Интерфейс: остатки и книги](interface2.png)
![Интерфейс: пагинация](interface3.png)
![Network: 201](N201.png)
![Network: 409](N409.png)
