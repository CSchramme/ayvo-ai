'use strict';
/* Hash für ADMIN_PASSWORD_HASH erzeugen: node scripts/passwort.js "dein-passwort" */
const c = require('crypto'), salz = c.randomBytes(16);
if (!process.argv[2]) { console.error('Passwort fehlt'); process.exit(1); }
console.log('scrypt$' + salz.toString('hex') + '$' + c.scryptSync(process.argv[2], salz, 32).toString('hex'));
