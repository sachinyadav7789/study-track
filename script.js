import { db } from "./firebase-config.js";
import { doc, getDoc, getDocs, collection, onSnapshot, setDoc, addDoc, deleteDoc, updateDoc, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const state = { profile: null, todayDate: getToday() }; // Date track karega
const view = document.getElementById("view");
let allChapters = [], currentLog = { entries: {} }, allPlans = [];
let unsubs = [];

function getToday() { 
  let d = new Date(); 
  // YYYY-MM-DD format me return karega (Firestore sort ke liye best)
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2, '0') + "-" + String(d.getDate()).padStart(2, '0');
}

/* 🍞 CUSTOM TOAST */
function showToast(message) {
  let container = document.getElementById("toast-container");
  if(!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = "toast-msg";
  toast.innerHTML = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

/* 🔐 LOCK SCREEN */
let codeBuf = ""; 
const dots = document.getElementById("dots");
const keypadEl = document.getElementById("keypad");

function renderKeypad() {
  if(!keypadEl) return;
  keypadEl.innerHTML = "";
  ["1","2","3","4","5","6","7","8","9","⌫","0","✓"].forEach(k => {
    let b = document.createElement("div"); 
    b.className = "key"; 
    b.textContent = k;
    b.onclick = () => {
      if(k === "⌫") codeBuf = codeBuf.slice(0,-1);
      else if(k === "✓") return checkCode();
      else if(codeBuf.length < 6) codeBuf += k;
      
      if(dots) [...dots.children].forEach((d,i) => d.classList.toggle("filled", i < codeBuf.length));
      if(codeBuf.length === 6) setTimeout(checkCode, 150);
    };
    keypadEl.appendChild(b);
  });
}

document.addEventListener("DOMContentLoaded", () => {
    renderKeypad();
});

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
      codeBuf = ""; 
      if(dots) [...dots.children].forEach(d => d.classList.remove("filled"));
      document.getElementById("lockMsg").textContent = "❌ Arey! Galat Code";
    }
  } catch(e) { 
    document.getElementById("lockMsg").textContent = "⚠️ Network issue"; 
  }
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
    <h2 style="margin-bottom:24px; font-size:26px; font-weight:600;">Hi, Savi 👋</h2>
    <div class="profile-card savi" id="btn-pick-savi">
      <div class="avatar">S</div>
      <div><h3 style="margin:0; font-size:18px;">Savi</h3><span style="color:var(--text-muted); font-size:14px;">Master Chart</span></div>
    </div>
    <div class="profile-card savis" id="btn-pick-savis">
      <div class="avatar">S'</div>
      <div><h3 style="margin:0; font-size:18px;">Savi's</h3><span style="color:var(--text-muted); font-size:14px;">Flexible Log</span></div>
    </div>
  `;
  document.getElementById("btn-pick-savi").onclick = () => { state.profile = 'savi'; renderToday(); window.__nav("today"); };
  document.getElementById("btn-pick-savis").onclick = () => { state.profile = 'savis'; renderToday(); window.__nav("today"); };
}

/* DAILY LOG */
function renderToday() {
  if(!state.profile) return renderHome();
  
  // Har baar check karo ki date change hui hai ya nahi (12 AM Lock Logic)
  state.todayDate = getToday(); 

  view.innerHTML = `<p style="text-align:center; padding:40px; color:var(--text-muted);">Loading...</p>`;
  unsubs.forEach(u=>u()); unsubs = [];
  
  unsubs.push(onSnapshot(collection(db, "profiles", state.profile, "chapters"), (s) => {
    allChapters = s.docs.map(d => ({id: d.id, ...d.data()}));
    renderTodayUI();
  }));
  
  unsubs.push(onSnapshot(doc(db, "profiles", state.profile, "dailyLogs", state.todayDate), (s) => {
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
  const todayPlans = allPlans.filter(t => t.date <= state.todayDate);

  view.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px;">
      <h2 style="margin:0; font-size:24px;">Aaj ka Padhai 📚</h2>
      <button class="btn btn-sm" style="background:var(--glass); box-shadow:none; border:1px solid var(--glass-border);" id="btn-back-home">← Back</button>
    </div>

    <button class="btn" style="margin-bottom:24px;" id="btn-add-chapters">+ Naya Chapter Add karo</button>

    <div class="main-box">
      <div class="box-header">
        <div><b style="font-size:16px;">Aaj kya padha?</b></div>
        <span style="font-size:13px; color:var(--text-muted);">${state.todayDate}</span>
      </div>
      <div class="box-body" id="logged-chapters-list">
        ${loggedChapters.length === 0 ? '<p style="color:var(--text-muted); font-size:14px; text-align:center; padding:10px;">Kuch nahi padha abhi tak? 😴</p>' : ''}
      </div>
    </div>

    <div class="main-box">
      <div class="box-header"><div><b style="font-size:16px; color:var(--ok);">Kal ke Tasks (Pending)</b></div></div>
      <div class="box-body" id="pending-tasks-list">
        ${todayPlans.length === 0 ? '<p style="color:var(--text-muted); font-size:14px; text-align:center; padding:10px;">Koi task pending nahi hai.</p>' : ''}
      </div>
    </div>
  `;

  document.getElementById("btn-back-home").onclick = () => window.__nav('home');
  document.getElementById("btn-add-chapters").onclick = window.__openMultiPicker;

  const listEl = document.getElementById("logged-chapters-list");
  loggedChapters.forEach(c => {
    const item = document.createElement("div");
    item.className = "inner-item";
    item.innerHTML = `<div><b style="font-size:15px;">${c.name}</b><br><small style="color:var(--text-muted);">${c.subject}</small></div>`;
    
    const btnGroup = document.createElement("div");
    btnGroup.style.display = "flex";
    btnGroup.style.gap = "8px";
    
    const editBtn = document.createElement("button");
    editBtn.className = "btn-sm";
    editBtn.textContent = "Edit";
    editBtn.onclick = () => window.__openLog(c.id, c.name);
    
    const delBtn = document.createElement("button");
    delBtn.className = "btn-sm btn-danger";
    delBtn.textContent = "Remove";
    delBtn.onclick = () => window.__removeLog(c.id);
    
    btnGroup.appendChild(editBtn);
    btnGroup.appendChild(delBtn);
    item.appendChild(btnGroup);
    listEl.appendChild(item);
  });

  const tasksEl = document.getElementById("pending-tasks-list");
  todayPlans.forEach(t => {
    const item = document.createElement("div");
    item.className = "inner-item";
    item.innerHTML = `<div><b style="font-size:15px;">${t.title}</b><br><small style="color:var(--text-muted);">${t.date}</small></div>`;
    
    const pickBtn = document.createElement("button");
    pickBtn.className = "btn-sm btn-ok";
    pickBtn.textContent = "Pick";
    pickBtn.onclick = () => window.__pickTask(t.id, t.title);
    
    item.appendChild(pickBtn);
    tasksEl.appendChild(item);
  });
}

// 🔥 REMOVE LOG (Real-time fix)
window.__removeLog = async (chId) => {
  if(!confirm("Pakka remove karna hai?")) return;
  const logRef = doc(db, "profiles", state.profile, "dailyLogs", state.todayDate);
  const snap = await getDoc(logRef);
  if(snap.exists()) {
    let log = snap.data();
    delete log.entries[chId];
    await setDoc(logRef, log, { merge: true });
    showToast("🗑️ Hata diya! Wapas padhna ho toh add kar lena.");
    // Real-time onSnapshot se auto update ho jayega UI
  }
};

/* MULTI-SELECT PICKER */
window.__openMultiPicker = () => {
  let selected = new Set();
  const renderList = (search = "") => {
    let filtered = allChapters.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));
    if(filtered.length === 0) return `<p style="text-align:center; color:var(--text-muted); padding:20px;">Kuch nahi mila.</p>`;
    return filtered.map(c => `
      <div class="cb-wrapper ${selected.has(c.id)?'active':''}" data-id="${c.id}">
        <div class="cb-box">${selected.has(c.id)?'✓':''}</div>
        <div style="flex:1;"><b style="font-size:15px;">${c.name}</b><br><small style="color:var(--text-muted);">${c.subject}</small></div>
      </div>
    `).join("");
  };

  document.getElementById("modalRoot").innerHTML = `
    <div class="modal" onclick="if(event.target===this)this.remove()">
      <div class="sheet">
        <h3 style="margin-top:0; font-size:20px;">Chapters Select karo</h3>
        <input type="text" id="multiSearch" placeholder="🔍 Chapter dhundho...">
        <div id="multiList" style="max-height:50vh; overflow-y:auto; margin-top:16px;">
          ${renderList()}
        </div>
        <button class="btn" style="margin-top:20px;" id="btn-confirm-multi">Aage badho (Fill Details) →</button>
        <button class="btn" style="background:var(--glass); margin-top:12px; box-shadow:none; border:1px solid var(--glass-border);" id="btn-cancel-multi">Cancel</button>
      </div>
    </div>
  `;

  document.getElementById("multiSearch").oninput = (e) => {
    document.getElementById("multiList").innerHTML = renderList(e.target.value);
    attachListEvents();
  };

  const attachListEvents = () => {
    document.querySelectorAll(".cb-wrapper").forEach(wrapper => {
      wrapper.onclick = () => {
        const id = wrapper.dataset.id;
        if(selected.has(id)) selected.delete(id); else selected.add(id);
        wrapper.classList.toggle('active');
        wrapper.querySelector('.cb-box').textContent = selected.has(id) ? '✓' : '';
      };
    });
  };
  attachListEvents();

  document.getElementById("btn-cancel-multi").onclick = () => document.getElementById("modalRoot").innerHTML = "";
  document.getElementById("btn-confirm-multi").onclick = () => {
    if(selected.size === 0) return showToast("😅 Ek toh select karo yaar!");
    document.getElementById("modalRoot").innerHTML = "";
    window.__openBulkForm(Array.from(selected));
  };
};

/* BULK FORM */
window.__openBulkForm = (ids) => {
  const formHTML = ids.map(id => {
    const ch = allChapters.find(c => c.id === id);
    if(!ch) return "";
    return `
      <div class="chapter-form-box" data-id="${id}">
        <h4>${ch.name}</h4>
        <div class="form-grid">
          <div>
            <label style="color:var(--text-muted); font-size:13px; margin-bottom:6px; display:block;">Kaha se padha? (Source)</label>
            <select class="src-select" style="margin-bottom:10px;">
              <option>NCERT</option><option>Notes</option><option>Both</option><option>Revision</option><option>Other</option>
            </select>
            <input type="text" class="src-other" placeholder="Aur kuch? (Custom)" style="display:none; margin-bottom:10px;">
          </div>
          <div class="label-row" style="margin-bottom:6px;">PYQ kiya? 📝
            <div class="toggle toggle-pyq"><span class="toggle-text">Nahi</span></div>
          </div>
          <input type="text" class="pyq-note" placeholder="Kya kiya? (Notes)" style="margin-bottom:10px;">
          
          <div class="label-row" style="margin-bottom:6px;">Summary banaya? 📋
            <div class="toggle toggle-sum"><span class="toggle-text">Nahi</span></div>
          </div>
          <input type="text" class="sum-note" placeholder="Summary details...">
        </div>
      </div>
    `;
  }).join("");

  document.getElementById("modalRoot").innerHTML = `
    <div class="modal">
      <div class="sheet">
        <h3 style="margin-top:0; margin-bottom:20px; font-size:20px;">Details fill karo</h3>
        <div style="max-height:65vh; overflow-y:auto; padding-right:5px;">
          ${formHTML}
        </div>
        <button class="btn" style="margin-top:20px;" id="btn-save-bulk">💾 Ruk jaa... save karta hu</button>
        <button class="btn" style="background:var(--glass); margin-top:12px; box-shadow:none; border:1px solid var(--glass-border);" id="btn-cancel-bulk">Cancel</button>
      </div>
    </div>
  `;

  document.querySelectorAll(".chapter-form-box").forEach(box => {
    const sel = box.querySelector(".src-select");
    const other = box.querySelector(".src-other");
    sel.onchange = () => other.style.display = sel.value === "Other" ? "block" : "none";
    
    const pyqTog = box.querySelector(".toggle-pyq");
    pyqTog.onclick = () => {
      pyqTog.classList.toggle("on");
      pyqTog.querySelector(".toggle-text").innerText = pyqTog.classList.contains("on") ? "Haan" : "Nahi";
    };
    
    const sumTog = box.querySelector(".toggle-sum");
    sumTog.onclick = () => {
      sumTog.classList.toggle("on");
      sumTog.querySelector(".toggle-text").innerText = sumTog.classList.contains("on") ? "Haan" : "Nahi";
    };
  });

  document.getElementById("btn-cancel-bulk").onclick = () => document.getElementById("modalRoot").innerHTML = "";
  document.getElementById("btn-save-bulk").onclick = async () => {
    const logRef = doc(db, "profiles", state.profile, "dailyLogs", state.todayDate);
    const snap = await getDoc(logRef);
    let log = snap.exists() ? snap.data() : { entries: {} };

    document.querySelectorAll(".chapter-form-box").forEach(box => {
      const id = box.dataset.id;
      const srcSel = box.querySelector(".src-select");
      const srcOther = box.querySelector(".src-other");
      const pyqTog = box.querySelector(".toggle-pyq");
      const pyqNote = box.querySelector(".pyq-note");
      const sumTog = box.querySelector(".toggle-sum");
      const sumNote = box.querySelector(".sum-note");

      log.entries[id] = {
        source: srcSel.value,
        customSource: srcSel.value === "Other" ? srcOther.value : "",
        pyq: { done: pyqTog.classList.contains("on"), note: pyqNote.value },
        summary: { done: sumTog.classList.contains("on"), note: sumNote.value }
      };
    });

    await setDoc(logRef, log, { merge: true });
    document.getElementById("modalRoot").innerHTML = "";
    showToast("✨ Haan shai h, aaj tu giye kaam se padti ni h na... ruk tu. Save ho gaya! 🚀");
  };
};

/* EDIT SINGLE CHAPTER */
window.__openLog = (id, name) => {
  const existing = currentLog.entries?.[id] || {};
  const src = existing.source || "NCERT";
  const isOther = src === "Other";
  const pyqDone = existing.pyq?.done || false;
  const sumDone = existing.summary?.done || false;

  document.getElementById("modalRoot").innerHTML = `
    <div class="modal" onclick="if(event.target===this)this.remove()">
      <div class="sheet">
        <h3 style="margin-top:0; margin-bottom:24px; font-size:22px;">${name}</h3>
        <label style="color:var(--text-muted); font-size:14px; margin-bottom:8px; display:block;">Kaha se padha? (Source)</label>
        <select id="src" style="margin-bottom:12px;">
          <option ${src==="NCERT"?"selected":""}>NCERT</option>
          <option ${src==="Notes"?"selected":""}>Notes</option>
          <option ${src==="Both"?"selected":""}>Both</option>
          <option ${src==="Revision"?"selected":""}>Revision</option>
          <option ${src==="Other"?"selected":""}>Other</option>
        </select>
        <input type="text" id="otherSrc" placeholder="Aur kuch?" value="${isOther?existing.customSource||"":""}" style="display:${isOther?'block':'none'}; margin-bottom:16px;">
        
        <div class="label-row">PYQ kiya? 📝 <div class="toggle ${pyqDone?"on":""}" id="togPyq"><span class="toggle-text">${pyqDone?'Haan':'Nahi'}</span></div></div>
        <input type="text" id="notePyq" placeholder="Kya kiya? (Notes)" value="${existing.pyq?.note||""}" style="margin-bottom:20px;">
        
        <div class="label-row">Summary banaya? 📋 <div class="toggle ${sumDone?"on":""}" id="togSum"><span class="toggle-text">${sumDone?'Haan':'Nahi'}</span></div></div>
        <input type="text" id="noteSum" placeholder="Summary details..." value="${existing.summary?.note||""}" style="margin-bottom:24px;">
        
        <button class="btn" id="btn-save-single">💾 Ruk jaa... save karta hu</button>
        <button class="btn" style="background:var(--glass); margin-top:12px; box-shadow:none; border:1px solid var(--glass-border);" onclick="document.getElementById('modalRoot').innerHTML=''">Cancel</button>
      </div>
    </div>`;

  document.getElementById("src").onchange = (e) => {
    document.getElementById("otherSrc").style.display = e.target.value === 'Other' ? 'block' : 'none';
  };
  
  const pyqTog = document.getElementById("togPyq");
  pyqTog.onclick = () => {
    pyqTog.classList.toggle("on");
    pyqTog.querySelector(".toggle-text").innerText = pyqTog.classList.contains("on") ? "Haan" : "Nahi";
  };
  
  const sumTog = document.getElementById("togSum");
  sumTog.onclick = () => {
    sumTog.classList.toggle("on");
    sumTog.querySelector(".toggle-text").innerText = sumTog.classList.contains("on") ? "Haan" : "Nahi";
  };

  document.getElementById("btn-save-single").onclick = async () => {
    const logRef = doc(db, "profiles", state.profile, "dailyLogs", state.todayDate);
    const snap = await getDoc(logRef);
    let log = snap.exists() ? snap.data() : { entries: {} };
    
    const srcVal = document.getElementById("src").value;
    const customSource = srcVal === "Other" ? document.getElementById("otherSrc").value : "";
    
    log.entries[id] = { 
      source: srcVal, customSource,
      pyq: {done: document.getElementById("togPyq").classList.contains("on"), note: document.getElementById("notePyq").value}, 
      summary: {done: document.getElementById("togSum").classList.contains("on"), note: document.getElementById("noteSum").value} 
    };
    
    await setDoc(logRef, log, { merge: true });
    document.getElementById("modalRoot").innerHTML = "";
    showToast("✨ Haan shai h, aaj tu giye kaam se padti ni h na... ruk tu. Save ho gaya! 🚀");
  };
};

/* TASKS & HISTORY */
function renderTasks() {
  if(!state.profile) return renderHome();
  view.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px;">
      <h2 style="margin:0; font-size:24px;">Aaj ke Tasks 🎯</h2>
      <button class="btn btn-sm" style="background:var(--glass); box-shadow:none; border:1px solid var(--glass-border);" id="btn-back-home-2">← Back</button>
    </div>
    <button class="btn" style="margin-bottom:24px;" id="btn-add-plan">+ Naya Task Add karo</button>
    <div class="main-box">
      <div class="box-header"><div><b style="font-size:16px;">Saare Tasks</b></div></div>
      <div class="box-body" id="planList">Loading...</div>
    </div>
  `;
  
  document.getElementById("btn-back-home-2").onclick = () => window.__nav('home');
  document.getElementById("btn-add-plan").onclick = () => {
    document.getElementById("modalRoot").innerHTML = `
      <div class="modal" onclick="if(event.target===this)this.remove()">
        <div class="sheet">
          <h3 style="margin-top:0; font-size:20px;">Naya Task kya hai?</h3>
          <input type="text" id="planTitle" placeholder="Task description...">
          <input type="date" id="planDate">
          <button class="btn" id="btn-save-plan">Save Task</button>
          <button class="btn" style="background:var(--glass); margin-top:12px; box-shadow:none; border:1px solid var(--glass-border);" onclick="document.getElementById('modalRoot').innerHTML=''">Cancel</button>
        </div>
      </div>`;
      
    document.getElementById("btn-save-plan").onclick = async () => {
      const title = document.getElementById("planTitle").value;
      const dateInput = document.getElementById("planDate").value;
      if(!title || !dateInput) return showToast("✋ Naam aur date toh dalo!");
      const formattedDate = dateInput.split("-").reverse().join("-");
      await addDoc(collection(db, "profiles", state.profile, "tasks"), {
        title, date: formattedDate, status: "pending", createdAt: Date.now()
      });
      document.getElementById("modalRoot").innerHTML = "";
      showToast("🎯 Naya Task set ho gaya!");
    };
  };

  onSnapshot(collection(db, "profiles", state.profile, "tasks"), snap => {
    const tasks = snap.docs.map(d => ({id: d.id, ...d.data()})).sort((a,b) => a.date.localeCompare(b.date));
    const listEl = document.getElementById("planList");
    listEl.innerHTML = tasks.length === 0 ? '<p style="color:var(--text-muted); font-size:14px; text-align:center;">Koi task nahi hai.</p>' : '';
    
    tasks.forEach(t => {
      const item = document.createElement("div");
      item.className = "inner-item";
      item.innerHTML = `<div style="text-decoration: ${t.status === 'done' ? 'line-through' : 'none'}; opacity: ${t.status === 'done' ? 0.5 : 1};">
          <b style="font-size:15px;">${t.title}</b><br><small style="color:var(--text-muted);">${t.date}</small>
        </div>`;
      
      const btnGroup = document.createElement("div");
      btnGroup.style.display = "flex";
      btnGroup.style.gap = "8px";
      
      if(t.status === "pending") {
        const doneBtn = document.createElement("button");
        doneBtn.className = "btn-sm btn-ok";
        doneBtn.textContent = "Done";
        doneBtn.onclick = async () => { 
          await updateDoc(doc(db, "profiles", state.profile, "tasks", t.id), { status: "done" }); 
          showToast("✅ Kaam ho gaya! Shabash.");
        };
        btnGroup.appendChild(doneBtn);
      } else {
        btnGroup.innerHTML += `<span style="color:var(--ok); font-weight:bold; font-size:13px; display:flex; align-items:center;">✓</span>`;
      }
      
      const delBtn = document.createElement("button");
      delBtn.className = "btn-sm btn-danger";
      delBtn.textContent = "Del";
      delBtn.onclick = async () => { 
        if(confirm("Delete this task?")) {
          await deleteDoc(doc(db, "profiles", state.profile, "tasks", t.id)); 
          showToast("🗑️ Task delete ho gaya.");
        }
      };
      btnGroup.appendChild(delBtn);
      
      item.appendChild(btnGroup);
      listEl.appendChild(item);
    });
  });
}

window.__pickTask = async (taskId, taskTitle) => {
  document.getElementById("modalRoot").innerHTML = `
    <div class="modal" onclick="if(event.target===this)this.remove()">
      <div class="sheet">
        <h3 style="margin-top:0; font-size:20px;">Pick Task: ${taskTitle}</h3>
        <p style="color:var(--text-muted); font-size:14px; margin-bottom:16px;">Kis chapter me log karna hai?</p>
        <input type="text" id="pickSearch" placeholder="🔍 Search...">
        <div id="pickListTask" style="max-height:50vh; overflow-y:auto;"></div>
      </div>
    </div>`;
  
  const renderTaskChapters = (val = "") => {
    let filtered = allChapters.filter(c => c.name.toLowerCase().includes(val.toLowerCase()));
    const el = document.getElementById("pickListTask");
    el.innerHTML = filtered.map(c => `
      <div class="inner-item" style="padding:14px; margin-bottom:10px;">
        <div><b style="font-size:15px;">${c.name}</b></div>
        <button class="btn-sm btn-ok" data-cid="${c.id}">Select</button>
      </div>
    `).join("");
    
    el.querySelectorAll(".btn-ok").forEach(btn => {
      btn.onclick = () => window.__attachTaskToChapter(taskId, btn.dataset.cid, taskTitle);
    });
  };
  
  renderTaskChapters();
  document.getElementById("pickSearch").oninput = (e) => renderTaskChapters(e.target.value);
};

window.__attachTaskToChapter = async (tId, chId, tTitle) => {
  const logRef = doc(db, "profiles", state.profile, "dailyLogs", state.todayDate);
  const snap = await getDoc(logRef);
  let log = snap.exists() ? snap.data() : { entries: {} };
  
  log.entries[chId] = { 
    source: "Task", pyq: {done: false, note: ""}, summary: {done: false, note: ""}, extra: tTitle 
  };
  await setDoc(logRef, log, { merge: true });
  await updateDoc(doc(db, "profiles", state.profile, "tasks", tId), { status: "done" });
  document.getElementById("modalRoot").innerHTML = "";
  showToast("🎯 Task Pick ho gaya! Ab padh lo.");
};

function renderHistory() {
  if(!state.profile) return renderHome();
  view.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px;">
      <h2 style="margin:0; font-size:24px;">Purani Yaadein 📅</h2>
      <button class="btn btn-sm" style="background:var(--glass); box-shadow:none; border:1px solid var(--glass-border);" id="btn-back-home-3">← Back</button>
    </div>
    <div id="historyList"><p style="text-align:center; color:var(--text-muted);">Loading...</p></div>
  `;
  
  document.getElementById("btn-back-home-3").onclick = () => window.__nav('home');
  
  onSnapshot(collection(db, "profiles", state.profile, "dailyLogs"), snap => {
    const docs = snap.docs.sort((a,b) => b.id.localeCompare(a.id));
    const listEl = document.getElementById("historyList");
    listEl.innerHTML = docs.length === 0 ? '<p style="text-align:center; color:var(--text-muted);">Koi history nahi hai.</p>' : '';
    
    docs.forEach(doc => {
      const data = doc.data();
      const entries = data.entries || {};
      
      const box = document.createElement("div");
      box.className = "main-box";
      box.style.marginBottom = "12px";
      box.innerHTML = `
        <div class="box-header" style="padding:16px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <b style="font-size:16px;">📅 ${doc.id}</b>
            <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">${Object.keys(entries).length} chapters padhe</div>
          </div>
        </div>
      `;
      
      const viewBtn = document.createElement("button");
      viewBtn.className = "btn-sm";
      viewBtn.textContent = "View Details";
      viewBtn.onclick = () => window.__viewPastLog(doc.id);
      
      box.querySelector(".box-header").appendChild(viewBtn);
      listEl.appendChild(box);
    });
  });
}

window.__viewPastLog = async (date) => {
  const snap = await getDoc(doc(db, "profiles", state.profile, "dailyLogs", date));
  if(!snap.exists()) return;
  const entries = snap.data().entries || {};
  
  const contentHtml = Object.keys(entries).length === 0 ? '<p style="color:var(--text-muted);">No entries.</p>' : Object.keys(entries).map(chId => {
    const ch = allChapters.find(c => c.id === chId);
    const e = entries[chId];
    const srcText = e.source === "Other" ? e.customSource : e.source;
    return `
      <div class="inner-item" style="flex-direction:column; align-items:flex-start; gap:8px; margin-bottom:12px;">
        <b style="color:var(--primary); font-size:16px;">${ch ? ch.name : 'Unknown'}</b>
        <div style="font-size:14px; color:var(--text-muted);">📖 Source: ${srcText || 'N/A'}</div>
        ${e.pyq?.done ? `<div style="font-size:14px; color:var(--ok);">✅ PYQ kiya: ${e.pyq.note || 'Haan'}</div>` : `<div style="font-size:14px; color:var(--text-muted);">⏳ PYQ nahi kiya</div>`}
        ${e.summary?.done ? `<div style="font-size:14px; color:var(--ok);">✅ Summary banaya: ${e.summary.note || 'Haan'}</div>` : `<div style="font-size:14px; color:var(--text-muted);">⏳ Summary nahi banaya</div>`}
        ${e.extra ? `<div style="font-size:14px; color:var(--primary);">📝 Task: ${e.extra}</div>` : ''}
      </div>
    `;
  }).join("");

  document.getElementById("modalRoot").innerHTML = `
    <div class="modal" onclick="if(event.target===this)this.remove()">
      <div class="sheet">
        <h3 style="margin-top:0; font-size:20px; margin-bottom:20px;">Log for ${date}</h3>
        ${contentHtml}
        <button class="btn" style="background:var(--glass); margin-top:16px; box-shadow:none; border:1px solid var(--glass-border);" onclick="document.getElementById('modalRoot').innerHTML=''">Band karo</button>
      </div>
    </div>
  `;
};