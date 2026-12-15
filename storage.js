(function () {
  const STORAGE_KEY = 'ekdCourierDataV1';
  let firebaseSyncActive = false;
  let publicContentSyncActive = false;
  let publicShipmentSyncActive = false;
  let publicShipmentUnsubscriber = null;
  let firebaseSyncing = false;
  let firebaseApi = null;
  let firebaseUnsubscribers = [];
  let publicChatDocumentId = null;
  let apiPollTimer = null;
  let adminApiPollTimer = null;

  async function apiRequest(path, options = {}) {
    const base = window.EKD_API_BASE || 'https://ekd-api.buddythegoat001.workers.dev';
    const headers = { 'Content-Type': 'application/json' };
    if (options.authToken) headers.Authorization = `Bearer ${options.authToken}`;

    const response = await fetch(base + path, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: 'no-store'
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `API request failed (${response.status})`);
    }
    return data;
  }
  let trackingViewsLoaded = false;

  const defaultContent = {
    brand: 'EKD Courier',
    currency: 'USD',
    headline: 'Reliable courier support for people and businesses.',
    subheadline: 'Fast pickups, real tracking, and dependable delivery from door to door.',
    heroImage: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1400&q=80',
    aboutText: 'EKD Courier helps families, shops, and businesses move parcels safely and on time with transparent tracking and friendly support.',
    phone: '+1(617) 528-8960',
    email: 'info@ekdcourier.com',
    address: '1450 Commonwealth Ave, Boston, MA 02134, USA',
    footerText: 'Reliable delivery, transparent tracking, and personal support for every shipment.',
    socialLinks: { facebook: '#', instagram: '#', x: '#' },
    services: [
      { title: 'Domestic Shipping', description: 'Fast parcel delivery across the U.S. with dependable transit times and secure handling.', image: 'https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&w=900&q=80', price: 'From $600' },
      { title: 'International Shipping', description: 'Secure international freight and customs support with full tracking visibility.', image: 'https://images.unsplash.com/photo-1494412651409-8963ce7935a7?auto=format&fit=crop&w=900&q=80', price: 'From $5,000+' },
      { title: 'Package Pickup', description: 'Convenient collection from your home, office, or retail location.', image: 'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=900&q=80', price: 'From $150' },
      { title: 'Warehouse Support', description: 'Short-term storage and dispatch coordination for growing businesses.', image: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=80', price: 'Custom quote' }
    ]
  };

  const defaultShipments = [
    {
      trackingId: 'EKD-20481',
      pin: '4821',
      customerName: 'Nneka Okafor',
      customerEmail: 'nneka@example.com',
      customerPhone: '+1(617) 528-8960',
      origin: 'Benin City',
      destination: 'London',
      currentLocation: 'Paris, France',
      packageDescription: 'Business documents and laptop',
      weight: '3.5 kg',
      dimensions: '30 x 20 x 8 cm',
      shippingFee: 500,
      amountPaid: 500,
      paymentStatus: 'Paid',
      status: 'In Transit',
      progress: 60,
      estimatedDelivery: '2026-09-18',
      createdAt: '2026-09-01',
      updatedAt: '2026-09-05',
      trackingHistory: [
        { date: '2026-09-01', description: 'Shipment created', location: 'Benin City, Nigeria' },
        { date: '2026-09-02', description: 'Picked up', location: 'Benin City, Nigeria' },
        { date: '2026-09-04', description: 'Arrived at transit hub', location: 'London, UK' },
        { date: '2026-09-05', description: 'In transit', location: 'Paris, France' }
      ]
    },
    {
      trackingId: 'EKD-10429',
      pin: '1234',
      customerName: 'Michael James',
      customerEmail: 'michael@example.com',
      customerPhone: '+1(617) 528-8960',
      origin: 'Lagos',
      destination: 'Abuja',
      currentLocation: 'Abuja',
      packageDescription: 'Home appliance package',
      weight: '12 kg',
      dimensions: '45 x 35 x 30 cm',
      shippingFee: 220,
      amountPaid: 120,
      paymentStatus: 'Partial',
      status: 'Out for Delivery',
      progress: 85,
      estimatedDelivery: '2026-09-08',
      createdAt: '2026-09-03',
      updatedAt: '2026-09-06',
      trackingHistory: [
        { date: '2026-09-03', description: 'Shipment created', location: 'Lagos, Nigeria' },
        { date: '2026-09-05', description: 'Packed and checked in', location: 'Lagos, Nigeria' },
        { date: '2026-09-06', description: 'Out for delivery', location: 'Abuja' }
      ]
    }
  ];

  function normalizeContent(content) {
    const normalized = { ...defaultContent, ...content };
    const services = Array.isArray(normalized.services) ? normalized.services.map((service) => {
      const title = (service.title || '').toLowerCase();
      if (title === 'domestic delivery' || title === 'domestic shipping') {
        return {
          ...service,
          title: 'Domestic Shipping',
          description: 'Fast parcel delivery across the U.S. with dependable transit times and secure handling.',
          price: 'From $600'
        };
      }
      if (title === 'international shipping') {
        return {
          ...service,
          description: 'Secure international freight and customs support with full tracking visibility.',
          price: 'From $5,000+'
        };
      }
      if (title === 'package pickup') {
        return { ...service, price: 'From $150' };
      }
      return service;
    }) : [];

    for (const defaultService of defaultContent.services.slice(0, 3)) {
      if (!services.some((service) => service.title.toLowerCase() === defaultService.title.toLowerCase())) {
        services.push(defaultService);
      }
    }
    normalized.services = services;
    return normalized;
  }

  const defaultChats = {
    'EKD-20481': {
      messages: [
        { sender: 'customer', text: 'Hello, where is my package?', time: '2026-09-05T10:00:00.000Z' },
        { sender: 'admin', text: 'Your package is currently in Paris and will continue to the next transit hub.', time: '2026-09-05T10:05:00.000Z' }
      ],
      read: false
    },
    'EKD-10429': {
      messages: [
        { sender: 'customer', text: 'When will my final delivery be done?', time: '2026-09-06T09:00:00.000Z' },
        { sender: 'admin', text: 'We expect delivery today before 6pm.', time: '2026-09-06T09:10:00.000Z' }
      ],
      read: false
    }
  };

  function createInitialData() {
    return {
      content: defaultContent,
      shipments: defaultShipments,
      chats: defaultChats,
      contacts: [],
      quotes: [],
      admin: { email: 'admin@ekd.com', password: 'admin123' }
    };
  }

  function getStore() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }

    try {
      const parsed = JSON.parse(raw);
      const base = createInitialData();
      return {
        ...base,
        ...parsed,
        content: normalizeContent({ ...base.content, ...(parsed.content || {}) }),
        shipments: Array.isArray(parsed.shipments) ? parsed.shipments : base.shipments,
        chats: parsed.chats || base.chats,
        contacts: Array.isArray(parsed.contacts) ? parsed.contacts : base.contacts,
        quotes: Array.isArray(parsed.quotes) ? parsed.quotes : base.quotes,
        admin: { ...base.admin, ...(parsed.admin || {}) }
      };
    } catch (error) {
      localStorage.removeItem(STORAGE_KEY);
      const initial = createInitialData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
  }

  function setStore(data, syncCloud = true) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    window.dispatchEvent(new Event('storage'));
    if (!firebaseSyncActive && publicChatDocumentId && data.chats[publicChatDocumentId]) {
      syncPublicChatToFirebase(publicChatDocumentId, data.chats[publicChatDocumentId]);
    }
  }

  async function syncPublicChatToFirebase(id, chat) {
    if (!chat.accessPin) return;
    await apiRequest(`/api/chats/${encodeURIComponent(id)}?pin=${encodeURIComponent(chat.accessPin)}`, {
      method: 'POST',
      body: { presence: chat.presence, typing: chat.typing, pin: chat.accessPin }
    }).catch((error) => console.warn('Public chat could not be saved to D1.', error));
  }

  async function savePublicChatToD1(id, chat, pin) {
    const lastMessage = chat.messages && chat.messages.length
      ? chat.messages[chat.messages.length - 1]
      : null;
    await apiRequest(`/api/chats/${encodeURIComponent(id)}?pin=${encodeURIComponent(pin)}`, {
      method: 'POST',
      body: {
        pin,
        presence: chat.presence,
        typing: chat.typing,
        message: lastMessage && lastMessage.sender === 'customer' ? lastMessage : null
      }
    });
  }

  async function saveChatToFirebase(id, chat) {
    const firebase = await import('./firebase.js');
    if (!firebase.auth.currentUser) {
      throw new Error('You must be signed in to update chats.');
    }
    const token = await firebase.auth.currentUser.getIdToken();
    const lastMessage = chat.messages && chat.messages.length
      ? chat.messages[chat.messages.length - 1]
      : null;
    await apiRequest(`/api/chats/${encodeURIComponent(id)}?pin=`, {
      method: 'POST',
      authToken: token,
      body: {
        presence: chat.presence,
        typing: chat.typing,
        message: lastMessage && lastMessage.sender === 'admin' ? lastMessage : null
      }
    });
  }

  async function saveWebsiteContentToFirebase(content) {
    const firebase = await import('./firebase.js');
    if (!firebase.auth.currentUser) {
      throw new Error('You must be signed in to update website content.');
    }
    const token = await firebase.auth.currentUser.getIdToken();
    await apiRequest('/api/content', {
      method: 'PUT',
      authToken: token,
      body: content
    });
  }

  async function permanentlyDeleteChat(id) {
    const store = getStore();
    delete store.chats[id];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    const firebase = await import('./firebase.js');
    if (!firebase.auth.currentUser) throw new Error('You must be signed in to delete a chat.');
    const token = await firebase.auth.currentUser.getIdToken();
    await apiRequest(`/api/admin/chats/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      authToken: token
    });
  }

  async function permanentlyDeleteChatMessage(id, messageIndex) {
    const store = getStore();
    const chat = store.chats[id];
    if (!chat || !Array.isArray(chat.messages) || !chat.messages[messageIndex]) return false;
    chat.messages.splice(messageIndex, 1);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    const firebase = await import('./firebase.js');
    if (!firebase.auth.currentUser) throw new Error('You must be signed in to delete a message.');
    const token = await firebase.auth.currentUser.getIdToken();
    await apiRequest(`/api/admin/chats/${encodeURIComponent(id)}/messages/${messageIndex}`, {
      method: 'DELETE',
      authToken: token
    });
    return true;
  }

  async function syncStoreToFirebase(data) {
    if (!firebaseApi || !firebaseApi.auth.currentUser) return;
    const { db, collection, doc, setDoc } = firebaseApi;
    const writes = [
      setDoc(doc(db, 'websiteContent', 'main'), data.content),
      ...data.shipments.map((item) => setDoc(doc(db, 'shipments', item.trackingId), item)),
      ...Object.entries(data.chats).map(([id, chat]) => setDoc(doc(db, 'chats', id), chat)),
      ...data.quotes.map((item) => setDoc(doc(db, 'quotes', String(item.id)), item)),
      ...data.contacts.map((item) => setDoc(doc(db, 'contacts', String(item.id)), item))
    ];
    await Promise.allSettled(writes);
  }

  async function saveShipmentToFirebase(shipment) {
    const firebase = await import('./firebase.js');
    if (!firebase.auth.currentUser) {
      throw new Error('You must be signed in to save a shipment.');
    }
    const token = await firebase.auth.currentUser.getIdToken();
    await apiRequest('/api/admin/shipments', {
      method: 'POST',
      authToken: token,
      body: shipment
    });
  }

  async function deleteShipmentFromFirebase(trackingId) {
    const firebase = await import('./firebase.js');
    if (!firebase.auth.currentUser) {
      throw new Error('You must be signed in to delete a shipment.');
    }
    const token = await firebase.auth.currentUser.getIdToken();
    await apiRequest(`/api/shipments/${encodeURIComponent(trackingId)}`, {
      method: 'DELETE',
      authToken: token
    });
  }

  function applyFirebaseStore(partial) {
    firebaseSyncing = true;
    const current = getStore();
    const next = { ...current, ...partial };
    if (partial.content) next.content = normalizeContent({ ...current.content, ...partial.content });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    firebaseSyncing = false;
    window.dispatchEvent(new Event('storage'));
  }

  function disableFirebaseSync() {
    firebaseUnsubscribers.forEach((unsubscribe) => {
      if (typeof unsubscribe === 'function') unsubscribe();
    });
    firebaseUnsubscribers = [];
    firebaseSyncActive = false;
    if (adminApiPollTimer) {
      window.clearInterval(adminApiPollTimer);
      adminApiPollTimer = null;
    }
  }

  async function enableFirebaseSync() {
    if (firebaseSyncActive) return;
    try {
      firebaseApi = await import('./firebase.js');
      if (!firebaseApi.auth.currentUser) return;
      firebaseSyncActive = true;
      const token = await firebaseApi.auth.currentUser.getIdToken();
      const [shipmentsResult, chatsResult, quotesResult, contactsResult, contentResult, activityResult] =
        await Promise.all([
          apiRequest('/api/admin/shipments', { authToken: token }),
          apiRequest('/api/admin/chats', { authToken: token }),
          apiRequest('/api/admin/quotes', { authToken: token }),
          apiRequest('/api/admin/contacts', { authToken: token }),
          apiRequest('/api/content'),
          apiRequest('/api/admin/tracking-views', { authToken: token })
        ]);

      applyFirebaseStore({
        shipments: shipmentsResult.shipments || [],
        chats: Object.fromEntries(
          (chatsResult.chats || []).map((chat) => [chat.trackingId, chat])
        ),
        quotes: quotesResult.quotes || [],
        contacts: contactsResult.contacts || [],
        content: contentResult
      });

      const latestActivity = (activityResult.trackingViews || [])[0];
      if (latestActivity) {
        window.dispatchEvent(new CustomEvent('ekd-tracking-view', {
          detail: latestActivity,
          cancelable: false
        }));
      }

      const refreshAdminData = async () => {
        try {
          const freshToken = await firebaseApi.auth.currentUser.getIdToken();
          const [freshShipments, freshChats, freshQuotes, freshContacts, freshContent, freshViews] =
            await Promise.all([
              apiRequest('/api/admin/shipments', { authToken: freshToken }),
              apiRequest('/api/admin/chats', { authToken: freshToken }),
              apiRequest('/api/admin/quotes', { authToken: freshToken }),
              apiRequest('/api/admin/contacts', { authToken: freshToken }),
              apiRequest('/api/content'),
              apiRequest('/api/admin/tracking-views', { authToken: freshToken })
            ]);
          applyFirebaseStore({
            shipments: freshShipments.shipments || [],
            chats: Object.fromEntries(
              (freshChats.chats || []).map((chat) => [chat.trackingId, chat])
            ),
            quotes: freshQuotes.quotes || [],
            contacts: freshContacts.contacts || [],
            content: freshContent
          });
          const freshLatest = (freshViews.trackingViews || [])[0];
          if (freshLatest) {
            window.dispatchEvent(new CustomEvent('ekd-tracking-view', {
              detail: { ...freshLatest, notify: true },
              cancelable: false
            }));
          }
        } catch (error) {
          console.warn('Admin D1 refresh unavailable.', error);
        }
      };

      if (adminApiPollTimer) window.clearInterval(adminApiPollTimer);
      adminApiPollTimer = window.setInterval(refreshAdminData, 10000);
      window.addEventListener('focus', refreshAdminData);
    } catch (error) {
      console.warn('Firebase data sync unavailable; using local cache.', error);
    }
  }

  async function enablePublicContentSync() {
    if (publicContentSyncActive) return;
    try {
      publicContentSyncActive = true;
      const refresh = async () => {
        try {
          const result = await apiRequest('/api/content');
          applyFirebaseStore({ content: result });
        } catch (error) {
          console.warn('Public D1 content sync unavailable; using local cache.', error);
        }
      };
      await refresh();
      if (apiPollTimer) window.clearInterval(apiPollTimer);
      apiPollTimer = window.setInterval(refresh, 15000);
    } catch (error) {
      console.warn('Public Firebase content is unavailable; using local cache.', error);
    }
  }

  async function enablePublicShipmentSync(id, suppliedPin = '') {
    if (!id) return;
    try {
      publicShipmentSyncActive = true;
      if (publicShipmentUnsubscriber) publicShipmentUnsubscriber();
      const params = new URLSearchParams(window.location.search);
      const pin = suppliedPin || params.get('pin') || '';
      publicShipmentUnsubscriber = () => {};
      const refresh = async () => {
        try {
          const result = await apiRequest(`/api/shipments/${encodeURIComponent(id)}?pin=${encodeURIComponent(pin)}`);
          const store = getStore();
          const existing = store.shipments.filter((shipment) => shipment.trackingId !== id);
          applyFirebaseStore({ shipments: [...existing, result.shipment] });
        } catch (error) {
          console.warn('Public D1 shipment sync unavailable; using local cache.', error);
        }
      };
      await refresh();
      const timer = window.setInterval(refresh, 15000);
      publicShipmentUnsubscriber = () => window.clearInterval(timer);
    } catch (error) {
      console.warn('Public shipment sync is unavailable; using local cache.', error);
      publicShipmentSyncActive = false;
    }
  }

  async function enablePublicChatSync(id) {
    if (!id) return;
    publicChatDocumentId = id;
    try {
      const params = new URLSearchParams(window.location.search);
      const pin = params.get('pin') || '';
      const refresh = async () => {
        try {
          const result = await apiRequest(`/api/chats/${encodeURIComponent(id)}?pin=${encodeURIComponent(pin)}`);
          const store = getStore();
          store.chats[id] = result.chat;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
          window.dispatchEvent(new Event('storage'));
        } catch (error) {
          console.warn('Public D1 chat sync unavailable; using local cache.', error);
        }
      };
      await refresh();
      const timer = window.setInterval(refresh, 5000);
      publicShipmentUnsubscriber = () => window.clearInterval(timer);
    } catch (error) {
      console.warn('Public chat sync is unavailable; using local cache.', error);
    }
  }

  async function reportTrackingView(shipment) {
    try {
      const throttleKey = 'trackingViewLast-' + shipment.trackingId;
      const lastView = Number(localStorage.getItem(throttleKey) || 0);
      if (Date.now() - lastView < 30000) return;
      localStorage.setItem(throttleKey, String(Date.now()));
      await apiRequest('/api/tracking-view', {
        method: 'POST',
        body: {
        trackingId: shipment.trackingId,
        pin: shipment.pin,
        type: 'tracking_view',
        createdAt: new Date().toISOString()
        }
      });
    } catch (error) {
      console.warn('Tracking view notification could not be sent.', error);
    }
  }

  function ensureShipmentExists(id) {
    const store = getStore();
    if (!store.chats[id]) {
      store.chats[id] = { messages: [], read: false };
      setStore(store);
    }
    return store;
  }

  window.ekdStorage = {
    apiRequest,
    getStore,
    setStore,
    getContent: () => getStore().content,
    setContent: (content, syncCloud = true) => {
      const store = getStore();
      store.content = content;
      setStore(store, syncCloud);
    },
    getShipments: () => getStore().shipments,
    saveShipments: (shipments) => {
      const store = getStore();
      store.shipments = shipments;
      setStore(store);
    },
    getChats: () => getStore().chats,
    saveChats: (chats) => {
      const store = getStore();
      store.chats = chats;
      setStore(store);
    },
    getContacts: () => getStore().contacts,
    saveContacts: (contacts) => {
      const store = getStore();
      store.contacts = contacts;
      setStore(store);
    },
    getQuotes: () => getStore().quotes,
    saveQuotes: (quotes) => {
      const store = getStore();
      store.quotes = quotes;
      setStore(store);
    },
    getAdmin: () => getStore().admin,
    getShipment: (id) => {
      const store = getStore();
      return store.shipments.find((shipment) => shipment.trackingId === id) || null;
    },
    saveShipment: (shipment) => {
      const store = getStore();
      const index = store.shipments.findIndex((item) => item.trackingId === shipment.trackingId);
      if (index >= 0) {
        store.shipments[index] = shipment;
      } else {
        store.shipments.push(shipment);
      }
      setStore(store);
    },
    createChatForShipment: (id) => {
      const store = ensureShipmentExists(id);
      return store.chats[id];
    },
    addChatMessage: (id, message) => {
      const store = getStore();
      if (!store.chats[id]) {
        store.chats[id] = { messages: [], read: false };
      }
      store.chats[id].messages.push(message);
      setStore(store);
    },
    enableFirebaseSync,
    disableFirebaseSync,
    enablePublicContentSync,
    enablePublicShipmentSync,
    enablePublicChatSync,
    saveChatToFirebase,
    savePublicChatToD1,
    reportTrackingView,
    saveWebsiteContentToFirebase,
    saveShipmentToFirebase,
    deleteShipmentFromFirebase,
    permanentlyDeleteChat,
    permanentlyDeleteChatMessage,
    generateTrackingId: () => {
      const number = Math.floor(10000 + Math.random() * 90000);
      return 'EKD-' + number;
    },
    generatePin: () => String(Math.floor(1000 + Math.random() * 9000))
  };
})();
