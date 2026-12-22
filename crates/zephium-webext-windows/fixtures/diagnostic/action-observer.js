// Lab-only feasibility check. Records calls, without replacing action behavior.
globalThis.phoinixLabActionReports = [];
for (const method of ['setTitle', 'setBadgeText', 'setIcon', 'setPopup']) {
  const original = chrome.action[method];
  chrome.action[method] = function (...args) {
    const result = Reflect.apply(original, this, args);
    const details = args[0] || {};
    const image = details.imageData;
    const report = {
      method,
      tabId: details.tabId,
      title: details.title,
      text: details.text,
      popup: details.popup,
      path: details.path,
      image: image && {width: image.width, height: image.height, bytes: image.data?.length}
    };
    globalThis.phoinixLabActionReports.push(report);
    if (globalThis.phoinixLabActionReports.length > 32) globalThis.phoinixLabActionReports.shift();
    return result;
  };
}
