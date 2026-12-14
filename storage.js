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

  function setStore(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    window.dispatchEvent(new Event('storage'));
    if (firebaseSyncActive && !firebaseSyncing) syncStoreToFirebase(data);
    if (!firebaseSyncActive && publicChatDocumentId && data.chats[publicChatDocumentId]) {
      syncPublicChatToFirebase(publicChatDocumentId, data.chats[publicChatDocumentId]);
    }
  }

  async function syncPublicChatToFirebase(id, chat) {
    try {
      const firebase = await import('./firebase.js');
      await firebase.setDoc(firebase.doc(firebase.db, 'chats', id), chat);
    } catch (error) {
      console.warn('Public chat could not be saved to Firebase.', error);
    }
  }

  async function saveWebsiteContentToFirebase(content) {
    if (!firebaseApi || !firebaseApi.auth.currentUser) {
      throw new Error('You must be signed in to update website content.');
    }
    await firebaseApi.setDoc(firebaseApi.doc(firebaseApi.db, 'websiteContent', 'main'), content);
  }

  async function permanentlyDeleteChat(id) {
    const store = getStore();
    delete store.chats[id];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    if (firebaseApi && firebaseApi.auth && firebaseApi.auth.currentUser) {
      try {
        await firebaseApi.deleteDoc(firebaseApi.doc(firebaseApi.db, 'chats', id));
      } catch (error) {
        console.warn('Chat document could not be deleted from Firebase.', error);
      }
    }
  }

  async function permanentlyDeleteChatMessage(id, messageIndex) {
    const store = getStore();
    const chat = store.chats[id];
    if (!chat || !Array.isArray(chat.messages) || !chat.messages[messageIndex]) return false;
    chat.messages.splice(messageIndex, 1);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    if (firebaseApi && firebaseApi.auth && firebaseApi.auth.currentUser) {
      try {
        await firebaseApi.setDoc(firebaseApi.doc(firebaseApi.db, 'chats', id), chat);
      } catch (error) {
        console.warn('Chat message could not be deleted from Firebase.', error);
      }
    }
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
  }

  async function enableFirebaseSync() {
    if (firebaseSyncActive) return;
    try {
      firebaseApi = await import('./firebase.js');
      if (!firebaseApi.auth.currentUser) return;
      firebaseSyncActive = true;
      const { db, collection, doc, getDocs, getDoc, onSnapshot } = firebaseApi;
      const current = getStore();
      const [shipmentDocs, chatDocs, quoteDocs, contactDocs, contentDoc] = await Promise.all([
        getDocs(collection(db, 'shipments')),
        getDocs(collection(db, 'chats')),
        getDocs(collection(db, 'quotes')),
        getDocs(collection(db, 'contacts')),
        getDoc(doc(db, 'websiteContent', 'main'))
      ]);
      const hasCloudData = !shipmentDocs.empty || !chatDocs.empty || !quoteDocs.empty || !contactDocs.empty || contentDoc.exists();
      if (hasCloudData) {
        applyFirebaseStore({
          shipments: shipmentDocs.docs.map((item) => item.data()),
          chats: Object.fromEntries(chatDocs.docs.map((item) => [item.id, item.data()])),
          quotes: quoteDocs.docs.map((item) => item.data()),
          contacts: contactDocs.docs.map((item) => item.data()),
          content: contentDoc.exists() ? { ...current.content, ...contentDoc.data() } : current.content
        });
      } else {
        await syncStoreToFirebase(current);
      }
      firebaseUnsubscribers.push(onSnapshot(collection(db, 'shipments'), (snapshot) => applyFirebaseStore({ shipments: snapshot.docs.map((item) => item.data()) })));
      firebaseUnsubscribers.push(onSnapshot(collection(db, 'chats'), (snapshot) => applyFirebaseStore({ chats: Object.fromEntries(snapshot.docs.map((item) => [item.id, item.data()])) })));
      firebaseUnsubscribers.push(onSnapshot(doc(db, 'websiteContent', 'main'), (snapshot) => { if (snapshot.exists()) applyFirebaseStore({ content: { ...getStore().content, ...snapshot.data() } }); }));
      firebaseUnsubscribers.push(onSnapshot(collection(db, 'quotes'), (snapshot) => applyFirebaseStore({ quotes: snapshot.docs.map((item) => item.data()) })));
      firebaseUnsubscribers.push(onSnapshot(collection(db, 'contacts'), (snapshot) => applyFirebaseStore({ contacts: snapshot.docs.map((item) => item.data()) })));
      firebaseUnsubscribers.push(onSnapshot(collection(db, 'trackingViews'), (snapshot) => {
        const activities = snapshot.docs
          .map((item) => ({ id: item.id, ...item.data() }))
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

        if (!trackingViewsLoaded) {
          trackingViewsLoaded = true;
          if (activities[0]) {
            window.dispatchEvent(new CustomEvent('ekd-tracking-view', {
              detail: { ...activities[0], notify: false },
              cancelable: false
            }));
          }
          return;
        }

        const latest = activities[0];
        if (latest) {
          window.dispatchEvent(new CustomEvent('ekd-tracking-view', {
            detail: { ...latest, notify: true },
            cancelable: false
          }));
        }
      }));
    } catch (error) {
      console.warn('Firebase data sync unavailable; using local cache.', error);
    }
  }

  async function enablePublicContentSync() {
    if (publicContentSyncActive) return;
    try {
      const firebase = await import('./firebase.js');
      publicContentSyncActive = true;
      firebase.onSnapshot(firebase.doc(firebase.db, 'websiteContent', 'main'), (snapshot) => {
        if (snapshot.exists()) applyFirebaseStore({ content: { ...getStore().content, ...snapshot.data() } });
      });
    } catch (error) {
      console.warn('Public Firebase content is unavailable; using local cache.', error);
    }
  }

  async function enablePublicShipmentSync(id) {
    if (!id) return;
    try {
      const firebase = await import('./firebase.js');
      publicShipmentSyncActive = true;
      if (publicShipmentUnsubscriber) publicShipmentUnsubscriber();
      publicShipmentUnsubscriber = firebase.onSnapshot(firebase.doc(firebase.db, 'shipments', id), (snapshot) => {
        const store = getStore();
        const existing = store.shipments.filter((shipment) => shipment.trackingId !== id);
        const shipments = snapshot.exists() ? [...existing, snapshot.data()] : existing;
        applyFirebaseStore({ shipments });
      });
    } catch (error) {
      console.warn('Public shipment sync is unavailable; using local cache.', error);
      publicShipmentSyncActive = false;
    }
  }

  async function enablePublicChatSync(id) {
    if (!id) return;
    publicChatDocumentId = id;
    try {
      const firebase = await import('./firebase.js');
      firebase.onSnapshot(firebase.doc(firebase.db, 'chats', id), (snapshot) => {
        if (!snapshot.exists()) return;
        const store = getStore();
        store.chats[id] = snapshot.data();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
        window.dispatchEvent(new Event('storage'));
      });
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
      const firebase = await import('./firebase.js');
      const activityId =
        String(shipment.trackingId).replace(/[^a-zA-Z0-9]/g, '') +
        '-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
      await firebase.setDoc(firebase.doc(firebase.db, 'trackingViews', activityId), {
        trackingId: shipment.trackingId,
        pin: shipment.pin,
        type: 'tracking_view',
        createdAt: new Date().toISOString()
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
    getStore,
    setStore,
    getContent: () => getStore().content,
    setContent: (content) => {
      const store = getStore();
      store.content = content;
      setStore(store);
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
    reportTrackingView,
    saveWebsiteContentToFirebase,
    permanentlyDeleteChat,
    permanentlyDeleteChatMessage,
    generateTrackingId: () => {
      const number = Math.floor(10000 + Math.random() * 90000);
      return 'EKD-' + number;
    },
    generatePin: () => String(Math.floor(1000 + Math.random() * 9000))
  };
})();
