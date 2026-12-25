/* ==========================================================================
   Rayvexo — Vanilla JavaScript Enhancements
   No frameworks | Progressive enhancement | Real backend form submission
   ========================================================================== */

(function () {
  'use strict';

  /* ---------- 1. Dynamic Copyright Year ---------- */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ---------- 2. Mobile Navigation Drawer ---------- */
  var menuToggle = document.querySelector('[data-menu-toggle]');
  var mobileNav = document.querySelector('[data-mobile-nav]');

  function setMenuOpen(open) {
    if (!menuToggle || !mobileNav) return;
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    mobileNav.classList.toggle('is-open', open);
    mobileNav.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.style.overflow = open ? 'hidden' : '';

    var openIcon = menuToggle.querySelector('[data-icon-open]');
    var closeIcon = menuToggle.querySelector('[data-icon-close]');
    if (openIcon && closeIcon) {
      openIcon.style.display = open ? 'none' : 'block';
      closeIcon.style.display = open ? 'block' : 'none';
    }
  }

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', function () {
      var isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      setMenuOpen(!isOpen);
    });

    mobileNav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        setMenuOpen(false);
      });
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        setMenuOpen(false);
        menuToggle.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth >= 960 && menuToggle.getAttribute('aria-expanded') === 'true') {
        setMenuOpen(false);
      }
    });
  }

  /* ---------- 3. Accessible FAQ Accordion ---------- */
  var faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(function (item) {
    var trigger = item.querySelector('.faq-trigger');
    if (!trigger) return;

    trigger.addEventListener('click', function () {
      var isOpen = item.getAttribute('data-open') === 'true';

      faqItems.forEach(function (other) {
        if (other !== item) {
          other.setAttribute('data-open', 'false');
          var otherBtn = other.querySelector('.faq-trigger');
          if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
        }
      });

      item.setAttribute('data-open', isOpen ? 'false' : 'true');
      trigger.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
    });
  });

  /* ---------- 4. Preselect Service from URL Query Parameter ---------- */
  var params = new URLSearchParams(window.location.search);
  var requestedService = params.get('service');
  if (requestedService) {
    document.querySelectorAll('select[name="service"]').forEach(function (select) {
      for (var i = 0; i < select.options.length; i += 1) {
        if (select.options[i].value.toLowerCase() === requestedService.toLowerCase()) {
          select.selectedIndex = i;
          break;
        }
      }
    });
  }

  /* ---------- 5. Contact Form Validation & Real Backend Submission ---------- */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var WHATSAPP_NUMBER = '918428097971';

  function setFieldError(form, fieldName, message) {
    var fieldEl = form.querySelector('[data-field="' + fieldName + '"]');
    if (!fieldEl) return;
    var errEl = fieldEl.querySelector('.field-error');
    if (message) {
      fieldEl.classList.add('has-error');
      if (errEl) errEl.textContent = message;
    } else {
      fieldEl.classList.remove('has-error');
      if (errEl) errEl.textContent = '';
    }
  }

  function showFormStatus(form, type, heading, bodyText, whatsappHref) {
    var statusEl = form.querySelector('[data-form-status]');
    if (!statusEl) return;
    statusEl.className = 'form-status ' + (type === 'success' ? 'is-success' : 'is-error');
    statusEl.textContent = '';

    var strong = document.createElement('strong');
    strong.textContent = heading;
    statusEl.appendChild(strong);

    var p = document.createElement('span');
    p.textContent = bodyText;
    statusEl.appendChild(p);

    if (whatsappHref) {
      var br = document.createElement('br');
      statusEl.appendChild(br);
      var waLink = document.createElement('a');
      waLink.href = whatsappHref;
      waLink.target = '_blank';
      waLink.rel = 'noopener noreferrer';
      waLink.textContent = 'Continue this enquiry on WhatsApp';
      waLink.style.display = 'inline-block';
      waLink.style.marginTop = '0.5rem';
      waLink.style.fontWeight = '600';
      waLink.style.textDecoration = 'underline';
      statusEl.appendChild(waLink);
    }
  }

  function buildWhatsAppUrl(data) {
    var lines = [
      'Hello Rayvexo, I would like to discuss a project.',
      data.name ? 'Name: ' + data.name : '',
      data.businessName ? 'Business: ' + data.businessName : '',
      data.service ? 'Service: ' + data.service : '',
      data.phone ? 'Phone: ' + data.phone : '',
      data.message ? 'Project details: ' + data.message : '',
    ].filter(Boolean);
    return 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(lines.join('\n'));
  }

  function validateForm(form) {
    var values = {
      name: (form.elements.namedItem('name')?.value || '').trim(),
      email: (form.elements.namedItem('email')?.value || '').trim(),
      phone: (form.elements.namedItem('phone')?.value || '').trim(),
      businessName: (form.elements.namedItem('businessName')?.value || '').trim(),
      service: (form.elements.namedItem('service')?.value || '').trim(),
      message: (form.elements.namedItem('message')?.value || '').trim(),
      website: (form.elements.namedItem('website')?.value || '').trim(),
    };

    var valid = true;

    if (values.name.length < 2) {
      setFieldError(form, 'name', 'Please enter your full name.');
      valid = false;
    } else {
      setFieldError(form, 'name', '');
    }

    if (!EMAIL_RE.test(values.email)) {
      setFieldError(form, 'email', 'Please enter a valid email address.');
      valid = false;
    } else {
      setFieldError(form, 'email', '');
    }

    var digits = values.phone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      setFieldError(form, 'phone', 'Please enter a valid phone or WhatsApp number.');
      valid = false;
    } else {
      setFieldError(form, 'phone', '');
    }

    if (!values.service) {
      setFieldError(form, 'service', 'Please select the service you need.');
      valid = false;
    } else {
      setFieldError(form, 'service', '');
    }

    if (values.message.length < 15) {
      setFieldError(form, 'message', 'Please describe your project (at least 15 characters).');
      valid = false;
    } else {
      setFieldError(form, 'message', '');
    }

    return {valid: valid, values: values};
  }

  document.querySelectorAll('[data-contact-form]').forEach(function (form) {
    var statusEl = form.querySelector('[data-form-status]');
    var submitBtn = form.querySelector('button[type="submit"]');
    var defaultBtnText = submitBtn ? submitBtn.textContent : 'Send Enquiry';

    ['name', 'email', 'phone', 'service', 'message'].forEach(function (name) {
      var input = form.elements.namedItem(name);
      if (input && input.addEventListener) {
        input.addEventListener('input', function () {
          setFieldError(form, name, '');
        });
        input.addEventListener('change', function () {
          setFieldError(form, name, '');
        });
      }
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (statusEl) {
        statusEl.className = 'form-status';
        statusEl.textContent = '';
      }

      var result = validateForm(form);
      if (!result.valid) {
        var firstError = form.querySelector('.field.has-error input, .field.has-error select, .field.has-error textarea');
        if (firstError) firstError.focus();
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending enquiry...';
      }

      try {
        var response = await fetch('/api/contact', {
          method: 'POST',
          headers: {'Content-Type': 'application/json', Accept: 'application/json'},
          body: JSON.stringify(result.values),
        });

        var payload = null;
        try {
          payload = await response.json();
        } catch (_err) {
          payload = null;
        }

        if (!response.ok || !payload || payload.success !== true) {
          var serverMsg =
            (payload && payload.error) ||
            'Your enquiry could not be submitted right now. Please try again or reach us directly on WhatsApp.';
          showFormStatus(
            form,
            'error',
            'Submission not completed',
            serverMsg,
            buildWhatsAppUrl(result.values)
          );
          return;
        }

        var refNote = payload.referenceId
          ? ' Reference ID: ' + payload.referenceId + '.'
          : '';
        showFormStatus(
          form,
          'success',
          'Enquiry received',
          'Thank you, ' +
            result.values.name +
            '. Your project details have been saved and our team will reach out shortly.' +
            refNote,
          buildWhatsAppUrl(result.values)
        );
        form.reset();
      } catch (_networkErr) {
        showFormStatus(
          form,
          'error',
          'Network error — enquiry not sent',
          'We could not connect to the submission server. Please check your connection or send your enquiry directly on WhatsApp.',
          buildWhatsAppUrl(result.values)
        );
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = defaultBtnText;
        }
      }
    });
  });
})();
