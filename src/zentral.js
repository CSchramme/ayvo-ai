'use strict';
/* Was das zentrale Ayvo-Panel (https://ayvo-panel.vercel.app) bei der KI darf: Stand ansehen, sperren, Ankündigung.
   API-Schlüssel, Training und Konten bleiben im KI-Admin. Braucht AYVO_PANEL_KEY. */
module.exports = require('./anbinden')({
  ziel: 'ki', app: require('./app'), cookie: req => require('./anmeldung').sitzung(req), wege: { '/status': '/api/status' },
  darf: [['GET', /^\/status$/], ['POST', /^\/(sperre|ansage)$/]],
});
