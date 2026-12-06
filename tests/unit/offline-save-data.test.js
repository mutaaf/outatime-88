// Data Saver (ticket 0339): with navigator.connection.saveData on, a browser with no service
// worker yet does not start the ~3.6 MB precache; the title pill offers it as a tap, and turning
// Data Saver off starts it. A worker installed earlier, or a browser without the API, is unchanged.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

function fakeWorld({ saveData, controller = null, existing = null } = {}) {
  const connListeners = [];
  const connection = saveData === undefined ? undefined : {
    saveData,
    addEventListener: (type, fn) => { if (type === 'change') connListeners.push(fn); },
  };
  const sw = {
    controller,
    register: vi.fn(async () => ({ active: { postMessage() {} } })),
    getRegistration: vi.fn(async () => existing),
    addEventListener() {},
    ready: new Promise(() => {}),
  };
  const nav = { onLine: true, serviceWorker: sw, userAgent: 'Chrome' };
  if (connection) nav.connection = connection;
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('window', { addEventListener() {} });
  vi.stubGlobal('location', { search: '', reload: vi.fn() });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  return { sw, connection, changeConnection: () => connListeners.forEach((fn) => fn()) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('Data Saver holds the offline precache (0339)', () => {
  let mod;
  beforeEach(async () => { vi.resetModules(); vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('reads saveData only when it is exactly true', async () => {
    ({ wantsSaveData: mod } = await import('../../src/offline.js'));
    expect(mod({ connection: { saveData: true } })).toBe(true);
    expect(mod({ connection: { saveData: false } })).toBe(false);
    expect(mod({ connection: {} })).toBe(false);
    expect(mod({})).toBe(false); // Safari, Firefox
    expect(mod(null)).toBe(false);
  });

  it('Data Saver on, no worker: nothing registers, the pill offers the opt-in; a tap registers and shows 0%', async () => {
    const w = fakeWorld({ saveData: true });
    mod = await import('../../src/offline.js');
    mod.registerOffline('/outatime/');
    await flush();
    expect(w.sw.register).not.toHaveBeenCalled();
    expect(mod.offline.saveData).toBe(true);
    expect(mod.offlineLabel()).toBe('✈️ SAVE DATA ON · TAP FOR OFFLINE');
    mod.offlineTap();
    expect(w.sw.register).toHaveBeenCalledTimes(1);
    expect(w.sw.register).toHaveBeenCalledWith('/outatime/sw.js', { scope: '/outatime/' });
    expect(mod.offline.saveData).toBe(false);
    expect(mod.offlineLabel()).toBe('⬇️ SAVING FOR OFFLINE 0%');
    mod.offlineTap(); // a second tap does nothing more
    expect(w.sw.register).toHaveBeenCalledTimes(1);
  });

  it('turning Data Saver off mid-session registers the worker', async () => {
    const w = fakeWorld({ saveData: true });
    mod = await import('../../src/offline.js');
    mod.registerOffline('/outatime/');
    await flush();
    w.changeConnection(); // still on: nothing
    expect(w.sw.register).not.toHaveBeenCalled();
    w.connection.saveData = false;
    w.changeConnection();
    expect(w.sw.register).toHaveBeenCalledTimes(1);
    expect(mod.offline.saveData).toBe(false);
  });

  it('Data Saver off or no Network Information API: registers at once, as before', async () => {
    for (const saveData of [false, undefined]) {
      vi.resetModules();
      const w = fakeWorld({ saveData });
      mod = await import('../../src/offline.js');
      mod.registerOffline('/outatime/');
      expect(w.sw.register).toHaveBeenCalledTimes(1);
      expect(mod.offline.saveData).toBe(false);
      expect(mod.offlineLabel()).toBe('');
    }
  });

  it('a worker that already controls the page, or is installed, is kept and updated as before', async () => {
    let w = fakeWorld({ saveData: true, controller: { postMessage() {} } });
    mod = await import('../../src/offline.js');
    mod.registerOffline('/outatime/');
    expect(w.sw.register).toHaveBeenCalledTimes(1);
    expect(mod.offline.saveData).toBe(false);

    vi.resetModules();
    w = fakeWorld({ saveData: true, existing: { active: {} } }); // hard reload: installed, not controlling
    mod = await import('../../src/offline.js');
    mod.registerOffline('/outatime/');
    await flush();
    expect(w.sw.register).toHaveBeenCalledTimes(1);
    expect(mod.offline.saveData).toBe(false);
  });

  it('a tap that cannot reach sw.js (offline) offers the opt-in again instead of using it up', async () => {
    const w = fakeWorld({ saveData: true });
    mod = await import('../../src/offline.js');
    mod.registerOffline('/outatime/');
    await flush();
    w.sw.register.mockImplementationOnce(async () => { throw new TypeError('offline'); });
    mod.offlineTap();
    await flush(); await flush();
    expect(mod.offline.supported).toBe(true);
    expect(mod.offline.saveData).toBe(true);
    expect(mod.offlineLabel()).toBe('✈️ SAVE DATA ON · TAP FOR OFFLINE');
    mod.offlineTap(); // back online: the next tap registers
    expect(w.sw.register).toHaveBeenCalledTimes(2);
    expect(mod.offline.saveData).toBe(false);
  });

  it('a failed registration lookup still offers the opt-in', async () => {
    const w = fakeWorld({ saveData: true });
    w.sw.getRegistration.mockImplementation(async () => { throw new Error('denied'); });
    mod = await import('../../src/offline.js');
    mod.registerOffline('/outatime/');
    await flush();
    expect(w.sw.register).not.toHaveBeenCalled();
    expect(mod.offline.saveData).toBe(true);
  });

  it('the NEW VERSION tap still reloads', async () => {
    fakeWorld({ saveData: false });
    mod = await import('../../src/offline.js');
    mod.offline.updateReady = true;
    mod.offlineTap();
    expect(location.reload).toHaveBeenCalledTimes(1);
  });
});
