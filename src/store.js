'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { config } = require('./config');

/**
 * Penyimpanan sederhana berbasis JSON. Semua perangkat, kode IR yang sudah
 * direkam, dan preferensi disimpan di data/devices.json.
 */

const emptyState = () => ({
  version: 1,
  devices: [],
  preferences: { tvId: '', acId: '', theme: 'dark' }
});

let state = emptyState();

function load() {
  try {
    const raw = fs.readFileSync(config.devicesFile, 'utf8');
    const parsed = JSON.parse(raw);
    state = {
      ...emptyState(),
      ...parsed,
      devices: Array.isArray(parsed.devices) ? parsed.devices : []
    };
    state.preferences = { ...emptyState().preferences, ...(parsed.preferences || {}) };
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
  if (prefs.tvId === id) prefs.tvId = '';
  if (prefs.acId === id) prefs.acId = '';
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
  const { token, clientKey, ...rest } = device;
  const codes = rest.codes || {};
  const buttons = rest.buttons || {};
  return {
    ...rest,
    codes: undefined,
    buttons,
    codeCount: Object.keys(codes).length,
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
