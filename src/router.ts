import { useEffect, useState } from 'preact/hooks';

export interface Route {
  path: string[]; // "#/coffee/abc" → ["coffee", "abc"]
  query: URLSearchParams;
}

function parse(): Route {
  const raw = location.hash.replace(/^#\/?/, '');
  const [p, q = ''] = raw.split('?');
  return { path: p.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => {
      setRoute(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function go(to: string, replace = false) {
  const hash = to.startsWith('#') ? to : `#${to}`;
  if (replace) {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = hash;
  }
}

/** Înapoi în istoric dacă venim din aplicație, altfel la ruta dată. */
export function back(fallback: string) {
  if (history.length > 1 && sessionStorage.getItem('navigated')) history.back();
  else go(fallback, true);
}

window.addEventListener('hashchange', () => sessionStorage.setItem('navigated', '1'));
