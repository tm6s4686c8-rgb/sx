/**
 * Das kleine Skript, das jede generierte Seite mitbekommt.
 * Ohne Abhängigkeiten, ohne Tracking – nur Menü und Formularprüfung.
 */
export function renderJs(): string {
  return `/* Automatisch erzeugt von Sitesmith */
(function () {
  'use strict';

  // Mobiles Menü
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('hauptmenue');
  if (toggle && nav) {
    var mobile = window.matchMedia('(max-width: 720px)');
    var sync = function () {
      var isMobile = mobile.matches;
      nav.hidden = isMobile;
      toggle.setAttribute('aria-expanded', 'false');
    };
    sync();
    mobile.addEventListener('change', sync);
    toggle.addEventListener('click', function () {
      var open = nav.hidden;
      nav.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (event) {
      if (event.target.tagName === 'A' && mobile.matches) sync();
    });
  }

  // Kontaktformular: prüfen und als vorbereitete E-Mail öffnen
  var form = document.querySelector('form[data-contact]');
  if (!form) return;

  var showError = function (field, message) {
    var box = field.parentElement.querySelector('.field-error');
    if (box) box.textContent = message;
    field.setAttribute('aria-invalid', message ? 'true' : 'false');
    return !message;
  };

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var name = form.elements.namedItem('name');
    var email = form.elements.namedItem('email');
    var message = form.elements.namedItem('nachricht');

    var ok = true;
    ok = showError(name, name.value.trim() ? '' : 'Bitte tragen Sie Ihren Namen ein.') && ok;
    ok = showError(email, /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email.value.trim()) ? '' : 'Bitte eine gültige E-Mail-Adresse angeben.') && ok;
    ok = showError(message, message.value.trim().length >= 10 ? '' : 'Bitte beschreiben Sie Ihr Anliegen kurz (mindestens 10 Zeichen).') && ok;
    if (!ok) return;

    var to = form.getAttribute('data-contact');
    var subject = 'Anfrage über die Website von ' + (form.getAttribute('data-brand') || '');
    var body = 'Name: ' + name.value + '\\nE-Mail: ' + email.value + '\\n\\n' + message.value;
    window.location.href =
      'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);

    var note = form.querySelector('.form-note');
    if (note) note.textContent = 'Ihr E-Mail-Programm wurde geöffnet. Bitte schicken Sie die vorbereitete Nachricht ab.';
  });
})();
`;
}
