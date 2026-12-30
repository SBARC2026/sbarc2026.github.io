/* Reads the hand from the camera pictures inside this computer. Nothing is sent out and nothing is saved.
   Uses MediaPipe Hand Landmarker (Apache 2.0), kept in this folder. */
import {FilesetResolver, HandLandmarker} from './vision_bundle.mjs';
/* a second lock: this file can only read from the SBARC site itself */
const own = u => new URL(u && u.url || u, self.location.href).origin === self.location.origin || /^(blob|data):/.test(String(u && u.url || u));
const f0 = self.fetch.bind(self);
self.fetch = (u, o) => own(u) && !(o && /post/i.test(o.method || '')) ? f0(u, o) : Promise.reject(new Error('blocked'));
const x0 = self.XMLHttpRequest.prototype.open;
self.XMLHttpRequest.prototype.open = function (m, u, ...r) { if (!own(u) || /post/i.test(m)) throw new Error('blocked'); return x0.call(this, m, u, ...r); };
if (self.navigator && self.navigator.sendBeacon) self.navigator.sendBeacon = () => false;
self.WebSocket = undefined;
let H = null;
self.onmessage = async e => {
  const m = e.data;
  if (m.start) {
    try {
      const b = new URL('.', import.meta.url).href;
      const f = await FilesetResolver.forVisionTasks(b, true);
      const mk = d => HandLandmarker.createFromOptions(f, {baseOptions: {modelAssetPath: b + 'hand_landmarker.task', delegate: d}, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .55, minHandPresenceConfidence: .55, minTrackingConfidence: .5});
      try { H = await mk(m.cpu ? 'CPU' : 'GPU'); } catch (x) { H = await mk('CPU'); }
      self.postMessage({ready: 1});
    } catch (x) { self.postMessage({err: String(x && x.message || x)}); }
    return;
  }
  if (m.img) {
    let L = null;
    try { const r = H.detectForVideo(m.img, m.t); L = r.landmarks && r.landmarks[0] ? r.landmarks[0].map(p => [p.x, p.y]) : null; } catch (x) { self.postMessage({err: String(x && x.message || x)}); }
    m.img.close();
    self.postMessage({L, t: m.t});
  }
};
