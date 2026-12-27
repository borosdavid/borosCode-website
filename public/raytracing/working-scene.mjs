import { decodeScene } from './scene.mjs';

const databaseName = 'boroscode-raytracing';
const storeName = 'working-scenes';
const sceneKey = 'active';

function checked(data) {
  try {
    return typeof data === 'string' ? decodeScene(data) : null;
  } catch {
    return null;
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      reject(new Error('A helyi tárhely nem válaszolt.'));
    }, 2500);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => {
      clearTimeout(timeout);
      reject(request.error);
    };
    request.onsuccess = () => {
      clearTimeout(timeout);
      const database = request.result;
      database.onversionchange = () => database.close();
      if (timedOut) database.close();
      else resolve(database);
    };
  });
}

function readRecord(database) {
  return new Promise((resolve, reject) => {
    const request = database.transaction(storeName).objectStore(storeName).get(sceneKey);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const revisionOf = record => Number.isSafeInteger(record?.revision) && record.revision > 0 ? record.revision : 0;

function writeRecord(database, revision, current, previous) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.get(sceneKey);
    let next;
    transaction.onabort = () => reject(transaction.error ?? new Error('A mentés megszakadt.'));
    transaction.oncomplete = () => resolve(next);
    request.onsuccess = () => {
      const record = request.result;
      if (revisionOf(record) !== revision) return;
      const backup = checked(previous) ? previous : checked(record?.current) ? record.current : record?.previous;
      next = { revision: revision + 1, current, previous: checked(backup) ? backup : null };
      store.put(next, sceneKey);
    };
  });
}

export async function workingScene(onStatus) {
  let database;
  let record;
  try {
    database = await openDatabase();
    record = await readRecord(database);
  } catch {
    database?.close();
    onStatus('unavailable');
    return null;
  }

  let revision = revisionOf(record);
  const current = checked(record?.current);
  let previous = checked(record?.previous);
  let conflicting = false;
  let pending;
  let running;
  let timer;

  const status = name => onStatus(name, Boolean(previous));
  if (record && !current) status(previous ? 'recovered' : 'corrupt');
  else status(current ? 'restored' : 'ready');

  async function savePending() {
    while (pending && !conflicting) {
      const snapshot = pending;
      pending = null;
      try {
        const saved = await writeRecord(database, revision, snapshot.current, snapshot.previous);
        if (!saved) {
          conflicting = true;
          status('conflict');
          return;
        }
        revision = saved.revision;
        previous = checked(saved.previous);
        if (!pending) status('saved');
      } catch {
        if (pending && !pending.previous) pending.previous = snapshot.previous;
        pending ??= snapshot;
        status('failed');
        return;
      }
    }
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (pending && !running && !conflicting) {
      running = savePending().finally(() => { running = null; });
    }
    return running;
  }

  function schedule(data, backup = null) {
    if (conflicting) return;
    pending = { current: data, previous: backup ?? pending?.previous };
    status('saving');
    clearTimeout(timer);
    timer = setTimeout(flush, 280);
  }

  return { initial: current ?? structuredClone(previous), previous: () => structuredClone(previous), schedule, flush };
}
