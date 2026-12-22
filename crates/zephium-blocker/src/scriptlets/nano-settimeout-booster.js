// Implements nano-setTimeout-booster (alias nano-stb) from uBlock Origin's wiki, Resources Library: "nano-setTimeout-booster.js".
function phoinixSetTimeoutBooster(needle, delay, ratio) {
    phoinixBoostTimer('setTimeout', needle, delay, ratio);
}
