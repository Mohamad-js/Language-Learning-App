const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('public/notification-navigation.js', 'utf8');

test('notification remembers and focuses the originating standalone window', async () => {
  const handlers = {};
  const calls = [];
  const app = {
    async focus() { calls.push('focus'); return app; },
    async navigate(url) { calls.push(url); return app; },
  };
  const self = {
    location: { origin: 'https://example.test' },
    addEventListener(type, handler) { handlers[type] = handler; },
    registration: { async showNotification(title, options) { calls.push({ title, options }); } },
    clients: {
      async get(id) { assert.equal(id, 'app-123'); return app; },
      async openWindow() { throw new Error('Unexpected browser launch'); },
    },
  };
  vm.runInNewContext(source, { self, URL, console, setTimeout, clearTimeout });
  let clientReply;
  handlers.message({
    data: { type: 'GET_NOTIFICATION_CLIENT_ID' },
    source: { id: 'app-123' },
    ports: [{ postMessage(value) { clientReply = value; } }],
  });
  assert.equal(clientReply.clientId, 'app-123');
  let pending;
  let reply;
  handlers.message({
    data: { type: 'SHOW_APP_NOTIFICATION', title: 'Title', body: 'Body', url: '/reading', standalone: true },
    source: { id: 'app-123' },
    ports: [{ postMessage(value) { reply = value; } }],
    waitUntil(promise) { pending = promise; },
  });
  await pending;
  assert.equal(reply.success, true);
  assert.equal(calls[0].options.data.appClientId, 'app-123');
  await self.openNotificationDestination('/reading', calls[0].options.data.appClientId);
  assert.equal(calls[1], 'focus');
  assert.equal(calls[2], 'https://example.test/reading');
});

test('opens the destination when the originating window is unavailable', async () => {
  const self = {
    location: { origin: 'https://example.test' },
    addEventListener() {},
    clients: {
      async get() { return null; },
      async openWindow(url) { return url; },
    },
  };
  vm.runInNewContext(source, { self, URL, console, setTimeout, clearTimeout });
  assert.equal(await self.openNotificationDestination('/reading', 'closed'), 'https://example.test/reading');
  assert.equal(await self.openNotificationDestination('/home'), 'https://example.test/home');
});

test('opens the destination if the app window cannot be navigated', async () => {
  const self = {
    location: { origin: 'https://example.test' },
    addEventListener() {},
    clients: {
      async get() { return { async focus() { throw new Error('Cannot focus'); } }; },
      async openWindow(url) { return url; },
    },
  };
  vm.runInNewContext(source, { self, URL, console: { warn() {} }, setTimeout, clearTimeout });
  assert.equal(await self.openNotificationDestination('/reading', 'unavailable'), 'https://example.test/reading');
});
