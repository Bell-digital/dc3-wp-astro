// Replaces Gravity Forms submission on the static site.
// Keeps the original Gravity Forms markup/styling; posts fields to /api/contact
// (Cloudflare Pages Function) and shows the same confirmation element Gravity
// Forms used, so the LinkedIn conversion watcher (gform_confirmation_message_3) still fires.
(function () {
  // Cloudflare Turnstile site key. Leave empty to run without Turnstile.
  var TURNSTILE_SITE_KEY = '';
  var CONFIRMATION = 'Thanks for contacting us! We will get in touch with you shortly.';

  function labelFor(form, el) {
    var field = el.closest('.gfield');
    if (!field) return el.name;
    var main = field.querySelector('.gfield_label');
    var mainText = main ? main.textContent.replace('(Required)', '').trim() : el.name;
    var sub = el.id ? field.querySelector('label[for="' + el.id + '"]') : null;
    if (sub && !sub.classList.contains('gfield_label') && !sub.closest('.gchoice')) {
      return mainText + ' - ' + sub.textContent.trim();
    }
    return mainText;
  }

  function showError(field, msg) {
    field.classList.add('gfield_error');
    if (!field.querySelector('.validation_message')) {
      var d = document.createElement('div');
      d.className = 'gfield_description validation_message gfield_validation_message';
      d.textContent = msg;
      field.appendChild(d);
    }
  }

  function validate(form) {
    var ok = true;
    form.querySelectorAll('.gfield').forEach(function (f) {
      f.classList.remove('gfield_error');
      var v = f.querySelector('.validation_message');
      if (v) v.remove();
    });
    form.querySelectorAll('.gfield_contains_required').forEach(function (field) {
      var inputs = field.querySelectorAll('input:not([type=hidden]), textarea, select');
      var checks = field.querySelectorAll('input[type=checkbox], input[type=radio]');
      var filled;
      if (checks.length) {
        filled = Array.prototype.some.call(checks, function (c) { return c.checked; });
      } else {
        filled = Array.prototype.every.call(inputs, function (i) {
          // optional sub-inputs (e.g. Address Line 2) are not marked aria-required
          return i.getAttribute('aria-required') === 'false' || i.value.trim() !== '';
        });
      }
      if (!filled) { ok = false; showError(field, 'This field is required.'); }
      var email = field.querySelector('input[type=email]');
      if (filled && email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
        ok = false; showError(field, 'Please enter a valid email address.');
      }
    });
    return ok;
  }

  function init(form) {
    var formId = form.getAttribute('data-dc3-form');
    form.setAttribute('novalidate', '');
    // honeypot
    var hp = document.createElement('input');
    hp.type = 'text'; hp.name = '_hp'; hp.tabIndex = -1; hp.autocomplete = 'off';
    hp.setAttribute('aria-hidden', 'true');
    hp.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0';
    form.appendChild(hp);

    var tsBox = null;
    if (TURNSTILE_SITE_KEY) {
      tsBox = document.createElement('div');
      tsBox.className = 'cf-turnstile';
      tsBox.setAttribute('data-sitekey', TURNSTILE_SITE_KEY);
      tsBox.setAttribute('data-appearance', 'interaction-only');
      var footer = form.querySelector('.gform_footer');
      (footer || form).insertBefore(tsBox, footer ? footer.firstChild : null);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validate(form)) return;
      var fields = [];
      var seen = {};
      form.querySelectorAll('input, textarea, select').forEach(function (el) {
        if (!el.name || /^(gform_|is_submit_|state_|_hp$|cf-turnstile-response$)/.test(el.name)) return;
        if (el.type === 'hidden' || el.type === 'submit') return;
        if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
        // Gravity Forms' own honeypot field (hidden "X/Twitter" etc.)
        if (el.closest('.gform_validation_container')) { if (el.value) hp.value = el.value; return; }
        var label = labelFor(form, el);
        var value = el.value.trim();
        if (seen[label] !== undefined) { fields[seen[label]].value += ', ' + value; return; }
        seen[label] = fields.length;
        fields.push({ label: label, value: value });
      });
      var title = (document.querySelector('h1') || {}).textContent || document.title;
      var payload = {
        formId: formId,
        page: location.pathname,
        pageTitle: title.trim(),
        fields: fields,
        _hp: hp.value,
        turnstileToken: (form.querySelector('[name="cf-turnstile-response"]') || {}).value || ''
      };
      var btn = form.querySelector('[type=submit]');
      if (btn) btn.disabled = true;
      fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || !j.ok) throw new Error(j.error || 'Send failed');
        });
      }).then(function () {
        var wrap = document.getElementById('gform_wrapper_' + formId) || form;
        var conf = document.createElement('div');
        conf.id = 'gform_confirmation_wrapper_' + formId;
        conf.className = 'gform_confirmation_wrapper';
        conf.innerHTML = '<div id="gform_confirmation_message_' + formId +
          '" class="gform_confirmation_message_' + formId + ' gform_confirmation_message"></div>';
        conf.firstChild.textContent = CONFIRMATION;
        wrap.parentNode.replaceChild(conf, wrap);
        if (window.gtag) window.gtag('event', 'generate_lead', { form_id: formId, page_path: location.pathname });
        // Toolkit form: WordPress sent people to the download page after submitting.
        if (formId === '2') setTimeout(function () { location.href = '/toolkit-gated/'; }, 400);
      }).catch(function () {
        if (btn) btn.disabled = false;
        var msg = form.querySelector('.dc3-form-error');
        if (!msg) {
          msg = document.createElement('div');
          msg.className = 'gform_validation_errors dc3-form-error';
          msg.setAttribute('role', 'alert');
          form.insertBefore(msg, form.firstChild);
        }
        msg.textContent = 'Sorry, your message could not be sent. Please try again or call us at 361-882-3444.';
      });
    });
  }

  function boot() {
    var forms = document.querySelectorAll('form[data-dc3-form]');
    forms.forEach(init);
    if (forms.length && TURNSTILE_SITE_KEY) {
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true; s.defer = true;
      document.head.appendChild(s);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
