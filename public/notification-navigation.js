// Shared by the PWA worker and the notification fallback worker.
self.openNotificationDestination = async function (targetUrl) {
  const url = new URL(targetUrl || '/home', self.location.origin);
  const destination = url.origin === self.location.origin ? url.href : new URL('/home', self.location.origin).href;
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

  async function isStandalone(client) {
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      const timeout = setTimeout(() => {
        channel.port1.close();
        resolve(false);
      }, 500);
      channel.port1.onmessage = (event) => {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(event.data?.standalone === true);
      };
      try {
        client.postMessage({ type: 'CHECK_NOTIFICATION_WINDOW' }, [channel.port2]);
      } catch {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(false);
      }
    });
  }

  const matches = await Promise.all(windows.map(isStandalone));
  const standalone = windows.find((client, index) => matches[index] && client.focused)
    || windows.find((client, index) => matches[index]);
  if (standalone) {
    try {
      await standalone.focus();
      standalone.postMessage({ type: 'OPEN_NOTIFICATION_DESTINATION', url: destination });
      return;
    } catch (error) {
      console.warn('Could not focus the installed app:', error);
    }
  }

  return self.clients.openWindow(destination);
};
