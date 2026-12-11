'use strict';

const roku = require('./roku');
const samsung = require('./samsung');
const lg = require('./lg');
const demoTv = require('./demo').tv;
const demoAc = require('./demo').ac;
const broadlinkAc = require('./ac-broadlink');
const { forgetRemote } = require('./broadlink');

/**
 * Daftar driver yang tersedia untuk dipilih di aplikasi.
 * `kind` = 'tv' untuk remote TV, 'ac' untuk remote AC.
 */
const drivers = {
  roku,
  samsung,
  lg,
  demo_tv: demoTv,
  broadlink: broadlinkAc,
  demo_ac: demoAc
};

const ALIASES = {
  demo: demoTv.id,
  'demo-tv': demoTv.id,
  'demo-ac': demoAc.id
};

function get(id) {
  const key = ALIASES[id] || id;
  return drivers[key] || null;
}

function list() {
  return Object.values(drivers).map((driver) => ({
    id: driver.id,
    kind: driver.kind,
    label: driver.label,
    hint: driver.hint,
    needsMac: Boolean(driver.needsMac),
    supportsApps: Boolean(driver.supportsApps)
  }));
}

function forget(id) {
  forgetRemote(id);
  for (const driver of Object.values(drivers)) {
    if (typeof driver.forget === 'function') {
      try {
        driver.forget(id);
      } catch {
        /* noop */
      }
    }
  }
}

module.exports = { drivers, get, list, forget };
