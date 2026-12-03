'use strict';

const { buildApp } = require('../src/app');

let appPromise;

async function getApp() {
  if (!appPromise) {
    const { app } = buildApp();
    appPromise = app.ready().then(() => app);
  }
  return appPromise;
}

module.exports = async function handler(req, res) {
  const app = await getApp();
  app.server.emit('request', req, res);
};
