// GatePass Security Automation Simulator Logic

// 1. Data Store / State Management
const STATE = {
  residents: {
    "101": { name: "Mr. Mwangi", house: "101" },
    "104": { name: "Sarah Jenkins", house: "104" },
    "205": { name: "Dr. Patel", house: "205" },
    "312": { name: "The Omondis", house: "312" }
  },
  activeResidentHouse: "104",
  activePINs: JSON.parse(localStorage.getItem("gatepass_pins")) || {}, // House -> PIN Code
  logs: JSON.parse(localStorage.getItem("gatepass_logs")) || [
    // Pre-populate with some mock entries for high-fidelity look
    {
      id: "mock-1",
      name: "James Kuria",
      phone: "0722345678",
      idNo: "29481029",
      type: "Visitor",
      vehiclePlate: "KDA 124B",
      house: "101",
      company: "",
      status: "Checked Out",
      checkInTime: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(), // 4 hrs ago
      checkOutTime: new Date(Date.now() - 3.5 * 60 * 60 * 1000).toISOString(),
      approvedBy: "Pre-Approved PIN"
    },
    {
      id: "mock-2",
      name: "FedEx Delivery",
      phone: "0711987654",
      idNo: "30291823",
      type: "Delivery",
      vehiclePlate: "KCX 902F",
      house: "205",
      company: "FedEx",
      status: "Checked In",
      checkInTime: new Date(Date.now() - 45 * 60 * 1000).toISOString(), // 45 mins ago
      checkOutTime: null,
      approvedBy: "Resident (Dr. Patel)"
    },
    {
      id: "mock-3",
      name: "John Kamau",
      phone: "0733445566",
      idNo: "33445566",
      type: "Cab",
      vehiclePlate: "KDL 501X",
      house: "104",
      company: "Uber",
      status: "Checked In",
      checkInTime: new Date(Date.now() - 15 * 60 * 1000).toISOString(), // 15 mins ago
      checkOutTime: null,
      approvedBy: "Pre-Approved PIN"
    }
  ],
  activeRequests: [] // Live gate requests awaiting approval
};

// 2. Audio Effects using Web Audio API
const SoundEffect = {
  ctx: null,
  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
  },
  playNotification() {
    this.init();
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.frequency.setValueAtTime(880, this.ctx.currentTime); // A5
      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.1);
      
      setTimeout(() => {
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.connect(gain2);
        gain2.connect(this.ctx.destination);
        osc2.frequency.setValueAtTime(1046.5, this.ctx.currentTime); // C6
        gain2.gain.setValueAtTime(0.08, this.ctx.currentTime);
        osc2.start();
        osc2.stop(this.ctx.currentTime + 0.18);
      }, 120);
    } catch(e) { console.log("Audio not allowed yet by user interaction"); }
  },
  playSuccess() {
    this.init();
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.frequency.setValueAtTime(523.25, this.ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(1046.5, this.ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.25);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.25);
    } catch(e) {}
  },
  playError() {
    this.init();
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, this.ctx.currentTime); // A3
      osc.frequency.linearRampToValueAtTime(140, this.ctx.currentTime + 0.3);
      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.3);
    } catch(e) {}
  }
};

// 3. UI Selectors
const DOM = {
  // Navigation & Globals
  residentSelect: document.getElementById("residentSelect"),
  resPortalTitle: document.getElementById("res-portal-title"),
  resPortalName: document.getElementById("res-portal-name"),
  resPortalHouse: document.getElementById("res-portal-house"),

  // Visitor Kiosk Tabs & Forms
  kioskTabs: document.querySelectorAll(".kiosk-tab"),
  formStandardVisitor: document.getElementById("form-standard-visitor"),
  formCabDelivery: document.getElementById("form-cab-delivery"),
  cabCompanyInput: document.getElementById("cab-company"),
  cabCompanyButtons: document.querySelectorAll(".company-btn"),
  otherCompanyGroup: document.getElementById("other-company-group"),
  cabCompanyOther: document.getElementById("cab-company-other"),

  // Kiosk Overlay Screen
  kioskOverlay: document.getElementById("kiosk-status-overlay"),
  overlayIconContainer: document.getElementById("overlay-icon-container"),
  overlayTitle: document.getElementById("overlay-title"),
  overlayMessage: document.getElementById("overlay-message"),
  overlaySubDetails: document.getElementById("overlay-sub-details"),
  overlayDismiss: document.getElementById("overlay-dismiss"),

  // Resident App
  activePinDisplay: document.getElementById("active-pin-display"),
  pinExpiryText: document.getElementById("pin-expiry-text"),
  btnGeneratePin: document.getElementById("btn-generate-pin"),
  btnCopyPin: document.getElementById("btn-copy-pin"),
  incomingRequestsList: document.getElementById("incoming-requests-list"),
  notificationsEmptyState: document.getElementById("notifications-empty-state"),

  // Guard Control Station
  statClearedToday: document.getElementById("stat-cleared-today"),
  statActiveInside: document.getElementById("stat-active-inside"),
  statClearanceSpeed: document.getElementById("stat-clearance-speed"),
  guardPinInput: document.getElementById("guard-pin-input"),
  btnVerifyPin: document.getElementById("btn-verify-pin"),
  guardPinFeedback: document.getElementById("guard-pin-feedback"),
  logsTbody: document.getElementById("logs-tbody"),
  btnClearLogs: document.getElementById("btn-clear-logs")
};

// Helper: Save local storage
function saveStateToLocalStorage() {
  localStorage.setItem("gatepass_pins", JSON.stringify(STATE.activePINs));
  localStorage.setItem("gatepass_logs", JSON.stringify(STATE.logs));
}

// 4. Initialisation
function initApp() {
  setupEventListeners();
  renderResidentProfile();
  renderActivePIN();
  renderIncomingRequests();
  renderLogs();
  updateAnalytics();
}

// 5. Setup Listeners
function setupEventListeners() {
  // Resident Selector
  DOM.residentSelect.addEventListener("change", (e) => {
    STATE.activeResidentHouse = e.target.value;
    renderResidentProfile();
    renderActivePIN();
    renderIncomingRequests();
  });

  // Kiosk Tabs Toggle
  DOM.kioskTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      DOM.kioskTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      
      const targetForm = tab.dataset.tab;
      if (targetForm === "standard-visitor") {
        DOM.formStandardVisitor.classList.add("active");
        DOM.formCabDelivery.classList.remove("active");
      } else {
        DOM.formStandardVisitor.classList.remove("active");
        DOM.formCabDelivery.classList.add("active");
      }
    });
  });

  // Cab/Delivery Company Selection
  DOM.cabCompanyButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      DOM.cabCompanyButtons.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const company = btn.dataset.company;
      DOM.cabCompanyInput.value = company;
      
      if (company === "Other") {
        DOM.otherCompanyGroup.style.display = "flex";
        DOM.cabCompanyOther.setAttribute("required", "required");
      } else {
        DOM.otherCompanyGroup.style.display = "none";
        DOM.cabCompanyOther.removeAttribute("required");
      }
    });
  });

  // Submit standard visitor registration
  DOM.formStandardVisitor.addEventListener("submit", (e) => {
    e.preventDefault();
    handleVisitorSubmit({
      name: document.getElementById("vis-name").value,
      phone: document.getElementById("vis-phone").value,
      idNo: document.getElementById("vis-id").value,
      house: document.getElementById("vis-house").value,
      vehiclePlate: document.getElementById("vis-plate").value,
      pin: document.getElementById("vis-pin").value.trim(),
      type: "Visitor",
      company: ""
    }, DOM.formStandardVisitor);
  });

  // Submit cab/delivery registration
  DOM.formCabDelivery.addEventListener("submit", (e) => {
    e.preventDefault();
    const company = DOM.cabCompanyInput.value === "Other" 
      ? DOM.cabCompanyOther.value 
      : DOM.cabCompanyInput.value;

    handleVisitorSubmit({
      name: document.getElementById("cab-name").value,
      phone: document.getElementById("cab-phone").value,
      idNo: "N/A (Driver)",
      house: document.getElementById("cab-house").value,
      vehiclePlate: document.getElementById("cab-plate").value,
      pin: document.getElementById("cab-pin").value.trim(),
      type: DOM.cabCompanyInput.value === "Uber" || DOM.cabCompanyInput.value === "Bolt" ? "Cab" : "Delivery",
      company: company
    }, DOM.formCabDelivery);
  });

  // Dismiss Overlay Screen
  DOM.overlayDismiss.addEventListener("click", () => {
    DOM.kioskOverlay.classList.remove("active");
  });

  // Resident PIN Generation
  DOM.btnGeneratePin.addEventListener("click", () => {
    generateResidentPIN();
  });

  // Copy PIN Code to clipboard
  DOM.btnCopyPin.addEventListener("click", () => {
    const pin = DOM.activePinDisplay.innerText;
    if (pin && pin !== "------") {
      navigator.clipboard.writeText(pin).then(() => {
        const originalText = DOM.btnCopyPin.innerHTML;
        DOM.btnCopyPin.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
          Copied!
        `;
        setTimeout(() => {
          DOM.btnCopyPin.innerHTML = originalText;
        }, 2000);
      });
    }
  });

  // Guard Manual PIN Verification
  DOM.btnVerifyPin.addEventListener("click", () => {
    verifyGuardPin();
  });

  DOM.guardPinInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      verifyGuardPin();
    }
  });

  // Clear Logs Button
  DOM.btnClearLogs.addEventListener("click", () => {
    if (confirm("Are you sure you want to reset all visitor logs?")) {
      STATE.logs = [];
      STATE.activeRequests = [];
      saveStateToLocalStorage();
      renderLogs();
      renderIncomingRequests();
      updateAnalytics();
    }
  });
}

// 6. Resident Profiles Renderer
function renderResidentProfile() {
  const res = STATE.residents[STATE.activeResidentHouse];
  if (res) {
    DOM.resPortalTitle.innerText = "Resident Portal";
    DOM.resPortalName.innerText = res.name;
    DOM.resPortalHouse.innerText = `House ${res.house}`;
  }
}

// 7. PIN Operations
function generateResidentPIN() {
  // Generate random 6 digit number
  const pin = Math.floor(100000 + Math.random() * 900000).toString();
  STATE.activePINs[STATE.activeResidentHouse] = pin;
  saveStateToLocalStorage();
  renderActivePIN();
  SoundEffect.playSuccess();
}

function renderActivePIN() {
  const pin = STATE.activePINs[STATE.activeResidentHouse];
  if (pin) {
    DOM.activePinDisplay.innerText = pin;
    DOM.pinExpiryText.innerHTML = `<span style="color: var(--visitor-color)">Active PIN.</span> Valid for current clearance.`;
    DOM.btnCopyPin.removeAttribute("disabled");
  } else {
    DOM.activePinDisplay.innerText = "------";
    DOM.pinExpiryText.innerText = "Tap generate to create a one-time gate PIN.";
    DOM.btnCopyPin.setAttribute("disabled", "disabled");
  }
}

// 8. Visitor Submission Logic
function handleVisitorSubmit(data, formElement) {
  // Setup loading overlay
  showOverlay("loading", "Verifying Data...", "Checking inputs against security guidelines...");
  SoundEffect.init();

  setTimeout(() => {
    // Check if resident house exists in community
    const resident = STATE.residents[data.house];
    if (!resident) {
      showOverlay("error", "Invalid House", `House "${data.house}" does not exist in our community records. Please check the number.`);
      SoundEffect.playError();
      return;
    }

    // Check if Visitor provided a PIN
    if (data.pin) {
      // Validate PIN
      const activePin = STATE.activePINs[data.house];
      if (activePin && activePin === data.pin) {
        // Successful PIN validation: Instant Clearance!
        clearPinForHouse(data.house); // One-time pin usage
        
        // Add log directly
        const logEntry = createLogEntry(data, "Checked In", "Auto PIN Code");
        STATE.logs.unshift(logEntry);
        saveStateToLocalStorage();
        
        // Update dashboard views
        renderLogs();
        renderActivePIN();
        updateAnalytics();
        
        // Show success overlay
        showOverlay("success", "Clearance Granted!", `Gate Gate-Pass Generated. Resident of House ${data.house} has pre-approved your entry. Please proceed.`, `Cleared via PIN at ${formatTime(new Date())}`);
        SoundEffect.playSuccess();
        
        // Clear Form fields
        formElement.reset();
        if (formElement === DOM.formCabDelivery) {
          resetCabSelector();
        }
      } else {
        // Invalid PIN
        showOverlay("error", "Access Denied", `The PIN code provided is invalid for House ${data.house}. Verify code or request manual clearance.`);
        SoundEffect.playError();
      }
    } else {
      // Case 2: No PIN -> Request Live Consent from Resident
      const requestId = "req-" + Date.now();
      const requestObject = {
        id: requestId,
        ...data,
        timestamp: new Date().toISOString()
      };
      
      STATE.activeRequests.push(requestObject);
      renderIncomingRequests();
      
      // Update Kiosk Overlay to show pending resident response
      showOverlay("pending", "Awaiting Resident Approval...", `Calling House ${data.house} (${resident.name}). Please stand by.`, "A notification sound has been triggered on the resident's portal.");
      
      // Play ringing sound alert
      SoundEffect.playNotification();

      // Setup simulated timeout: if resident doesn't respond within 60 seconds, time out.
      // (Normally wait for resident input, which triggers code in approveRequest/declineRequest below)
    }
  }, 1000);
}

// Show Overlay Screen
function showOverlay(state, title, message, subText = "") {
  DOM.kioskOverlay.classList.add("active");
  
  DOM.overlayIconContainer.className = `overlay-icon ${state}`;
  if (state === "loading") {
    DOM.overlayIconContainer.innerHTML = "";
  } else if (state === "success") {
    DOM.overlayIconContainer.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    `;
  } else if (state === "pending") {
    DOM.overlayIconContainer.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>
      </svg>
    `;
  } else if (state === "error") {
    DOM.overlayIconContainer.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <line x1="18" y1="6" x2="6" y2="18"></line>
        <line x1="6" y1="6" x2="18" y2="18"></line>
      </svg>
    `;
  }

  DOM.overlayTitle.innerText = title;
  DOM.overlayMessage.innerText = message;
  DOM.overlaySubDetails.innerText = subText;
  
  if (state !== "loading" && state !== "pending") {
    DOM.overlayDismiss.style.display = "block";
  } else {
    DOM.overlayDismiss.style.display = "none";
  }
}

// Reset Cab buttons after submit
function resetCabSelector() {
  DOM.cabCompanyButtons.forEach(b => b.classList.remove("active"));
  DOM.cabCompanyButtons[0].classList.add("active");
  DOM.cabCompanyInput.value = "Uber";
  DOM.otherCompanyGroup.style.display = "none";
  DOM.cabCompanyOther.removeAttribute("required");
}

function clearPinForHouse(houseNum) {
  delete STATE.activePINs[houseNum];
}

// Helper: Make entry item
function createLogEntry(data, status, approvedBy) {
  return {
    id: "log-" + Date.now(),
    name: data.name,
    phone: data.phone,
    idNo: data.idNo,
    type: data.type,
    vehiclePlate: data.vehiclePlate || "No Vehicle",
    house: data.house,
    company: data.company || "",
    status: status,
    checkInTime: new Date().toISOString(),
    checkOutTime: null,
    approvedBy: approvedBy
  };
}

// 9. Resident Approval Interaction
function renderIncomingRequests() {
  DOM.incomingRequestsList.innerHTML = "";
  
  // Filter notifications only for the resident currently active in selector
  const relevantRequests = STATE.activeRequests.filter(req => req.house === STATE.activeResidentHouse);

  if (relevantRequests.length === 0) {
    DOM.incomingRequestsList.appendChild(DOM.notificationsEmptyState);
    DOM.notificationsEmptyState.style.display = "flex";
  } else {
    DOM.notificationsEmptyState.style.display = "none";
    
    relevantRequests.forEach(req => {
      const item = document.createElement("div");
      item.className = "request-item pulsing";
      
      const badgeClass = req.type.toLowerCase();
      const badgeText = req.type === "Cab" || req.type === "Delivery" ? `${req.company} (${req.type})` : "Visitor";
      
      item.innerHTML = `
        <div class="request-item-top">
          <span class="request-badge ${badgeClass}">${badgeText}</span>
          <span class="request-timestamp">${formatTime(new Date(req.timestamp))}</span>
        </div>
        <div class="request-details">
          <span class="request-name">${req.name}</span>
          <div class="request-meta">
            <span>📞 ${req.phone}</span>
            ${req.vehiclePlate ? `<span>🚗 Plate: ${req.vehiclePlate}</span>` : ""}
            <span>🏡 ID No: ${req.idNo}</span>
          </div>
        </div>
        <div class="request-actions">
          <button class="request-btn btn-approve" data-id="${req.id}">Approve</button>
          <button class="request-btn btn-decline" data-id="${req.id}">Decline</button>
        </div>
      `;
      
      // Click listeners
      item.querySelector(".btn-approve").addEventListener("click", () => approveRequest(req.id));
      item.querySelector(".btn-decline").addEventListener("click", () => declineRequest(req.id));
      
      DOM.incomingRequestsList.appendChild(item);
    });
  }
}

function approveRequest(reqId) {
  const reqIdx = STATE.activeRequests.findIndex(r => r.id === reqId);
  if (reqIdx !== -1) {
    const req = STATE.activeRequests[reqIdx];
    
    // Add to logs
    const logEntry = createLogEntry(req, "Checked In", `Resident (${STATE.residents[req.house].name})`);
    STATE.logs.unshift(logEntry);
    
    // Remove from active notifications
    STATE.activeRequests.splice(reqIdx, 1);
    saveStateToLocalStorage();
    
    // Update Kiosk interface overlay if currently showing this request
    updateKioskOverlaySuccess(req);
    
    // Refresh screens
    renderIncomingRequests();
    renderLogs();
    updateAnalytics();
    SoundEffect.playSuccess();
  }
}

function declineRequest(reqId) {
  const reqIdx = STATE.activeRequests.findIndex(r => r.id === reqId);
  if (reqIdx !== -1) {
    const req = STATE.activeRequests[reqIdx];
    
    // Remove from active notifications
    STATE.activeRequests.splice(reqIdx, 1);
    saveStateToLocalStorage();
    
    // Update Kiosk overlay
    showOverlay("error", "Clearance Rejected", `Resident of House ${req.house} declined authorization for your visit. Contact community management.`, `Declined at ${formatTime(new Date())}`);
    
    renderIncomingRequests();
    SoundEffect.playError();
  }
}

// Update Kiosk overlay success from Resident portal
function updateKioskOverlaySuccess(req) {
  showOverlay("success", "Access Approved!", `Resident of House ${req.house} approved your access. Gate barrier opening.`, `Cleared by Sarah Jenkins at ${formatTime(new Date())}`);
  
  // Clear visitor/cab forms
  DOM.formStandardVisitor.reset();
  DOM.formCabDelivery.reset();
  resetCabSelector();
}

// 10. Guard PIN Verification
function verifyGuardPin() {
  const pin = DOM.guardPinInput.value.trim();
  if (pin.length !== 6 || isNaN(pin)) {
    showGuardFeedback("Please enter a valid 6-digit PIN", "error");
    SoundEffect.playError();
    return;
  }

  // Find if matching PIN in active resident codes
  let matchedHouse = null;
  for (const house in STATE.activePINs) {
    if (STATE.activePINs[house] === pin) {
      matchedHouse = house;
      break;
    }
  }

  if (matchedHouse) {
    // Clear code from house
    clearPinForHouse(matchedHouse);
    renderActivePIN();
    
    // Simulate checking in a standard visitor or cab
    // Create random mock metadata matching PIN
    const mockVisitor = {
      name: "PIN cleared visitor",
      phone: "N/A",
      idNo: "Verified by PIN",
      house: matchedHouse,
      type: "Visitor",
      vehiclePlate: "Verified at Gate",
      company: ""
    };
    
    const logEntry = createLogEntry(mockVisitor, "Checked In", "Guard PIN Terminal");
    STATE.logs.unshift(logEntry);
    saveStateToLocalStorage();
    
    renderLogs();
    updateAnalytics();
    
    showGuardFeedback(`PIN Approved! Cleared for House ${matchedHouse}.`, "success");
    DOM.guardPinInput.value = "";
    SoundEffect.playSuccess();
  } else {
    showGuardFeedback("Invalid or expired PIN code.", "error");
    SoundEffect.playError();
  }
}

function showGuardFeedback(msg, status) {
  DOM.guardPinFeedback.innerText = msg;
  DOM.guardPinFeedback.className = `pin-feedback-text ${status}`;
  setTimeout(() => {
    DOM.guardPinFeedback.innerText = "";
  }, 4000);
}

// 11. Render Logs & Checkout Actions
function renderLogs() {
  DOM.logsTbody.innerHTML = "";
  
  if (STATE.logs.length === 0) {
    DOM.logsTbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">
          No traffic recorded yet. Try checking in a visitor!
        </td>
      </tr>
    `;
    return;
  }

  STATE.logs.forEach(log => {
    const tr = document.createElement("tr");
    
    // Time rendering
    const inTime = formatTime(new Date(log.checkInTime));
    const outTime = log.checkOutTime ? formatTime(new Date(log.checkOutTime)) : "--:--";
    
    // Set class badge based on status
    const statusClass = log.status === "Checked In" ? "in" : "out";
    
    // Badge visitor type
    const typeLabel = log.type === "Cab" || log.type === "Delivery" 
      ? `${log.company || log.type}` 
      : "Visitor";
      
    // Action column
    let actionBtnHtml = "";
    if (log.status === "Checked In") {
      actionBtnHtml = `<button class="btn-checkout" data-id="${log.id}">Check Out</button>`;
    } else {
      actionBtnHtml = `<span style="color: var(--text-muted)">Completed</span>`;
    }

    tr.innerHTML = `
      <td>
        <div class="visitor-cell">
          <span class="visitor-cell-name">${log.name}</span>
          <span class="visitor-cell-sub">${typeLabel} | ID: ${log.idNo} | 📞 ${log.phone}</span>
        </div>
      </td>
      <td>
        <span class="plate-badge">${log.vehiclePlate}</span>
      </td>
      <td>
        <div class="visitor-cell">
          <span class="visitor-cell-name">House ${log.house}</span>
          <span class="visitor-cell-sub">Auth: ${log.approvedBy}</span>
        </div>
      </td>
      <td>
        <span class="status-badge ${statusClass}">
          <span class="pulse-dot" style="background-color: ${log.status === 'Checked In' ? 'var(--visitor-color)' : 'var(--text-muted)'}; box-shadow: none; animation: none;"></span>
          ${log.status}
        </span>
      </td>
      <td>
        <div class="visitor-cell">
          <span class="visitor-cell-name">In: ${inTime}</span>
          <span class="visitor-cell-sub">Out: ${outTime}</span>
        </div>
      </td>
      <td>
        ${actionBtnHtml}
      </td>
    `;
    
    // Add checkout listener
    const checkoutBtn = tr.querySelector(".btn-checkout");
    if (checkoutBtn) {
      checkoutBtn.addEventListener("click", () => checkOutVisitor(log.id));
    }

    DOM.logsTbody.appendChild(tr);
  });
}

function checkOutVisitor(logId) {
  const log = STATE.logs.find(l => l.id === logId);
  if (log) {
    log.status = "Checked Out";
    log.checkOutTime = new Date().toISOString();
    saveStateToLocalStorage();
    renderLogs();
    updateAnalytics();
    SoundEffect.playSuccess();
  }
}

// 12. Update Security Metrics Dashboard
function updateAnalytics() {
  // Cleared Today
  const today = new Date().toDateString();
  const clearedTodayCount = STATE.logs.filter(log => {
    return new Date(log.checkInTime).toDateString() === today;
  }).length;
  DOM.statClearedToday.innerText = clearedTodayCount;

  // Active Inside Estate
  const insideCount = STATE.logs.filter(log => log.status === "Checked In").length;
  DOM.statActiveInside.innerText = insideCount;
  
  // Calculate average clearance time
  // If visitors clear via auto-PIN, average speed is ~5 seconds.
  // Manual approval averages 45 seconds.
  const pinClearances = STATE.logs.filter(log => log.approvedBy === "Auto PIN Code" || log.approvedBy === "Guard PIN Terminal").length;
  const totalLogs = STATE.logs.length;
  
  if (totalLogs === 0) {
    DOM.statClearanceSpeed.innerText = "0s";
  } else {
    // Weighted clearance speed estimation
    const avgSec = Math.round(((pinClearances * 5) + ((totalLogs - pinClearances) * 35)) / totalLogs);
    DOM.statClearanceSpeed.innerText = `${avgSec}s`;
  }
}

// Format Date Object to short time string (HH:MM AM/PM)
function formatTime(dateObj) {
  let hours = dateObj.getHours();
  let minutes = dateObj.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // the hour '0' should be '12'
  minutes = minutes < 10 ? '0' + minutes : minutes;
  return hours + ':' + minutes + ' ' + ampm;
}

// Initialize on page load
window.addEventListener("DOMContentLoaded", initApp);
