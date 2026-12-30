// The links and native disclosures stay usable when scripting is disabled.
(() => {
  'use strict';
  const header = document.querySelector('.psywerx-global-header');
  if (!header) return;
  const menus = header.querySelectorAll('details');
  function closeExcept(target) {
    for (const menu of menus) if (menu.open && !menu.contains(target)) menu.open = false;
  }
  // Defer closing siblings on a tap until after the new summary is clicked.
  // Otherwise collapsing the open panel moves the next item beneath the pointer.
  document.addEventListener('focusin', event => {
    if (!header.contains(event.target) || event.target.matches(':focus-visible')) closeExcept(event.target);
  });
  document.addEventListener('click', event => {
    if (event.target.closest('.psywerx-global-header a')) closeExcept(null);
    else closeExcept(event.target);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    // Close the innermost disclosure first on phones.
    const menu = Array.from(menus).reverse().find(item => item.open);
    if (menu) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  for (const menu of menus) {
    menu.addEventListener('toggle', () => {
      if (!menu.open) for (const child of menu.querySelectorAll('details[open]')) child.open = false;
    });
  }
  matchMedia('(max-width: 980px)').addEventListener('change', () => closeExcept(null));
  if (location.pathname === '/homepage-preview/') {
    for (const a of header.querySelectorAll('a[href^="/#"]')) a.href = a.hash;
  }
  const mark = () => {
    const path = location.pathname.replace(/index\.html$/, '');
    const section = location.hash;
    const current = path === '/homepage-preview/' ? '/' : path;
    const sectionLink = section && Array.from(header.querySelectorAll('a')).some(a => a.hash === section);
    for (const a of header.querySelectorAll('nav a')) {
      if ((a.pathname === current || a.pathname === path) && a.hash === (sectionLink ? section : '')) {
        a.setAttribute('aria-current', sectionLink ? 'location' : 'page');
      } else a.removeAttribute('aria-current');
    }
  };
  mark();
  window.addEventListener('hashchange', mark);
})();
