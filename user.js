import { db } from "./firebase-config.js";
import { doc, getDoc, getDocs, collection, onSnapshot, setDoc, addDoc, deleteDoc, updateDoc, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const state = { profile: null, search: "" };
const view = document.getElementById("view");
let allChapters = [], currentLog = { entries: {} }, allPlans = [];
let unsubs = [];

function getToday() { return new Date().toLocaleDateString("en-GB").replace(/\//g,"-"); }

/* LOCK SCREEN */
let codeBuf = ""; const dots = document.getElementById("dots");
function renderKeypad() {
  const kp = document.getElementById("keypad"); kp.innerHTML = "";
  ["1","2","3","4","5","6","7","8","9","⌫","0","✓"].forEach(k => {
    let b = document.createElement("div"); b.className = "key"; b.textContent = k;
    b.onclick = () => {
      if(k === "⌫") codeBuf = codeBuf.slice(0,-1);
      else if(k === "✓") return checkCode();
      else if(codeBuf.length < 6) codeBuf += k;
      [...dots.children].forEach((d,i) => d.classList.toggle("filled", i < codeBuf.length));
      if(codeBuf.length === 6) setTimeout(checkCode, 150);
    };
    kp.appendChild(b);
  });
}
renderKeypad();

async function checkCode() {
  if(codeBuf.length !== 6) return;
  try {
    const snap = await getDoc(doc(db, "config", "security"));
    if(snap.exists() && snap.data().code === codeBuf) {
      document.getElementById("lockScreen").classList.add("hidden");
      document.getElementById("app").classList.remove("hidden");
      document.getElementById("nav").classList.remove("hidden");
      renderHome();
    } else {
      codeBuf = ""; [...dots.children].forEach(d => d.classList.remove("filled"));
      document.getElementById("lockMsg").textContent = "❌ Wrong Code";
    }
  } catch(e) { document.getElementById("lockMsg").textContent = "⚠️ Network Error"; }
}

/* NAV */
window.__nav = (t) => {
  document.querySelectorAll(".navbtn").forEach(b => b.classList.toggle("active", b.dataset.t === t));
  if(t === "home") renderHome();
  if(t === "today") renderToday();
  if(t === "tasks") renderTasks();
  if(t === "history") renderHistory();
};

/* HOME */
function renderHome() {
  unsubs.forEach(u=>u()); unsubs = [];
  state.profile = null;
  view.innerHTML = `
    <h2 style="margin-bottom:20px;">Hi, Savi 👋</h2>
    <div class="profile-card savi" onclick="window.__pick('savi')">
      <div class="avatar">S</div>
      <div><h3 style="margin:0;">Savi</h3><span style="color:#e5e7eb; font-size:13px;">Master Chart</span></div>
    </div>
    <div class="profile-card savis" onclick="window.__pick('savis')">
      <div class="avatar">S'</div>
      <div><h3 style="margin:0;">Savi's</h3><span style="color:#e5e7eb; font-size:13px;">Flexible Log</span></div>
    </div>
  `;
  window.__pick = (id) => { state.profile = id; renderToday(); window.__nav("today"); };
}

/* DAILY LOG (Only Today, Midnight Lock) */
function renderToday() {
  if(!state.profile) return renderHome();
  view.innerHTML = `<p style="text-align:center; padding:40px;">Loading...</p>`;
  unsubs.forEach(u=>u()); unsubs = [];
  
  const today = getToday();
  unsubs.push(onSnapshot(collection(db, "profiles", state.profile, "chapters"), (s) => {
    allChapters = s.docs.map(d => ({id: d.id, ...d.data()}));
    renderTodayUI();
  }));
  
  unsubs.push(onSnapshot(doc(db, "profiles", state.profile, "dailyLogs", today), (s) => {
    currentLog = s.exists() ? s.data() : { entries: {} };
    renderTodayUI();
  }));

  unsubs.push(onSnapshot(query(collection(db, "profiles", state.profile, "tasks"), where("status", "==", "pending")), (s) => {
    allPlans = s.docs.map(d => ({id: d.id, ...d.data()}));
    renderTodayUI();
  }));
}

function renderTodayUI() {
  const entries = currentLog.entries || {};
  const loggedChapters = allChapters.filter(c => entries[c.id]);
  const today = getToday();
  const todayPlans = allPlans.filter(t => t.date <= today);
  
  // Midnight Lock Logic
  const now = new Date();
  const isLocked = currentLog.locked || false; // Admin can lock
  const isMidnight = now.getHours() === 0 && now.getMinutes() === 0; // Basic check, actual lock is date-based

  view.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
      <h2 style="margin:0;">Daily Log</h2>
      <button class="btn btn-sm" onclick="window.__nav('home')">← Back</button>
    </div>

    ${isLocked ? `<p style="color:#ef4444; font-weight:bold; margin-bottom:15px;">🔒 This day is locked by Admin.</p>` : 
      `<button class="btn" style="margin-bottom:20px;" onclick="window.__openPicker()">+ Select Chapter to Log</button>`}

    <div class="main-box">
      <div class="box-header">
        <div><b style="font-size:16px; color:#3b82f6;">📅 ${today}</b> <span style="font-size:12px; color:#9ca3af; margin-left:10px;">(Today)</span></div>
        <span style="font-size:12px; color:#9ca3af;">${isLocked ? '🔒 Locked' : 'Editable'}</span>
      </div>
      <div class="box-body">
        ${loggedChapters.length === 0 ? '<p style="color:#6b7280; font-size:13px; text-align:center; padding:20px;">No chapters logged yet.</p>' : ''}
        ${loggedChapters.map(c => `
          <div class="inner-item">
            <div><b style="font-size:14px; color:#e5e7eb;">${c.name}</b><br><small style="color:#9ca3af;">${c.subject}</small></div>
            <div style="display:flex; gap:6px;">
              ${!isLocked ? `<button class="btn-sm" onclick="window.__openLog('${c.id}', '${c.name}')">Edit</button>
              <button class="btn-sm btn-danger" onclick="window.__removeLog('${c.id}')">Remove</button>` : `<span style="font-size:12px; color:#9ca3af;">Read-only</span>`}
            </div>
          </div>
        `).join("")}
      </div>
    </div>

    <div class="main-box">
      <div class="box-header"><div><b style="font-size:16px; color:#10b981;">🎯 Pending Plans</b></div></div>
      <div class="box-body">
        ${todayPlans.length === 0 ? '<p style="color:#6b7280; font-size:13px; text-align:center; padding:20px;">No pending tasks for today.</p>' : ''}
        ${todayPlans.map(t => `
          <div class="inner-item">
            <div><b style="font-size:14px; color:#e5e7eb;">${t.title}</b><br><small style="color:#9ca3af;">${t.date}</small></div>
            <button class="btn-sm btn-ok" onclick="window.__pickTask('${t.id}', '${t.title}')">Pick</button>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

window.__removeLog = async (chId) => {
  if(!confirm("Remove this chapter from today's log?")) return;
  const today = getToday();
  const logRef = doc(db, "profiles", state.profile, "dailyLogs", today);
  const snap = await getDoc(logRef);
  if(snap.exists()) {
    let log = snap.data();
    delete log.entries[chId];
    await setDoc(logRef, log, { merge: true });
  }
};

/* CHAPTER PICKER MODAL */
window.__openPicker = () => {
  document.getElementById("modalRoot").innerHTML = `
    <div class="modal" onclick="if(event.target===this)this.remove()">
      <div class="sheet">
        <h3 style="margin-top:0;">Select Chapter</h3>
        <input type="text" id="pickSearch" placeholder="🔍 Search chapters..." oninput="window.__filterPick(this.value)">
        <div id="pickList" style="max-height:50vh; overflow-y:auto; margin-top:15px;">
          ${renderPickList()}
        </div>
      </div>
    </div>
  `;
  window.__filterPick = (val) => {
    let filtered = allChapters.filter(c => c.name.toLowerCase().includes(val.toLowerCase()));
    document.getElementById("pickList").innerHTML = filtered.map(c => `
      <div class="inner-item" style="padding:10px;">
        <div><b style="font-size:14px;">${c.name}</b><br><small style="color:#9ca3af;">${c.subject}</small></div>
        <button class="btn-sm" onclick="window.__openLog('${c.id}', '${c.name}', true)">Select</button>
      </div>
    `).join("");
  };
};

function renderPickList() {
  return allChapters.map(c => `
    <div class="inner-item" style="padding:10px;">
      <div><b style="font-size:14px;">${c.name}</b><br><small style="color:#9ca3af;">${c.subject}</small></div>
      <button class="btn-sm" onclick="window.__openLog('${c.id}', '${c.name}', true)">Select</button>
    </div>
  `).join("");
}

/* LOG MODAL */
window.__openLog = (id, name, fromPicker = false) => {
  if(fromPicker) document.getElementById("modalRoot").innerHTML = "";
  
  const existing = currentLog.entries?.[id] || {};
  const src = existing.source || "NCERT";
  const pyqDone = existing.pyq?.done || false;
  const pyqNote = existing.pyq?.note || "";
  const sumDone = existing.summary?.done || false;
  const sumNote = existing.summary?.note || "";

  document.getElementById("modalRoot").innerHTML += `
    <div class="modal" onclick="if(event.target===this)this.remove()">
      <div class="sheet">
        <h3 style="margin-top:0; margin-bottom:20px;">${name}</h3>
        <label style="color:#9ca3af; font-size:13px; margin-bottom:6px; display:block;">Source Studied</label>
        <select id="src" style="margin-bottom:15px;">
          <option ${src==="NCERT"?"selected":""}>NCERT</option>
          <option ${src==="Notes"?"selected":""}>Notes</option>
          <option ${src==="Both"?"selected":""}>Both</option>
        </select>
        <div class="label-row">PYQ Done? <div class="toggle ${pyqDone?"on":""}" onclick="this.classList.toggle('on')" id="togPyq"></div></div>
        <input type="text" id="notePyq" placeholder="PYQ notes" value="${pyqNote}" style="margin-bottom:15px;">
        <div class="label-row">Summary Done? <div class="toggle ${sumDone?"on":""}" onclick="this.classList.toggle('on')" id="togSum"></div></div>
        <input type="text" id="noteSum" placeholder="Summary notes" value="${sumNote}" style="margin-bottom:20px;">
        <button class="btn" onclick="window.__saveLog('${id}')">💾 Save</button>
        <button class="btn" style="background:#374151; margin-top:10px;" onclick="document.getElementById('modalRoot').innerHTML=''">Cancel</button>
      </div>
    </div>`;
};

window.__saveLog = async (chId) => {
  const today = getToday();
  const logRef = doc(db, "profiles", state.profile, "dailyLogs", today);
  const snap = await getDoc(logRef);
  let log = snap.exists() ? snap.data() : { entries: {} };
  
  log.entries[chId] = { 
    source: document.getElementById("src").value, 
    pyq: {done: document.getElementById("togPyq").classList.contains("on"), note: document.getElementById("notePyq").value}, 
    summary: {done: document.getElementById("togSum").classList.contains("on"), note: document.getElementById("noteSum").value} 
  };
  
  await setDoc(logRef, log, { merge: true });
  document.getElementById("modalRoot").innerHTML = "";
};

/* TASKS MANAGEMENT */
function renderTasks() {
  if(!state.profile) return renderHome();
  view.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
      <h2 style="margin:0;">Task Planner</h2>
      <button class="btn btn-sm" onclick="window.__nav('home')">← Back</button>
    </div>
    <button class="btn" style="margin-bottom:20px;" onclick="window.__openAddPlan()">+ Add New Plan</button>
    <div class="main-box">
      <div class="box-header"><div><b style="font-size:16px;">All Planned Tasks</b></div></div>
      <div class="box-body" id="planList">Loading...</div>
    </div>
  `;
  
  window.__openAddPlan = () => {
    document.getElementById("modalRoot").innerHTML = `
      <div class="modal" onclick="if(event.target===this)this.remove()">
        <div class="sheet">
          <h3 style="margin-top:0;">Add New Plan</h3>
          <input type="text" id="planTitle" placeholder="Task description...">
          <input type="date" id="planDate">
          <button class="btn" onclick="window.__savePlan()">Save Plan</button>
        </div>
      </div>`;
  };
  
  window.__savePlan = async () => {
    const title = document.getElementById("planTitle").value;
    const dateInput = document.getElementById("planDate").value;
    if(!title || !dateInput) return alert("Enter title & date");
    const formattedDate = dateInput.split("-").reverse().join("-");
    await addDoc(collection(db, "profiles", state.profile, "tasks"), {
      title, date: formattedDate, status: "pending", createdAt: Date.now()
    });
    document.getElementById("modalRoot").innerHTML = "";
  };

  onSnapshot(collection(db, "profiles", state.profile, "tasks"), snap => {
    const tasks = snap.docs.map(d => ({id: d.id, ...d.data()})).sort((a,b) => a.date.localeCompare(b.date));
    document.getElementById("planList").innerHTML = tasks.length === 0 ? '<p style="color:#6b7280; font-size:13px; text-align:center;">No plans yet.</p>' : tasks.map(t => `
      <div class="inner-item">
        <div style="text-decoration: ${t.status === 'done' ? 'line-through' : 'none'}; opacity: ${t.status === 'done' ? 0.5 : 1};">
          <b style="font-size:14px;">${t.title}</b><br><small style="color:#9ca3af;">${t.date}</small>
        </div>
        <div style="display:flex; gap:6px;">
          ${t.status === "pending" ? `<button class="btn-sm btn-ok" onclick="window.__markDone('${t.id}')">Done</button>` : `<span style="color:#10b981; font-weight:bold; font-size:13px;">✓</span>`}
          <button class="btn-sm btn-danger" onclick="window.__delPlan('${t.id}')">Del</button>
        </div>
      </div>
    `).join("");
  });
  
  window.__markDone = async (id) => { await updateDoc(doc(db, "profiles", state.profile, "tasks", id), { status: "done" }); };
  window.__delPlan = async (id) => { if(confirm("Delete this plan?")) await deleteDoc(doc(db, "profiles", state.profile, "tasks", id)); };
}

/* PICK TASK TO DAILY LOG */
window.__pickTask = async (taskId, taskTitle) => {
  document.getElementById("modalRoot").innerHTML = `
    <div class="modal" onclick="if(event.target===this)this.remove()">
      <div class="sheet">
        <h3 style="margin-top:0;">Pick Task: ${taskTitle}</h3>
        <p style="color:#9ca3af; font-size:13px; margin-bottom:15px;">Is task ko kaunse chapter me log karna hai?</p>
        <input type="text" id="pickSearch" placeholder="🔍 Search chapters..." oninput="window.__filterPickTask(this.value)">
        <div id="pickListTask" style="max-height:50vh; overflow-y:auto;">${renderPickListTask(taskId, taskTitle)}</div>
      </div>
    </div>`;
  
  window.__filterPickTask = (val) => {
    let filtered = allChapters.filter(c => c.name.toLowerCase().includes(val.toLowerCase()));
    document.getElementById("pickListTask").innerHTML = renderPickListTask(taskId, taskTitle, filtered);
  };
};

function renderPickListTask(taskId, taskTitle, filtered = allChapters) {
  return filtered.map(c => `
    <div class="inner-item" style="padding:10px;">
      <div><b style="font-size:14px;">${c.name}</b></div>
      <button class="btn-sm" onclick="window.__attachTaskToChapter('${taskId}', '${c.id}', '${taskTitle}')">Select</button>
    </div>
  `).join("");
}

window.__attachTaskToChapter = async (tId, chId, tTitle) => {
  const today = getToday();
  const logRef = doc(db, "profiles", state.profile, "dailyLogs", today);
  const snap = await getDoc(logRef);
  let log = snap.exists() ? snap.data() : { entries: {} };
  
  log.entries[chId] = { 
    source: "Task", 
    pyq: {done: false, note: ""}, 
    summary: {done: false, note: ""},
    extra: tTitle 
  };
  await setDoc(logRef, log, { merge: true });

  await updateDoc(doc(db, "profiles", state.profile, "tasks", tId), { status: "done" });
  document.getElementById("modalRoot").innerHTML = "";
  alert("✅ Task Picked & Logged!");
};

/* HISTORY VIEW */
function renderHistory() {
  if(!state.profile) return renderHome();
  view.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
      <h2 style="margin:0;">History Logs</h2>
      <button class="btn btn-sm" onclick="window.__nav('home')">← Back</button>
    </div>
    <div id="historyList"><p style="text-align:center;">Loading...</p></div>
  `;
  
  onSnapshot(collection(db, "profiles", state.profile, "dailyLogs"), snap => {
    const docs = snap.docs.sort((a,b) => b.id.localeCompare(a.id)); // Most recent first
    document.getElementById("historyList").innerHTML = docs.length === 0 ? '<p style="text-align:center; color:#9ca3af;">No history found.</p>' : docs.map(doc => {
      const data = doc.data();
      const entries = data.entries || {};
      const chapterNames = Object.keys(entries).map(chId => {
        const ch = allChapters.find(c => c.id === chId);
        return ch ? ch.name : "Unknown Chapter";
      });
      return `
        <div class="main-box" style="cursor:pointer;" onclick="window.__viewPastLog('${doc.id}')">
          <div class="box-header">
            <div><b style="font-size:15px; color:#3b82f6;">📅 ${doc.id}</b></div>
            <div style="font-size:12px; color:#9ca3af;">${chapterNames.length} chapters logged</div>
          </div>
        </div>
      `;
    }).join("");
  });
}

window.__viewPastLog = async (date) => {
  const snap = await getDoc(doc(db, "profiles", state.profile, "dailyLogs", date));
  if(!snap.exists()) return;
  const data = snap.data();
  const entries = data.entries || {};
  
  document.getElementById("modalRoot").innerHTML = `
    <div class="modal" onclick="if(event.target===this)this.remove()">
      <div class="sheet">
        <h3 style="margin-top:0;">Log for ${date}</h3>
        ${Object.keys(entries).length === 0 ? '<p>No entries.</p>' : Object.keys(entries).map(chId => {
          const ch = allChapters.find(c => c.id === chId);
          const e = entries[chId];
          return `
            <div class="inner-item" style="flex-direction:column; align-items:flex-start; gap:5px;">
              <b style="color:#3b82f6;">${ch ? ch.name : 'Unknown'}</b>
              <div style="font-size:13px; color:#9ca3af;">Source: ${e.source || 'N/A'}</div>
              ${e.pyq?.done ? `<div style="font-size:13px; color:#10b981;">PYQ Done: ${e.pyq.note || ''}</div>` : ''}
              ${e.summary?.done ? `<div style="font-size:13px; color:#10b981;">Summary Done: ${e.summary.note || ''}</div>` : ''}
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;
};