self.addEventListener("push", (event) => {
  let data = { title: "Annie", body: "You have a new update.", url: "/", tag: "annie-alert" };
  try {
    if (event.data) {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    }
  } catch {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      data: { url: data.url || "/" },
      actions: Array.isArray(data.actions) ? data.actions.slice(0, 2) : [],
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  const openDirect =
    event.action === "open_maps" ||
    (/^https?:\/\//i.test(targetUrl) && !targetUrl.startsWith(self.location.origin));
  event.waitUntil(
    openDirect && self.clients.openWindow
      ? self.clients.openWindow(targetUrl)
      : self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
          for (const client of clients) {
            if ("focus" in client) {
              return client.focus();
            }
          }
          if (self.clients.openWindow) {
            return self.clients.openWindow(targetUrl);
          }
        })
  );
});
