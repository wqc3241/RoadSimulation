// Only the same origin can receive session data, and only if its status
// endpoint explicitly advertises the collector. Static / file URLs stay local.
const memory = new Map();
const queues = new Map();
let db = null, startup = null, token = '';
let collect = false, requiresToken = false;

function openLocal() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('RoadSimulation.SignStudy', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('sessions', {keyPath:'id'});
    request.onerror = request.onblocked = () => reject(new Error('无法打开本机记录'));
    request.onsuccess = () => {
      const handle = request.result;
      handle.onversionchange = () => { handle.close(); db = null; };
      handle.onclose = () => { db = null; };
      resolve(handle);
    };
  });
}

// Request success precedes transaction commit. Only report durable local
// storage after oncomplete, including when the browser hits a quota limit.
function transact(mode, run) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessions', mode);
    const request = run(tx.objectStore('sessions'));
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(tx.error || new Error('无法写入本机记录'));
  });
}

async function api(path, options, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(location.origin + path, {
      ...options, mode:'same-origin', redirect:'error', credentials:'same-origin',
      referrerPolicy:'no-referrer', cache:'no-store', signal:controller.signal
    });
    return {status:response.status, data:await response.json()};
  } finally {
    clearTimeout(timer);
  }
}

async function discover() {
  if (!['http:', 'https:'].includes(location.protocol)) return;
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (fragment.has('join')) {
    token = fragment.get('join');
    fragment.delete('join');
    const rest = fragment.toString();
    try {
      history.replaceState(history.state, '', location.pathname + location.search + (rest ? '#' + rest : ''));
    } catch { /* A sandbox may disallow history updates. */ }
  }
  const {status, data} = await api('/api/status', {}, 3000);
  if (status === 200 && data?.collect === true && typeof data.requiresToken === 'boolean') {
    collect = true;
    requiresToken = data.requiresToken;
  }
}

export async function initStore() {
  if (!startup) {
    startup = Promise.all([
      openLocal().then(handle => { db = handle; }).catch(() => {}),
      discover().catch(() => {})
    ]);
  }
  await startup;
  return {collect, requiresToken, local:!!db};
}

function enqueue(id, operation) {
  const previous = queues.get(id) || Promise.resolve();
  const task = previous.then(operation, operation);
  queues.set(id, task);
  const clear = () => { if (queues.get(id) === task) queues.delete(id); };
  task.then(clear, clear);
  return task;
}

async function persist(record) {
  if (db) {
    try {
      await transact('readwrite', store => store.put(record));
      memory.delete(record.id);
      return true;
    } catch { /* Fall back to the current page if storage is unavailable. */ }
  }
  memory.set(record.id, record);
  return false;
}

async function submit(payload) {
  if (requiresToken && !token) return '请用研究员提供的完整链接重新进入，再重试上传';
  const headers = {'Content-Type':'application/json'};
  if (requiresToken) headers.Authorization = 'Bearer ' + token;
  try {
    const {status, data} = await api('/api/sessions', {
      method:'POST', headers, body:JSON.stringify(payload)
    }, 12000);
    if ((status === 201 || status === 200) && data?.ok === true &&
        data.id === payload.id && data.state === payload.state) return '';
    const detail = {
      401:'加入链接无效，请向研究员索取新链接', 409:'研究端已有不同版本，请保留本机数据',
      413:'记录超过上传上限，请导出 CSV', 422:'研究端未通过数据校验',
      503:'研究端暂时无法保存，请稍后重试'
    }[status] || '未收到有效的保存回执，请重试';
    return detail + ' (' + status + ')';
  } catch {
    return '无法连接研究端，请检查网络后重试';
  }
}

export async function saveSession(session) {
  // Whitelist the wire format so retries cannot send local-only fields or
  // credentials. Snapshot primitive fields now, before earlier writes finish.
  const {id,subject,route,mode,createdAt,state,trials,telemetry} = session;
  const payload = {id,subject,route,mode,createdAt,state,trials,telemetry};
  return enqueue(id, async () => {
    await initStore();
    let previous = memory.get(id);
    if (!previous && db) {
      try { previous = await transact('readonly', store => store.get(id)); }
      catch { /* Saving can still succeed through memory or the collector. */ }
    }
    // A stale retry from an open history panel must not replace a newer run.
    if (previous && ((previous.state === 'complete' && state !== 'complete') ||
        previous.telemetry.length > telemetry.length || previous.trials.length > trials.length)) {
      return {local:!memory.has(id), sent:false, collect, error:'本机已有较新记录，请刷新记录列表'};
    }
    let local = await persist({...payload, sent:false});
    const problem = collect ? await submit(payload) : '';
    const sent = collect && !problem;
    if (sent) local = await persist({...payload, sent:true});
    const warning = !local ? '本机记录仅在当前页面有效，请及时导出 CSV' : '';
    return {local, sent, collect, error:[warning,problem].filter(Boolean).join('。')};
  });
}

export async function listSessions() {
  await initStore();
  const items = new Map();
  if (db) {
    const saved = await transact('readonly', store => store.getAll());
    for (const item of saved) items.set(item.id, item);
  }
  for (const [id, item] of memory) items.set(id, {...item});
  return [...items.values()].sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function deleteLocal(id) {
  return enqueue(id, async () => {
    await initStore();
    if (db) await transact('readwrite', store => store.delete(id));
    memory.delete(id);
  });
}

export function download(payload, kind) {
  if (!['trials', 'telemetry'].includes(kind)) throw new Error('Unknown CSV type');
  const csv = payload[kind].replace(/^\uFEFF/, '');
  const blob = new Blob(['\uFEFF', csv], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'RoadSimulation-' + payload.id + '-' + kind + '.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
