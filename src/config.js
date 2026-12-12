'use strict';

const fs = require('node:fs');
const path = require('node:path');

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');

const config = {
  appName: 'SatuRemote',
  version: '1.1.0',
  port: Number(process.env.PORT || 4100),
  host: process.env.HOST || '0.0.0.0',
  dataDir,
  devicesFile: path.join(dataDir, 'devices.json'),
  certDir: path.join(dataDir, 'certs'),
  certFile: path.join(dataDir, 'certs', 'server.crt'),
  certKeyFile: path.join(dataDir, 'certs', 'server.key'),
  caFile: path.join(dataDir, 'certs', 'ca.crt'),
  publicDir: path.join(__dirname, '..', 'public'),
  // Hanya izinkan akses dari jaringan lokal. Set ALLOW_REMOTE=1 bila sengaja
  // membuka lewat tunnel / reverse proxy.
  lanOnly: process.env.ALLOW_REMOTE !== '1',
  // null = otomatis (HTTPS aktif bila sertifikat ada), true/false = paksa.
  useHttps: process.env.HTTPS === '1' ? true : process.env.HTTPS === '0' ? false : null,
  maxJsonBytes: 512 * 1024,
  discoverMs: Number(process.env.DISCOVER_MS || 6500)
};

const certsReady = fs.existsSync(config.certFile) && fs.existsSync(config.certKeyFile);
config.httpsActive = config.useHttps === false ? false : config.useHttps === true ? true : certsReady;
config.scheme = config.httpsActive ? 'https' : 'http';

module.exports = { config };
