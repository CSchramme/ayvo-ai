'use strict';
/* Stündliche Lernrunde. Private Funktion ohne Adresse: Nur der Zeitplan von Vercel kann sie aufrufen (siehe vercel.json). */
const { handleSchedule } = require('@vercel/schedules'), dauer = require('../src/dauer');
exports.POST = handleSchedule(async termin => {
  /* Nach einer Störung holt Vercel alte Termine nach, die braucht hier niemand */
  if (Date.now() - termin.scheduledAt.getTime() > 50 * 60e3) return;
  await dauer.lauf();
});
