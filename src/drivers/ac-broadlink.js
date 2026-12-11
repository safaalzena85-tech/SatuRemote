'use strict';

const { getRemote } = require('./broadlink');
const { cleanText } = require('../util');

/**
 * AC melalui Broadlink: kode IR direkam dari remote asli, lalu disimpan per
 * kombinasi mode + suhu + kecepatan kipas. Remote AC mengirim satu frame
 * "keadaan penuh" setiap tombol ditekan, jadi setiap kombinasi punya kodenya
 * sendiri — itulah sebabnya aplikasi ini memakai peta kode, bukan tombol
 * naik/turun suhu.
 */

const MODES = ['auto', 'cool', 'dry', 'fan', 'heat'];
const FANS = ['auto', 'low', 'mid', 'high'];
const MIN_TEMP = 16;
const MAX_TEMP = 30;

function normalizeState(input = {}) {
  const temp = Math.max(MIN_TEMP, Math.min(MAX_TEMP, Math.round(Number(input.temp)) || 24));
  const mode = MODES.includes(input.mode) ? input.mode : 'cool';
  const fan = FANS.includes(input.fan) ? input.fan : 'auto';
  return { power: input.power !== false, mode, temp, fan };
}

function stateKey(state) {
  return `${state.mode}:${state.temp}:${state.fan}`;
}

function learnKey(target = {}) {
  if (target.type === 'off') return 'off';
  if (target.type === 'button') return `btn:${cleanText(target.label, 24)}`;
  return stateKey(normalizeState(target.state || target));
}

function targetLabel(target = {}) {
  if (target.type === 'off') return 'Mematikan AC';
  if (target.type === 'button') return `Tombol ${cleanText(target.label, 24)}`;
  const state = normalizeState(target.state || target);
  return `${labelForMode(state.mode)} ${state.temp}°C · ${labelForFan(state.fan)}`;
}

function labelForMode(mode) {
  return { auto: 'Auto', cool: 'Dingin', dry: 'Kering', fan: 'Kipas', heat: 'Panas' }[mode] || mode;
}

function labelForFan(fan) {
  return { auto: 'Auto', low: 'Rendah', mid: 'Sedang', high: 'Tinggi' }[fan] || fan;
}

async function sendCode(device, base64) {
  const remote = getRemote(device);
  await remote.sendIr(base64);
}

async function command(device, action, payload = {}, ctx) {
  if (action === 'button') {
    const label = cleanText(payload.label, 24);
    const code = device.buttons?.[label];
    if (!code) {
      throw Object.assign(new Error(`Tombol "${label}" belum direkam`), {
        code: 'NEED_LEARN',
        learn: { type: 'button', label }
      });
    }
    await sendCode(device, code);
    return { ok: true, sent: label };
  }

  if (action !== 'set') throw new Error(`Aksi "${action}" tidak didukung AC Broadlink`);

  const next = normalizeState({ ...(device.state || {}), ...(payload.state || {}) });
  if (!next.power) {
    // Saat AC sudah mati, mengubah suhu/mode/kipas hanya menyimpan target
    // berikutnya — tidak perlu memancarkan sinyal IR apa pun.
    if (device.state && device.state.power === false) {
      ctx.update(device.id, { state: { ...next, power: false } });
      return { ok: true, state: { ...next, power: false }, skipped: true };
    }
    const code = device.codes?.off;
    if (!code) {
      throw Object.assign(new Error('Kode untuk mematikan AC belum direkam'), {
        code: 'NEED_LEARN',
        learn: { type: 'off' }
      });
    }
    await sendCode(device, code);
    ctx.update(device.id, { state: { ...next, power: false } });
    return { ok: true, state: { ...next, power: false } };
  }

  const key = stateKey(next);
  const code = device.codes?.[key];
  if (!code) {
    throw Object.assign(
      new Error(`Kode untuk ${targetLabel({ type: 'state', state: next })} belum direkam`),
      { code: 'NEED_LEARN', learn: { type: 'state', state: next }, key }
    );
  }

  await sendCode(device, code);
  ctx.update(device.id, { state: next });
  return { ok: true, state: next };
}

async function beginLearn(device, target = {}, ctx) {
  const remote = getRemote(device);
  await remote.startLearn();
  return remote;
}

async function pollLearn(device) {
  const remote = getRemote(device);
  return remote.readLearn();
}

module.exports = {
  id: 'broadlink',
  kind: 'ac',
  label: 'AC via Broadlink',
  hint: 'Butuh Broadlink RM di Wi-Fi yang sama. Kode direkam dari remote AC asli.',
  needsMac: true,
  MODES,
  FANS,
  MIN_TEMP,
  MAX_TEMP,
  normalizeState,
  stateKey,
  learnKey,
  targetLabel,
  command,
  beginLearn,
  pollLearn,
  async test(device) {
    const remote = getRemote(device);
    await remote.run(() => remote.auth());
    const sensors = device.devtype === 0x51da || device.devtype === 0x6026
      ? await remote.readSensors()
      : null;
    return {
      ok: true,
      paired: true,
      model: device.model || `Broadlink 0x${Number(device.devtype || 0).toString(16)}`,
      sensors,
      codeCount: Object.keys(device.codes || {}).length
    };
  }
};
