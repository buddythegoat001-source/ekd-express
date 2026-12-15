(function () {
  window.ekdStorage.enablePublicContentSync();
  let content = window.ekdStorage.getContent();

  function setText(id, text) {
    const node = document.getElementById(id);
    if (node) node.textContent = text;
  }

  function renderServices() {
    const services = content.services || [];
    const servicesGrid = document.getElementById('servicesGrid');
    if (!servicesGrid) return;

    servicesGrid.innerHTML = services.map((service) => `
      <article class="service-card">
        <img src="${service.image}" alt="${service.title}">
        <div class="service-card-content">
          <h3>${service.title}</h3>
          <p>${service.description}</p>
          <span class="service-price">${service.price || 'Custom quote'}</span>
        </div>
      </article>
    `).join('');
  }

  function renderSite() {
    content = window.ekdStorage.getContent();
    document.title = `${content.brand} | Courier & Logistics Services`;
    setText('brandName', content.brand);
    setText('headerPhone', content.phone);
    setText('headerEmail', content.email);
    setText('heroHeading', content.headline);
    setText('heroText', content.subheadline);
    setText('aboutText', content.aboutText);
    setText('footerText', content.footerText);
    setText('footerPhone', content.phone);
    setText('footerEmail', content.email);
    setText('footerAddress', content.address);

    const heroImage = document.getElementById('heroImage');
    if (heroImage) heroImage.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), url(${content.heroImage})`;

    const aboutImage = document.getElementById('aboutImage');
    if (aboutImage) aboutImage.src = 'https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&w=1200&q=80';

    renderServices();
  }

  document.addEventListener('DOMContentLoaded', function () {
    renderSite();
    window.addEventListener('storage', renderSite);

    const homeTrack = document.getElementById('homeTrack');
    if (homeTrack) {
      homeTrack.addEventListener('click', function () {
        const id = document.getElementById('homeID').value.trim();
        const pin = document.getElementById('homePIN').value.trim();

        if (!id || !pin) {
          alert('Please enter both tracking ID and PIN.');
          return;
        }

        window.location.href = 'track.html?id=' + encodeURIComponent(id) + '&pin=' + encodeURIComponent(pin);
      });
    }

    const quoteForm = document.getElementById('quoteForm');
    if (quoteForm) {
      quoteForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const store = window.ekdStorage.getStore();
        const quote = {
          id: Date.now(),
          origin: document.getElementById('quoteOrigin').value,
          destination: document.getElementById('quoteDestination').value,
          description: document.getElementById('quoteDescription').value,
          weight: document.getElementById('quoteWeight').value,
          dimensions: document.getElementById('quoteDimensions').value,
          name: document.getElementById('quoteName').value,
          email: document.getElementById('quoteEmail').value,
          notes: document.getElementById('quoteNotes').value,
          createdAt: new Date().toISOString()
        };

        store.quotes.push(quote);
        window.ekdStorage.setStore(store);
        window.ekdStorage.apiRequest('/api/quotes', {
          method: 'POST',
          body: quote
        }).catch((error) => console.warn('Quote could not be saved to D1.', error));

        const status = document.getElementById('quoteStatus');
        status.textContent = 'Quote request received. Our team will contact you soon.';
        status.style.color = '#0f7a3c';
        quoteForm.reset();
      });
    }

    const contactForm = document.getElementById('contactForm');
    if (contactForm) {
      contactForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const store = window.ekdStorage.getStore();
        const message = {
          id: Date.now(),
          name: document.getElementById('name').value,
          email: document.getElementById('email').value,
          phone: document.getElementById('phone').value,
          subject: document.getElementById('subject').value,
          message: document.getElementById('message').value,
          createdAt: new Date().toISOString()
        };

        store.contacts.push(message);
        window.ekdStorage.setStore(store);
        window.ekdStorage.apiRequest('/api/contacts', {
          method: 'POST',
          body: message
        }).catch((error) => console.warn('Contact could not be saved to D1.', error));

        const status = document.getElementById('status');
        status.textContent = 'Message sent successfully. We will respond shortly.';
        status.style.color = '#0f7a3c';
        contactForm.reset();
      });
    }
  });
})();
