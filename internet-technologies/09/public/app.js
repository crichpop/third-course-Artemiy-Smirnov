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

async function request(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
        let error = 'HTTP ' + response.status;
        try {
            const data = await response.json();
            error = data.error || error;
        } catch {
        }
        throw new Error(error);
    }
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

const transferForm = document.querySelector('#transfer-form');
const transferMessage = document.querySelector('#transfer-message');
async function refreshTransfers() {
    const [inventories, transfers] = await Promise.all([
        request('/api/inventories'), request('/api/transfers')
    ]);
    const from = document.querySelector('#from-id');
    const to = document.querySelector('#to-id');
    const oldFrom = from.value, oldTo = to.value;
    from.replaceChildren(); to.replaceChildren();
    const names = new Map(inventories.map(item => [item.id, item.name]));
    for (const inventory of inventories) {
        for (const select of [from, to]) {
            const option = document.createElement('option');
            option.value = inventory.id;
            option.textContent = inventory.name;
            select.append(option);
        }
    }
    if (oldFrom) from.value = oldFrom;
    if (oldTo) to.value = oldTo;
    else if (inventories.length > 1) to.value = inventories[1].id;
    const inventoryList = document.querySelector('#inventory-list');
    inventoryList.replaceChildren();
    for (const item of inventories) {
        const li = document.createElement('li');
        li.textContent = `${item.name}: ${item.quantity}`;
        inventoryList.append(li);
    }
    const transferList = document.querySelector('#transfer-list');
    transferList.replaceChildren();
    for (const item of transfers) {
        const li = document.createElement('li');
        li.textContent = `${names.get(item.fromId) || item.fromId} → ${names.get(item.toId) || item.toId}: ${item.quantity}`;
        transferList.append(li);
    }
}
transferForm.addEventListener('submit', async event => {
    event.preventDefault();
    const fromId = Number(document.querySelector('#from-id').value);
    const toId = Number(document.querySelector('#to-id').value);
    const quantity = Number(document.querySelector('#quantity').value);
    const button = transferForm.querySelector('button');
    button.disabled = true;
    try {
        await request('/api/transfers', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({fromId, toId, quantity})
        });
        await refreshTransfers();
        transferMessage.textContent = 'Перенос выполнен';
        transferMessage.classList.remove('error');
    } catch (error) {
        transferMessage.textContent = error.message;
        transferMessage.classList.add('error');
    } finally { button.disabled = false; }
});
refreshTransfers().catch(error => { transferMessage.textContent = error.message; });
