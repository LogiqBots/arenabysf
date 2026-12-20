const cache = {};
/** Load a classic <script> once (vendor libraries in /assets/vendor, Razorpay checkout). */
export function loadScript(src) {
  if (!cache[src]) {
    cache[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { delete cache[src]; reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  return cache[src];
}
