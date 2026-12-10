(function () {
  const STORAGE = window.ekdStorage;
  const loginForm = document.getElementById('loginForm');
  const loginBox = document.getElementById('loginBox');
  const dashboard = document.getElementById('dash');
  const shipmentForm = document.getElementById('shipmentForm');
  const contentForm = document.getElementById('contentForm');
  const shipList = document.getElementById('shipList');
  const chatList = document.getElementById('chatList');
  const quoteList = document.getElementById('quoteList');
  const chatPanel = document.getElementById('chatPanel');
  const chatMessages = document.getElementById('chatMessages');
  const shipmentSearch = document.getElementById('shipmentSearch');
  const shipmentFilter = document.getElementById('shipmentFilter');
  const adminImageInput = document.getElementById('adminImageInput');
  const adminImagePreview = document.getElementById('adminImagePreview');
  let selectedAdminImage = null;
  let currentChatId = null;
  let firebaseAuth = null;
  let firebaseSignIn = null;
  let firebaseSignOut = null;
  let firebaseAuthState = null;
  let firebaseGetDoc = null;
  let firebaseDoc = null;
  let firebaseDb = null;

  async function loadFirebaseAuth() {
    if (firebaseAuth) return true;
    try {
      const firebase = await import('./firebase.js');
      firebaseAuth = firebase.auth;
      firebaseSignIn = firebase.signInWithEmailAndPassword;
      firebaseSignOut = firebase.signOut;
      firebaseAuthState = firebase.onAuthStateChanged;
      firebaseGetDoc = firebase.getDoc;
      firebaseDoc = firebase.doc;
      firebaseDb = firebase.db;
      return true;
    } catch (error) {
      document.getElementById('loginError').textContent = 'Firebase authentication is unavailable.';
      return false;
    }
  }

  async function isCurrentUserAdmin(user) {
    if (!user || !firebaseGetDoc || !firebaseDoc || !firebaseDb) return false;
    try {
      const snapshot = await firebaseGetDoc(firebaseDoc(firebaseDb, 'users', user.uid));
      return snapshot.exists() && snapshot.data().role === 'admin';
    } catch (error) {
      return false;
    }
  }

  function showAdminDashboard() {
    loginBox.classList.add('hidden');
    dashboard.classList.remove('hidden');
    renderSummary();
    renderShipments();
    renderChats();
    renderQuotes();
    fillContentForm();
  }

  function renderSummary() {
    const shipments = STORAGE.getShipments();
    const chats = STORAGE.getChats();
    const total = shipments.length;
    const active = shipments.filter((shipment) => shipment.status !== 'Delivered').length;
    const delivered = shipments.filter((shipment) => shipment.status === 'Delivered').length;

    let unread = 0;
    Object.values(chats).forEach((chat) => {
      (chat.messages || []).forEach((message) => {
        if (message.sender === 'customer' && !message.read) unread += 1;
      });
    });

    document.getElementById('totalShipments').textContent = total;
    document.getElementById('activeShipments').textContent = active;
    document.getElementById('deliveredShipments').textContent = delivered;
    document.getElementById('unreadMessages').textContent = unread;
  }

  function renderQuotes() {
    const quotes = STORAGE.getQuotes();
    if (!quotes.length) {
      quoteList.innerHTML = '<div class="quote-item"><p>No quotes submitted yet.</p></div>';
      return;
    }

    quoteList.innerHTML = quotes.map((quote) => `
      <div class="quote-item">
        <strong>${quote.name}</strong>
        <p>${quote.origin} → ${quote.destination}</p>
        <p>${quote.description}</p>
        <small>${new Date(quote.createdAt).toLocaleString()}</small>
      </div>
    `).join('');
  }

  function renderShipments() {
    const shipments = STORAGE.getShipments();
    const query = shipmentSearch.value.trim().toLowerCase();
    const status = shipmentFilter.value;

    const filtered = shipments.filter((shipment) => {
      const matchesQuery = !query || shipment.trackingId.toLowerCase().includes(query) || shipment.customerName.toLowerCase().includes(query);
      const matchesStatus = status === 'all' || shipment.status === status;
      return matchesQuery && matchesStatus;
    });

    if (!filtered.length) {
      shipList.innerHTML = '<div class="shipment-card"><p>No shipments match your search.</p></div>';
      return;
    }

    shipList.innerHTML = filtered.map((shipment) => `
      <div class="shipment-card">
        <div class="shipment-actions">
          <strong>${shipment.trackingId}</strong>
          <span class="status-pill">${shipment.status}</span>
        </div>
        <p>${shipment.customerName} • ${shipment.destination}</p>
        <p>Current location: ${shipment.currentLocation || shipment.origin}</p>
        <p>Client PIN: <strong>${shipment.pin || 'Not set'}</strong> • Progress: ${Math.max(0, Math.min(100, Number(shipment.progress || 0)))}%</p>
        <div class="shipment-actions">
          <button class="btn-light small-btn" data-action="edit" data-id="${shipment.trackingId}">Edit</button>
          <button class="btn-gold small-btn" data-action="update" data-id="${shipment.trackingId}">Update status</button>
          <button class="btn-light small-btn" data-action="delete" data-id="${shipment.trackingId}">Delete</button>
        </div>
      </div>
    `).join('');
  }

  function renderChats() {
    const chats = STORAGE.getChats();
    const entries = Object.keys(chats);

    if (!entries.length) {
      chatList.innerHTML = '<div class="chat-summary"><p>No customer conversations yet.</p></div>';
      return;
    }

    chatList.innerHTML = entries.map((id) => {
      const chat = chats[id];
      const unread = (chat.messages || []).filter((message) => message.sender === 'customer' && !message.read).length;
      return `
        <div class="chat-summary" data-chat-id="${id}">
          <div class="shipment-actions">
            <strong>${id}</strong>
            <span class="status-pill">${unread} unread</span>
          </div>
          <p>${(chat.messages || []).slice(-1)[0]?.text || ((chat.messages || []).slice(-1)[0]?.image ? 'Image attachment' : 'No messages yet.')}</p>
          <button class="btn-light small-btn" data-action="chat" data-id="${id}">Open chat</button>
        </div>
      `;
    }).join('');
  }

  function fillContentForm() {
    const content = STORAGE.getContent();
    document.getElementById('contentHeadline').value = content.headline || '';
    document.getElementById('contentPhone').value = content.phone || '';
    document.getElementById('contentEmail').value = content.email || '';
    document.getElementById('contentAddress').value = content.address || '';
    document.getElementById('contentAbout').value = content.aboutText || '';
    document.getElementById('contentFooter').value = content.footerText || '';
  }

  function populateShipmentForm(shipment) {
    document.getElementById('editingShipmentId').value = shipment.trackingId;
    document.getElementById('shipmentFormTitle').textContent = 'Edit shipment: ' + shipment.trackingId;
    document.getElementById('saveShipmentBtn').textContent = 'Save updates';
    document.getElementById('trackingIdDisplay').value = shipment.trackingId;
    document.getElementById('shipmentPin').value = shipment.pin || STORAGE.generatePin();
    document.getElementById('customerName').value = shipment.customerName || '';
    document.getElementById('customerEmail').value = shipment.customerEmail || '';
    document.getElementById('customerPhone').value = shipment.customerPhone || '';
    document.getElementById('shippingFee').value = shipment.shippingFee || 0;
    document.getElementById('origin').value = shipment.origin || '';
    document.getElementById('destination').value = shipment.destination || '';
    document.getElementById('currentLocation').value = shipment.currentLocation || '';
    document.getElementById('estimatedDelivery').value = shipment.estimatedDelivery || '';
    document.getElementById('weight').value = shipment.weight || '';
    document.getElementById('dimensions').value = shipment.dimensions || '';
    document.getElementById('amountPaid').value = shipment.amountPaid || 0;
    document.getElementById('paymentStatus').value = shipment.paymentStatus || 'Pending';
    document.getElementById('packageDescription').value = shipment.packageDescription || '';
    const statusAliases = { 'In transit': 'In Transit', 'Out for delivery': 'Out for Delivery' };
    document.getElementById('status').value = statusAliases[shipment.status] || shipment.status || 'Shipment created';
    const progress = Math.max(0, Math.min(100, Number(shipment.progress || 10)));
    document.getElementById('shipmentProgress').value = progress;
    document.getElementById('shipmentProgressValue').textContent = progress + '%';
  }

  function resetShipmentForm() {
    shipmentForm.reset();
    document.getElementById('shipmentFormTitle').textContent = 'Create shipment';
    document.getElementById('saveShipmentBtn').textContent = 'Save shipment';
    document.getElementById('editingShipmentId').value = '';
    document.getElementById('trackingIdDisplay').value = '';
    document.getElementById('shipmentPin').value = STORAGE.generatePin();
    document.getElementById('paymentStatus').value = 'Pending';
    document.getElementById('status').value = 'Shipment created';
    document.getElementById('shipmentProgress').value = 10;
    document.getElementById('shipmentProgressValue').textContent = '10%';
  }

  function renderChatPanel(id) {
    const chats = STORAGE.getChats();
    const messages = (chats[id] && chats[id].messages) || [];
    currentChatId = id;
    document.getElementById('chatTitle').textContent = 'Chat: ' + id;
    const customerPresence = chats[id].presence && chats[id].presence.customer;
    const customerOnline = customerPresence && Date.now() - customerPresence.lastSeen < 15000;
    document.getElementById('adminPresenceDot').classList.toggle('online', customerOnline);
    document.getElementById('adminPresenceDot').classList.toggle('offline', !customerOnline);
    document.getElementById('adminPresenceText').textContent = customerOnline ? 'Customer is online' : 'Customer is offline';
    document.getElementById('adminTypingText').textContent = chats[id].typing && chats[id].typing.customer ? 'Typing...' : '';
    const unread = messages.filter((message) => message.sender === 'customer' && !message.read).length;
    const adminUnreadBadge = document.getElementById('adminUnreadBadge');
    adminUnreadBadge.textContent = unread + (unread === 1 ? ' unread message' : ' unread messages');
    adminUnreadBadge.classList.toggle('hidden', unread === 0);
    chatMessages.innerHTML = messages.map((message) => `
      <div class="chat-message ${message.sender === 'customer' ? 'customer' : 'admin'}">
        ${message.image ? `<img class="chat-image" src="${message.image}" alt="Image sent in chat">` : ''}
        ${message.text ? `<div>${message.text.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]))}</div>` : ''}
        <small>${new Date(message.time).toLocaleString()}</small>
      </div>
    `).join('');
    chatMessages.scrollTop = chatMessages.scrollHeight;
    chatPanel.classList.remove('hidden');

    const updated = messages.map((message) => ({ ...message, read: message.sender === 'customer' ? true : message.read }));
    chats[id].messages = updated;
    STORAGE.saveChats(chats);
    renderSummary();
    renderChats();
  }

  function openChatForShipment(id) {
    const chats = STORAGE.getChats();
    if (!chats[id]) {
      chats[id] = { messages: [], read: false };
      STORAGE.saveChats(chats);
    }
    renderChatPanel(id);
  }

  function saveShipment(event) {
    event.preventDefault();
    const shipments = STORAGE.getShipments();
    const id = document.getElementById('editingShipmentId').value;
    const currentStatus = document.getElementById('status').value;
    const currentLocation = document.getElementById('currentLocation').value || document.getElementById('origin').value;
    const note = document.getElementById('trackingHistoryText').value.trim();
    const pin = document.getElementById('shipmentPin').value.trim();

    if (!/^\d{4}$/.test(pin)) {
      alert('The client PIN must contain exactly 4 digits.');
      document.getElementById('shipmentPin').focus();
      return;
    }

    const payload = {
      trackingId: id || STORAGE.generateTrackingId(),
      pin,
      customerName: document.getElementById('customerName').value,
      customerEmail: document.getElementById('customerEmail').value,
      customerPhone: document.getElementById('customerPhone').value,
      origin: document.getElementById('origin').value,
      destination: document.getElementById('destination').value,
      currentLocation,
      packageDescription: document.getElementById('packageDescription').value,
      weight: document.getElementById('weight').value,
      dimensions: document.getElementById('dimensions').value,
      shippingFee: Number(document.getElementById('shippingFee').value || 0),
      amountPaid: Number(document.getElementById('amountPaid').value || 0),
      paymentStatus: document.getElementById('paymentStatus').value,
      status: currentStatus,
      progress: Math.max(0, Math.min(100, Number(document.getElementById('shipmentProgress').value || 0))),
      estimatedDelivery: document.getElementById('estimatedDelivery').value,
      createdAt: id ? (shipments.find((item) => item.trackingId === id)?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      trackingHistory: id ? (shipments.find((item) => item.trackingId === id)?.trackingHistory || []) : []
    };

    if (note) {
      payload.trackingHistory.push({
        date: new Date().toLocaleDateString('en-GB'),
        description: currentStatus,
        location: currentLocation,
        note: note
      });
    } else if (!payload.trackingHistory.length) {
      payload.trackingHistory.push({
        date: new Date().toLocaleDateString('en-GB'),
        description: currentStatus,
        location: currentLocation,
        note: 'Shipment status updated.'
      });
    }

    const index = shipments.findIndex((item) => item.trackingId === payload.trackingId);
    if (index >= 0) {
      shipments[index] = { ...shipments[index], ...payload };
    } else {
      shipments.push(payload);
      const chats = STORAGE.getChats();
      chats[payload.trackingId] = { messages: [], read: false };
      STORAGE.saveChats(chats);
    }

    STORAGE.saveShipments(shipments);
    renderSummary();
    renderShipments();
    renderChats();
    if (id) {
      document.getElementById('shipmentFormTitle').textContent = 'Edit shipment: ' + payload.trackingId;
      document.getElementById('saveShipmentBtn').textContent = 'Saved - save updates';
      setTimeout(() => {
        document.getElementById('saveShipmentBtn').textContent = 'Save updates';
      }, 1500);
      document.getElementById('shipmentManagement').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      resetShipmentForm();
    }
  }

  function handleShipListClick(event) {
    const target = event.target.closest('button');
    if (!target) return;

    const id = target.getAttribute('data-id');
    const action = target.getAttribute('data-action');
    const shipments = STORAGE.getShipments();

    if (action === 'edit') {
      const shipment = shipments.find((item) => item.trackingId === id);
      if (shipment) {
        populateShipmentForm(shipment);
        document.getElementById('shipmentManagement').scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('customerName').focus();
      }
    }

    if (action === 'delete') {
      if (!confirm('Delete this shipment?')) return;
      const filtered = shipments.filter((item) => item.trackingId !== id);
      STORAGE.saveShipments(filtered);
      const chats = STORAGE.getChats();
      delete chats[id];
      STORAGE.saveChats(chats);
      renderSummary();
      renderShipments();
      renderChats();
    }

    if (action === 'update') {
      const shipment = shipments.find((item) => item.trackingId === id);
      if (shipment) {
        populateShipmentForm(shipment);
        document.getElementById('shipmentManagement').scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('status').focus();
      }
      return;
    }
  }

  function handleChatListClick(event) {
    const target = event.target.closest('button');
    if (!target) return;
    const id = target.getAttribute('data-id');
    const action = target.getAttribute('data-action');
    if (action === 'chat') openChatForShipment(id);
  }

  function handleReply() {
    if (!currentChatId) return;
    const message = document.getElementById('adminMsg').value.trim();
    if (!message && !selectedAdminImage) return;
    const chats = STORAGE.getChats();
    const chat = chats[currentChatId] || { messages: [] };
    chat.messages.push({ sender: 'admin', text: message, image: selectedAdminImage, time: new Date().toISOString(), read: true });
    chat.typing = { ...(chat.typing || {}), admin: false };
    chats[currentChatId] = chat;
    STORAGE.saveChats(chats);
    document.getElementById('adminMsg').value = '';
    selectedAdminImage = null;
    adminImageInput.value = '';
    adminImagePreview.innerHTML = '';
    adminImagePreview.classList.add('hidden');
    renderChatPanel(currentChatId);
    renderSummary();
    renderChats();
  }

  function handleDeleteChat() {
    if (!currentChatId) return;
    if (!confirm('Delete this conversation?')) return;
    const chats = STORAGE.getChats();
    delete chats[currentChatId];
    STORAGE.saveChats(chats);
    currentChatId = null;
    chatPanel.classList.add('hidden');
    renderChats();
    renderSummary();
  }

  function saveWebsiteContent(event) {
    event.preventDefault();
    const content = STORAGE.getContent();
    content.headline = document.getElementById('contentHeadline').value.trim();
    content.phone = document.getElementById('contentPhone').value.trim();
    content.email = document.getElementById('contentEmail').value.trim();
    content.address = document.getElementById('contentAddress').value.trim();
    content.aboutText = document.getElementById('contentAbout').value.trim();
    content.footerText = document.getElementById('contentFooter').value.trim();
    STORAGE.setContent(content);
    alert('Website content saved.');
  }

  document.getElementById('logoutBtn').addEventListener('click', () => {
    if (firebaseAuth && firebaseSignOut) {
      firebaseSignOut(firebaseAuth).finally(() => {
        loginBox.classList.remove('hidden');
        dashboard.classList.add('hidden');
      });
    } else {
      loginBox.classList.remove('hidden');
      dashboard.classList.add('hidden');
    }
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('pass').value.trim();
    const authReady = await loadFirebaseAuth();

    if (!authReady) {
      document.getElementById('loginError').textContent = 'Use a Firebase Authentication admin account to continue.';
      return;
    }

    try {
      const result = await firebaseSignIn(firebaseAuth, email, password);
      if (!(await isCurrentUserAdmin(result.user))) {
        await firebaseSignOut(firebaseAuth);
        document.getElementById('loginError').textContent =
          'This account is not an admin. Create users/<UID> with role "admin" in Firestore.';
        loginBox.classList.remove('hidden');
        dashboard.classList.add('hidden');
        return;
      }
      document.getElementById('loginError').textContent = '';
      showAdminDashboard();
      STORAGE.enableFirebaseSync();
    } catch (error) {
      document.getElementById('loginError').textContent = 'Invalid Firebase admin credentials.';
    }
  });

  document.getElementById('adminMenuToggle').addEventListener('click', () => {
    const nav = document.getElementById('adminNav');
    const expanded = nav.classList.toggle('is-open');
    document.getElementById('adminMenuToggle').setAttribute('aria-expanded', String(expanded));
  });

  document.getElementById('adminNav').addEventListener('click', (event) => {
    if (event.target.matches('a')) {
      document.getElementById('adminNav').classList.remove('is-open');
      document.getElementById('adminMenuToggle').setAttribute('aria-expanded', 'false');
    }
  });

  shipmentSearch.addEventListener('input', renderShipments);
  shipmentFilter.addEventListener('change', renderShipments);
  document.getElementById('shipmentProgress').addEventListener('input', (event) => {
    document.getElementById('shipmentProgressValue').textContent = event.target.value + '%';
  });
  document.getElementById('status').addEventListener('change', (event) => {
    const progressByStatus = {
      'Shipment created': 10,
      'Picked up': 25,
      'At transit hub': 40,
      'In Transit': 60,
      'Out for Delivery': 85,
      'Delivered': 100
    };
    const progress = progressByStatus[event.target.value] || 10;
    document.getElementById('shipmentProgress').value = progress;
    document.getElementById('shipmentProgressValue').textContent = progress + '%';
  });
  document.getElementById('resetShipmentForm').addEventListener('click', resetShipmentForm);
  shipList.addEventListener('click', handleShipListClick);
  chatList.addEventListener('click', handleChatListClick);
  document.getElementById('replyBtn').addEventListener('click', handleReply);
  document.getElementById('adminMsg').addEventListener('input', () => {
    if (!currentChatId) return;
    const chats = STORAGE.getChats();
    chats[currentChatId].typing = { ...(chats[currentChatId].typing || {}), admin: Boolean(document.getElementById('adminMsg').value.trim()) };
    STORAGE.saveChats(chats);
    renderChatPanel(currentChatId);
  });
  adminImageInput.addEventListener('change', () => {
    const file = adminImageInput.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Please choose an image smaller than 2 MB.');
      adminImageInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      selectedAdminImage = reader.result;
      adminImagePreview.innerHTML = `<img src="${selectedAdminImage}" alt="Selected image"><button type="button" class="btn-light small-btn">Remove</button>`;
      adminImagePreview.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  });
  adminImagePreview.addEventListener('click', () => {
    selectedAdminImage = null;
    adminImageInput.value = '';
    adminImagePreview.innerHTML = '';
    adminImagePreview.classList.add('hidden');
  });
  document.getElementById('deleteChatBtn').addEventListener('click', handleDeleteChat);
  shipmentForm.addEventListener('submit', saveShipment);
  contentForm.addEventListener('submit', saveWebsiteContent);
  resetShipmentForm();
  window.addEventListener('storage', () => {
    renderSummary();
    renderChats();
    if (currentChatId) renderChatPanel(currentChatId);
  });
  setInterval(() => {
    if (!currentChatId) return;
    const chats = STORAGE.getChats();
    chats[currentChatId].presence = chats[currentChatId].presence || {};
    chats[currentChatId].presence.admin = { lastSeen: Date.now() };
    STORAGE.saveChats(chats);
    renderChatPanel(currentChatId);
  }, 5000);

  loadFirebaseAuth().then(() => {
    firebaseAuthState(firebaseAuth, async (user) => {
      if (!user) {
        loginBox.classList.remove('hidden');
        dashboard.classList.add('hidden');
        return;
      }
      if (await isCurrentUserAdmin(user)) {
        STORAGE.enableFirebaseSync();
        showAdminDashboard();
      } else {
        await firebaseSignOut(firebaseAuth);
        document.getElementById('loginError').textContent =
          'This account is not an admin. Create users/<UID> with role "admin" in Firestore.';
      }
    });
  });
})();
