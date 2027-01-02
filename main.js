

(function() {
  "use strict";

  /**
   * Apply .scrolled class to the body as the page is scrolled down
   */
  function toggleScrolled() {
    const selectBody = document.querySelector('body');
    const selectHeader = document.querySelector('#header');
    if (!selectHeader.classList.contains('scroll-up-sticky') && !selectHeader.classList.contains('sticky-top') && !selectHeader.classList.contains('fixed-top')) return;
    window.scrollY > 100 ? selectBody.classList.add('scrolled') : selectBody.classList.remove('scrolled');
  }

  document.addEventListener('scroll', toggleScrolled);
  window.addEventListener('load', toggleScrolled);

  /**
   * Mobile nav toggle
   */
  const mobileNavToggleBtn = document.querySelector('.mobile-nav-toggle');

  function mobileNavToogle() {
    document.querySelector('body').classList.toggle('mobile-nav-active');
    mobileNavToggleBtn.classList.toggle('bi-list');
    mobileNavToggleBtn.classList.toggle('bi-x');
  }
  if (mobileNavToggleBtn) {
    mobileNavToggleBtn.addEventListener('click', mobileNavToogle);
  }

  /**
   * Hide mobile nav on same-page/hash links
   */
  document.querySelectorAll('#navmenu a').forEach(navmenu => {
    navmenu.addEventListener('click', () => {
      if (document.querySelector('.mobile-nav-active')) {
        mobileNavToogle();
      }
    });

  });

  /**
   * Toggle mobile nav dropdowns
   */
  document.querySelectorAll('.navmenu .toggle-dropdown').forEach(navmenu => {
    navmenu.addEventListener('click', function(e) {
      e.preventDefault();
      this.parentNode.classList.toggle('active');
      this.parentNode.nextElementSibling.classList.toggle('dropdown-active');
      e.stopImmediatePropagation();
    });
  });

  /**
   * Preloader
   */
  const preloader = document.querySelector('#preloader');
  if (preloader) {
    window.addEventListener('load', () => {
      preloader.remove();
    });
  }

  /**
   * Scroll top button
   */
  let scrollTop = document.querySelector('.scroll-top');

  function toggleScrollTop() {
    if (scrollTop) {
      window.scrollY > 100 ? scrollTop.classList.add('active') : scrollTop.classList.remove('active');
    }
  }
  if (scrollTop) {
    scrollTop.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    });
  }

  window.addEventListener('load', toggleScrollTop);
  document.addEventListener('scroll', toggleScrollTop);

  /**
   * Animation on scroll function and init
   */
  function aosInit() {
    if (typeof AOS !== 'undefined') {
      AOS.init({
        duration: 600,
        easing: 'ease-in-out',
        once: true,
        mirror: false
      });
    }
  }
  window.addEventListener('load', aosInit);

  /**
   * Initiate Pure Counter
   */
  if (typeof PureCounter !== 'undefined') {
    new PureCounter();
  }

  /**
   * Initiate glightbox
   */
  if (typeof GLightbox !== 'undefined') {
    GLightbox({
      selector: '.glightbox'
    });
  }

  /**
   * Init isotope layout and filters
   */
  if (typeof imagesLoaded !== 'undefined' && typeof Isotope !== 'undefined') {
  document.querySelectorAll('.isotope-layout').forEach(function(isotopeItem) {
    let layout = isotopeItem.getAttribute('data-layout') ?? 'masonry';
    let filter = isotopeItem.getAttribute('data-default-filter') ?? '*';
    let sort = isotopeItem.getAttribute('data-sort') ?? 'original-order';

    let initIsotope;
    imagesLoaded(isotopeItem.querySelector('.isotope-container'), function() {
      initIsotope = new Isotope(isotopeItem.querySelector('.isotope-container'), {
        itemSelector: '.isotope-item',
        layoutMode: layout,
        filter: filter,
        sortBy: sort
      });
    });

    isotopeItem.querySelectorAll('.isotope-filters li').forEach(function(filters) {
      filters.addEventListener('click', function() {
        isotopeItem.querySelector('.isotope-filters .filter-active').classList.remove('filter-active');
        this.classList.add('filter-active');
        if (initIsotope) {
          initIsotope.arrange({
            filter: this.getAttribute('data-filter')
          });
        }
        if (typeof aosInit === 'function') {
          aosInit();
        }
      }, false);
    });

  });
  }

  /**
   * Frequently Asked Questions Toggle
   */
  document.querySelectorAll('.faq-item h3, .faq-item .faq-toggle, .faq-item .faq-header').forEach((faqItem) => {
    faqItem.addEventListener('click', () => {
      faqItem.parentNode.classList.toggle('faq-active');
    });
  });

  /**
   * Init swiper sliders
   */
  function initSwiper() {
    if (typeof Swiper === 'undefined') return;
    document.querySelectorAll(".init-swiper").forEach(function(swiperElement) {
      let config = JSON.parse(
        swiperElement.querySelector(".swiper-config").innerHTML.trim()
      );

      if (swiperElement.classList.contains("swiper-tab")) {
        initSwiperWithCustomPagination(swiperElement, config);
      } else {
        new Swiper(swiperElement, config);
      }
    });
  }

  window.addEventListener("load", initSwiper);

  /**
   * Correct scrolling position upon page load for URLs containing hash links.
   */
  window.addEventListener('load', function(e) {
    if (window.location.hash) {
      if (document.querySelector(window.location.hash)) {
        setTimeout(() => {
          let section = document.querySelector(window.location.hash);
          let scrollMarginTop = getComputedStyle(section).scrollMarginTop;
          window.scrollTo({
            top: section.offsetTop - parseInt(scrollMarginTop),
            behavior: 'smooth'
          });
        }, 100);
      }
    }
  });

  /**
   * Navmenu Scrollspy
   */
  let navmenulinks = document.querySelectorAll('.navmenu a');

  function navmenuScrollspy() {
    navmenulinks.forEach(navmenulink => {
      if (!navmenulink.hash) return;
      let section = document.querySelector(navmenulink.hash);
      if (!section) return;
      let position = window.scrollY + 200;
      if (position >= section.offsetTop && position <= (section.offsetTop + section.offsetHeight)) {
        document.querySelectorAll('.navmenu a.active').forEach(link => link.classList.remove('active'));
        navmenulink.classList.add('active');
      } else {
        navmenulink.classList.remove('active');
      }
    })
  }
  window.addEventListener('load', navmenuScrollspy);
  document.addEventListener('scroll', navmenuScrollspy);

})();






























/* =========================================
   AUTOPAS24 CONTACT FORM
   WhatsApp Enquiry Integration
========================================= */

document.addEventListener("DOMContentLoaded", function () {

  const form = document.getElementById("autopas24ContactForm");

  if (!form || form.dataset.initialized === "true") return;

  form.dataset.initialized = "true";

  const loading = document.getElementById("contactLoading");
  const error = document.getElementById("contactError");
  const success = document.getElementById("contactSuccess");
  const submit = document.getElementById("contactSubmit");

  const whatsappNumber = "919344288223";

  function newRef() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return "AP-" + Array.from(crypto.getRandomValues(new Uint8Array(10)), n => chars[n % chars.length]).join("");
  }

  async function getAccessToken() {
    if (!window.supabase || !window.AP_DB) return null;
    try {
      const client = window.supabase.createClient(AP_DB.url, AP_DB.key);
      const { data } = await client.auth.getSession();
      return data?.session || null;
    } catch (_) {
      return null;
    }
  }

  form.addEventListener("submit", async function (event) {

    event.preventDefault();
    if (submit.disabled) return;

    loading.classList.remove("show");
    error.classList.remove("show");
    success.classList.remove("show");

    error.textContent = "";
    success.textContent = "";

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const website = form.elements.website ? form.elements.website.value.trim() : "";
    if (website) return; // honeypot

    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    const phone = form.elements.phone.value.trim();
    const subject = form.elements.subject.value.trim();
    const message = form.elements.message.value.trim();

    if (!name || !email || !phone || !subject || !message) {
      error.textContent = "Please complete all required fields.";
      error.classList.add("show");
      return;
    }

    const enquiry = [
      "AUTOPAS24 - Customer Enquiry",
      "",
      "Name: " + name,
      "Email: " + email,
      "Phone: " + phone,
      "Subject: " + subject,
      "",
      "Message:",
      message
    ].join("\n");

    const whatsappURL =
      "https://wa.me/" +
      whatsappNumber +
      "?text=" +
      encodeURIComponent(enquiry);

    const ref = newRef();
    const payload = {
      ref,
      name,
      phone,
      email,
      location: "Not provided",
      project_type: "Contact message",
      scope: "General enquiry",
      details: "Subject: " + subject + "\n\n" + message
    };

    loading.classList.add("show");
    submit.disabled = true;

    let savedRef = ref;
    let savedOk = false;

    const session = await getAccessToken();
    const headers = { "Content-Type": "application/json" };
    if (session?.access_token) headers.Authorization = "Bearer " + session.access_token;

    try {
      const apiRes = await fetch("/api/enquiries", {
        method: "POST",
        headers,
        body: JSON.stringify(payload)
      });
      if (apiRes.ok) {
        const data = await apiRes.json().catch(() => ({}));
        if (data.ref) savedRef = data.ref;
        savedOk = true;
      } else if ((apiRes.status === 404 || apiRes.status === 405) && window.AP_DB) {
        // Fallback for static previews where Vercel Functions are not mounted.
        const directRow = { ...payload };
        if (session?.user?.id) directRow.user_id = session.user.id;
        const dbRes = await fetch(AP_DB.url + "/rest/v1/enquiries", {
          method: "POST",
          headers: {
            apikey: AP_DB.key,
            Authorization: "Bearer " + (session?.access_token || AP_DB.key),
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          },
          body: JSON.stringify(directRow)
        });
        savedOk = dbRes.ok;
      }
    } catch (_) {
      savedOk = false;
    }

    loading.classList.remove("show");
    submit.disabled = false;

    if (savedOk) {
      success.textContent = "Your message has been saved (reference " + savedRef + "). ";
      const waLink = document.createElement("a");
      waLink.href = whatsappURL;
      waLink.target = "_blank";
      waLink.rel = "noopener noreferrer";
      waLink.textContent = "Continue on WhatsApp";
      success.appendChild(waLink);
      success.classList.add("show");
      form.reset();
    } else {
      error.textContent = "We could not save your message to the server. Please try again or ";
      const waLink = document.createElement("a");
      waLink.href = whatsappURL;
      waLink.target = "_blank";
      waLink.rel = "noopener noreferrer";
      waLink.textContent = "send it directly on WhatsApp.";
      error.appendChild(waLink);
      error.classList.add("show");
    }

  });

});
