(function () {
  const form = document.getElementById('contactForm');
  const status = document.getElementById('status');

  if (!form) return;

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const store = window.ekdStorage.getStore();

    store.contacts.push({
      id: Date.now(),
      name: document.getElementById('name').value,
      email: document.getElementById('email').value,
      phone: document.getElementById('phone').value,
      subject: document.getElementById('subject').value,
      message: document.getElementById('message').value,
      createdAt: new Date().toISOString()
    });

    window.ekdStorage.setStore(store);
    status.textContent = 'Message sent successfully. We will respond shortly.';
    status.style.color = '#0f7a3c';
    form.reset();
  });
})();
