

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
        initIsotope.arrange({
          filter: this.getAttribute('data-filter')
        });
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

  form.addEventListener("submit", function (event) {

    event.preventDefault();

    loading.classList.remove("show");
    error.classList.remove("show");
    success.classList.remove("show");

    error.textContent = "";
    success.textContent = "";

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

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

    // Also store the message so it appears on the admin page.
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const ref = "AP-" + Array.from(crypto.getRandomValues(new Uint8Array(10)), n => chars[n % chars.length]).join("");
    const saved = window.AP_DB ? fetch(AP_DB.url + "/rest/v1/enquiries", {
      method: "POST",
      keepalive: true,
      headers: { apikey: AP_DB.key, Authorization: "Bearer " + AP_DB.key, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ ref, name, phone, email, location: "Not provided", project_type: "Contact message",
        scope: "General enquiry", details: "Subject: " + subject + "\n\n" + message })
    }).then(res => res.ok, () => false) : Promise.resolve(false);

    loading.classList.add("show");
    submit.disabled = true;

    try {

      const whatsappWindow = window.open(whatsappURL, "_blank");

      // "noopener" in the features string makes window.open return null,
      // so detach the opener afterwards to keep popup detection working.
      if (whatsappWindow) whatsappWindow.opener = null;

      saved.then(ok => {
        if (!ok) return;
        success.textContent = "Your message is saved (reference " + ref + "). " + success.textContent;
        success.classList.add("show");
      });

      if (whatsappWindow) {
        success.textContent =
          "WhatsApp opened. Please review and send your enquiry.";
        success.classList.add("show");
      } else {
        error.textContent =
          "WhatsApp popup blocked. Please allow popups or contact us directly.";
        error.classList.add("show");
      }

    } catch (err) {

      error.textContent =
        "Unable to open WhatsApp. Please try again.";
      error.classList.add("show");

    } finally {

      loading.classList.remove("show");
      submit.disabled = false;

    }

  });

});
