const assert = require("node:assert/strict");
let channel = false, visible = true, permitted = true;
const host = {
  desktopCapabilities: () => ({ windowGroup: true }),
  trayCapabilities: () => ({ window: true }),
  pollWindows: ({ op }) => ({ ok: op === "pollWindows" && channel }),
  setWindowVisible(show) {
    if (permitted) visible = show;
    return { ok: permitted };
  }
};
const daemon = require("./controller-loader.js")("resident", host, null, () => host);
assert.equal(daemon.withdraw(), false);
assert.equal(daemon.beginResident(), false);
assert.equal(visible, true);
channel = true;
assert.equal(daemon.beginResident(), true);
assert.equal(visible, false);
permitted = false;
daemon.wake();
assert.equal(daemon.sleeping(), true);
permitted = true;
daemon.wake();
assert.equal(visible, true);
assert.equal(daemon.sleeping(), false);
