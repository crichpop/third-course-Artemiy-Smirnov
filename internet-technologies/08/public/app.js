// ЛР8: books содержит только записи текущей страницы.
let books = [];
let pagination = {page: 1, limit: 5, total: 0, pages: 0};
const filters = {search: '', available: '', sort: 'id', order: 'asc', page: 1, limit: 5};
const form = document.querySelector('#book-form');
const list = document.querySelector('#book-list');
const message = document.querySelector('#message');
const refreshButton = document.querySelector('#refresh-button');
const pageInfo = document.querySelector('#page-info');
const prevButton = document.querySelector('#prev');
const nextButton = document.querySelector('#next');
let requestNumber = 0;

function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle('error', isError);
}

// fetch не отклоняет Promise при HTTP 400/404, поэтому проверяем response.ok.
async function request(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
        let error = 'HTTP ' + response.status;
        try {
            const data = await response.json();
            error = data.error || error;
        } catch {
            // Ответ с ошибкой может не содержать JSON.
        }
        throw new Error(error);
    }
    // У DELETE 204 нет тела, которое можно передать в response.json().
    if (response.status === 204) return null;
    return response.json();
}

function render() {
    list.replaceChildren();
    pageInfo.textContent = pagination.pages === 0
        ? 'Нет страниц' : `Страница ${pagination.page} из ${pagination.pages} · всего ${pagination.total}`;
    prevButton.disabled = filters.page <= 1;
    nextButton.disabled = filters.page >= pagination.pages;
    if (books.length === 0) {
        const empty = document.createElement('li');
        empty.textContent = 'Книги не найдены';
        list.append(empty);
        return;
    }

    for (const book of books) {
        const item = document.createElement('li');
        item.className = 'book';
        const details = document.createElement('div');
        const title = document.createElement('span');
        title.className = 'book-title';
        title.textContent = book.title;
        const author = document.createElement('span');
        author.className = 'book-author';
        author.textContent = book.author;
        const status = document.createElement('span');
        status.className = 'book-status';
        status.textContent = book.available ? 'Доступна' : 'Недоступна';
        details.append(title, author, status);

        const actions = document.createElement('div');
        actions.className = 'book-actions';
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'secondary';
        toggle.textContent = book.available ? 'Отметить недоступной' : 'Отметить доступной';
        toggle.setAttribute('aria-label', `${toggle.textContent}: ${book.title}`);
        toggle.addEventListener('click', () => changeAvailability(book));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'danger';
        remove.textContent = 'Удалить';
        remove.setAttribute('aria-label', `Удалить: ${book.title}`);
        remove.addEventListener('click', () => deleteBook(book));
        actions.append(toggle, remove);
        item.append(details, actions);
        list.append(item);
    }
}

// ЛР8: параметры запроса кодирует URLSearchParams.
function booksUrl() {
    const params = new URLSearchParams({
        search: filters.search,
        sort: filters.sort,
        order: filters.order,
        page: String(filters.page),
        limit: String(filters.limit)
    });
    if (filters.available !== '') params.set('available', filters.available);
    return '/api/books?' + params.toString();
}

async function refreshBooks() {
    const currentRequest = ++requestNumber;
    showMessage('Загрузка...');
    refreshButton.disabled = true;
    try {
        const result = await request(booksUrl());
        if (currentRequest !== requestNumber) return;
        // После удаления последней записи переходим на последнюю существующую страницу.
        if (filters.page > Math.max(1, result.pagination.pages)) {
            filters.page = Math.max(1, result.pagination.pages);
            return refreshBooks();
        }
        books = result.items;
        pagination = result.pagination;
        render();
        showMessage('');
    } catch (error) {
        if (currentRequest !== requestNumber) return;
        showMessage('Не удалось загрузить книги: ' + error.message, true);
    } finally {
        refreshButton.disabled = false;
    }
}

form.addEventListener('submit', async event => {
    event.preventDefault();
    const title = document.querySelector('#book-title').value.trim();
    const author = document.querySelector('#book-author').value.trim();
    const available = document.querySelector('#book-available').checked;
    if (!title || !author) {
        showMessage('Введите название и автора', true);
        return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
        await request('/api/books', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({title, author, available})
        });
        form.reset();
        await refreshBooks();
        if (!message.classList.contains('error')) showMessage('Книга добавлена');
    } catch (error) {
        showMessage('Не удалось добавить книгу: ' + error.message, true);
    } finally {
        submitButton.disabled = false;
    }
});

async function changeAvailability(book) {
    try {
        await request('/api/books/' + book.id, {
            method: 'PATCH',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({available: !book.available})
        });
        await refreshBooks();
        if (!message.classList.contains('error')) showMessage('Доступность изменена');
    } catch (error) {
        showMessage('Не удалось изменить книгу: ' + error.message, true);
    }
}

async function deleteBook(book) {
    if (!window.confirm(`Удалить книгу «${book.title}»?`)) return;
    try {
        await request('/api/books/' + book.id, {method: 'DELETE'});
        await refreshBooks();
        if (!message.classList.contains('error')) showMessage('Книга удалена');
    } catch (error) {
        showMessage('Не удалось удалить книгу: ' + error.message, true);
    }
}

refreshButton.addEventListener('click', refreshBooks);

// При смене условий возвращаемся на первую страницу.
let searchTimer;
document.querySelector('#search').addEventListener('input', event => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        filters.search = event.target.value;
        filters.page = 1;
        refreshBooks();
    }, 300);
});
for (const [id, key] of [['available-filter', 'available'], ['sort', 'sort'],
    ['order', 'order'], ['limit', 'limit']]) {
    document.querySelector('#' + id).addEventListener('change', event => {
        filters[key] = key === 'limit' ? Number(event.target.value) : event.target.value;
        filters.page = 1;
        refreshBooks();
    });
}
prevButton.addEventListener('click', () => {
    if (filters.page > 1) { filters.page--; refreshBooks(); }
});
nextButton.addEventListener('click', () => {
    if (filters.page < pagination.pages) { filters.page++; refreshBooks(); }
});
refreshBooks();
