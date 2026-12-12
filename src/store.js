'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { config } = require('./config');

/**
 * Penyimpanan sederhana berbasis JSON. Semua TV dan preferensi disimpan di
 * data/devices.json.
 */

const emptyState = () => ({
  version: 2,
  devices: [],
  preferences: { tvId: '', theme: 'dark' }
});

let state = emptyState();

function load() {
  try {
    const raw = fs.readFileSync(config.devicesFile, 'utf8');
    const parsed = JSON.parse(raw);
    const devices = Array.isArray(parsed.devices) ? parsed.devices : [];
    const tvDevices = devices.filter((device) => device && device.kind === 'tv');
    const dropped = devices.length - tvDevices.length;
    state = {
      ...emptyState(),
      ...parsed,
      version: 2,
      devices: tvDevices
    };
    state.preferences = {
      tvId: typeof parsed.preferences?.tvId === 'string' ? parsed.preferences.tvId : '',
      theme: parsed.preferences?.theme === 'light' ? 'light' : 'dark'
    };
    if (!state.devices.some((device) => device.id === state.preferences.tvId)) {
      state.preferences.tvId = state.devices[0]?.id || '';
    }
    if (dropped > 0) {
      console.warn(`[store] ${dropped} perangkat non-TV dihapus (aplikasi kini khusus remote TV).`);
      save();
    }
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn(`[store] Gagal membaca data: ${err.message}. Memakai data kosong.`);
    }
    state = emptyState();
  }
  return state;
}

function save() {
  fs.mkdirSync(path.dirname(config.devicesFile), { recursive: true });
  const tmp = `${config.devicesFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, config.devicesFile);
}

function list() {
  return state.devices;
}

function get(id) {
  return state.devices.find((device) => device.id === id) || null;
}

function add(device) {
  state.devices.push(device);
  save();
  return device;
}

function update(id, patch) {
  const device = get(id);
  if (!device) return null;
  Object.assign(device, patch, { updatedAt: new Date().toISOString() });
  save();
  return device;
}

function remove(id) {
  const index = state.devices.findIndex((device) => device.id === id);
  if (index === -1) return false;
  state.devices.splice(index, 1);
  const prefs = state.preferences;
  if (prefs.tvId === id) prefs.tvId = state.devices[0]?.id || '';
  save();
  return true;
}

function preferences(patch) {
  Object.assign(state.preferences, patch);
  save();
  return state.preferences;
}

/** Data yang aman dikirim ke browser (tanpa token/pairing key). */
function publicDevice(device) {
  const { token, clientKey, codes, buttons, ...rest } = device;
  return {
    ...rest,
    paired: Boolean(token || clientKey)
  };
}

module.exports = {
  load,
  save,
  list,
  get,
  add,
  update,
  remove,
  preferences,
  publicDevice,
  get preferencesRef() {
    return state.preferences;
  }
};
