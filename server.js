'use strict';
/* Start auf dem eigenen Server: npm install && npm run build && npm start */
const port = process.env.PORT || 3000;
require('http').createServer(require('./src/zentral')).listen(port, () => console.log('Ayvo KI läuft auf http://localhost:' + port));
