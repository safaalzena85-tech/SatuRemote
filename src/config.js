'use strict';

const path = require('node:path');

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');

const config = {
  appName: 'SatuRemote',
  version: '1.0.0',
  port: Number(process.env.PORT || 4100),
  host: process.env.HOST || '0.0.0.0',
  dataDir,
  devicesFile: path.join(dataDir, 'devices.json'),
  publicDir: path.join(__dirname, '..', 'public'),
  // Hanya izinkan akses dari jaringan lokal. Set ALLOW_REMOTE=1 bila sengaja
  // membuka lewat tunnel / reverse proxy.
  lanOnly: process.env.ALLOW_REMOTE !== '1',
  maxJsonBytes: 512 * 1024,
  discoverMs: Number(process.env.DISCOVER_MS || 6500),
  learnMs: Number(process.env.LEARN_MS || 30000)
};

module.exports = { config };
