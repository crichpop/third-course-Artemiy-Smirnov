const path = require('path');
const {createDb} = require('./db');
const {createApp} = require('./app');
const db = createDb(path.join(__dirname, 'data.db'));
const port = process.env.PORT || 3000;
createApp(db).listen(port, () => console.log('Сервер запущен на порту ' + port));
