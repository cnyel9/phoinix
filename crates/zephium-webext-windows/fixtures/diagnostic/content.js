document.documentElement.dataset.phoinixExtension = chrome.runtime.id;
chrome.runtime.sendMessage({op: "ping"}).then(result => {
  document.documentElement.dataset.phoinixWorker = JSON.stringify(result);
}).catch(error => {
  document.documentElement.dataset.phoinixWorkerError = String(error);
});
