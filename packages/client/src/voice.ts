import { IceServer, VoiceMode, voiceGainIn } from '@vc/shared';
import { getAudioContext } from './audioCtx';
import { CONNECT_RADIUS, DROP_RADIUS, Located, isInitiator, isStuck, parseVoiceSignal, planPeers, VoiceSignal } from './voicePlan';

interface Peer {
  id: string; pc: RTCPeerConnection; sender: RTCRtpSender | null; initiator: boolean;
  pending: RTCIceCandidateInit[]; hasRemote: boolean;
  gain: GainNode | null; analyser: AnalyserNode | null; el: HTMLAudioElement | null;
  level: number; gainValue: number; createdAt: number; path: 'element' | 'webaudio'; receiver: RTCRtpReceiver | null; blocked: boolean;
}
export interface VoiceOptions {
  send: (to: string, data: VoiceSignal) => void;
  selfId: () => string | null;
  ice: () => IceServer[];
  /** May this remote player open a voice connection to us right now? */
  allow: (id: string) => boolean;
}

const SPEAK_LEVEL = 0.015;
/** Can this browser change loudness through element.volume? (iOS Safari cannot.) */
const VOLUME_WORKS = (() => { try { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; } catch { return false; } })();

/** Voice: in 'near' mode connections only to nearby players with volume from distance; in 'room' mode to everyone. */
export class VoiceManager {
  micOn = false;
  /** near = proximity voice; room = everyone in a private room hears everyone at full volume */
  mode: VoiceMode = 'near';
  private peers = new Map<string, Peer>();
  private ctx?: AudioContext;
  private stream: MediaStream | null = null;
  private track: MediaStreamTrack | null = null;
  private cooldown = new Map<string, number>();
  private buf = new Float32Array(1024);

  constructor(private o: VoiceOptions) {
    const resume = () => { void this.audio().resume(); };
    window.addEventListener('pointerdown', resume, { once: true });
    window.addEventListener('keydown', resume, { once: true });
  }

  private audio(): AudioContext {
    return getAudioContext();
  }

  async setMic(on: boolean): Promise<void> {
    if (!on) {
      this.micOn = false;
      this.track = null;
      this.stream?.getTracks().forEach((t) => t.stop());
      this.stream = null;
      for (const p of this.peers.values()) void p.sender?.replaceTrack(null);
      return;
    }
    if (this.micOn) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone needs a secure (HTTPS) connection');
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, latency: { ideal: 0.01 } } as MediaTrackConstraints, video: false });
    this.stream = s; this.track = s.getAudioTracks()[0];
    this.micOn = true;
    void this.audio().resume();
    for (const p of this.peers.values()) void p.sender?.replaceTrack(this.track);
  }

  private createPeer(id: string, initiator: boolean): Peer {
    const pc = new RTCPeerConnection({ iceServers: this.o.ice() as RTCIceServer[], iceCandidatePoolSize: 2 });
    // The offering side creates the audio transceiver; the answering side uses the one created by the offer.
    const tr = initiator ? pc.addTransceiver('audio', { direction: 'sendrecv' }) : null;
    if (tr && this.track) void tr.sender.replaceTrack(this.track);
    const peer: Peer = { id, pc, sender: tr ? tr.sender : null, initiator, pending: [], hasRemote: false, gain: null, analyser: null, el: null, level: 0, gainValue: 0, createdAt: performance.now(), path: 'element', receiver: null, blocked: false };
    pc.onicecandidate = (e) => { if (e.candidate) this.o.send(id, { k: 'ice', c: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { peer.receiver = e.receiver; this.tune(e.receiver); this.attach(peer, e.streams[0] ?? new MediaStream([e.track])); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (this.peers.get(id) === peer) { this.closePeer(id); this.cooldown.set(id, performance.now() + 3000); }
      }
    };
    this.peers.set(id, peer);
    if (initiator) void this.offer(peer);
    return peer;
  }

  /** Ask the browser for the smallest playout buffer so speech arrives with as little delay as possible. */
  private tune(r: RTCRtpReceiver) {
    const x = r as unknown as { jitterBufferTarget?: number | null; playoutDelayHint?: number };
    try { if ('jitterBufferTarget' in x) x.jitterBufferTarget = 0; } catch { /* unsupported */ }
    try { if ('playoutDelayHint' in x) x.playoutDelayHint = 0; } catch { /* unsupported */ }
  }

  private attach(p: Peer, stream: MediaStream) {
    const ctx = this.audio();
    const el = new Audio(); el.srcObject = stream;
    p.el = el;
    const analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    const src = ctx.createMediaStreamSource(stream);
    src.connect(analyser);
    p.analyser = analyser;
    if (VOLUME_WORKS) {
      // Fast path: play straight from the element and control loudness with element.volume (no extra Web Audio hop).
      p.path = 'element'; el.volume = p.gainValue; void el.play().catch(() => {});
    } else {
      // Browsers that ignore element.volume (iOS): route through a GainNode instead.
      p.path = 'webaudio'; el.muted = true; void el.play().catch(() => {});
      const gain = ctx.createGain(); gain.gain.value = p.gainValue;
      src.connect(gain); gain.connect(ctx.destination); p.gain = gain;
    }
  }
  private async offer(p: Peer) {
    try {
      const o = await p.pc.createOffer();
      await p.pc.setLocalDescription(o);
      this.o.send(p.id, { k: 'offer', sdp: o.sdp ?? '' });
    } catch { this.closePeer(p.id); }
  }

  async onSignal(from: string, raw: unknown): Promise<void> {
    const s = parseVoiceSignal(raw);
    if (!s) return;
    let p = this.peers.get(from);
    try {
      if (s.k === 'offer') {
        if (!this.o.allow(from)) return;
        if (p && (p.hasRemote || p.initiator)) { this.closePeer(from); p = undefined; }
        p ??= this.createPeer(from, false);
        await p.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
        p.hasRemote = true;
        const rt = p.pc.getTransceivers()[0];
        if (rt) { rt.direction = 'sendrecv'; p.sender = rt.sender; if (this.track) await rt.sender.replaceTrack(this.track); }
        await this.flush(p);
        const a = await p.pc.createAnswer();
        await p.pc.setLocalDescription(a);
        this.o.send(from, { k: 'answer', sdp: a.sdp ?? '' });
      } else if (s.k === 'answer') {
        if (!p || p.hasRemote) return;
        await p.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp });
        p.hasRemote = true; await this.flush(p);
      } else if (p && s.k === 'ice') {
        if (p.hasRemote) await p.pc.addIceCandidate(s.c).catch(() => {}); else p.pending.push(s.c);
      }
    } catch { this.closePeer(from); }
  }

  private async flush(p: Peer) {
    for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
  }

  closePeer(id: string) {
    const p = this.peers.get(id); if (!p) return;
    this.peers.delete(id);
    p.pc.onicecandidate = null; p.pc.ontrack = null; p.pc.onconnectionstatechange = null;
    p.pc.close();
    p.gain?.disconnect(); p.analyser?.disconnect();
    if (p.el) { p.el.srcObject = null; }
  }
  closeAll() { for (const id of [...this.peers.keys()]) this.closePeer(id); }

  /** Call about 10 times a second. */
  update(me: { x: number; z: number }, others: Located[], muted: ReadonlySet<string>, now = performance.now()) {
    const selfId = this.o.selfId();
    if (!selfId) return;
    for (const p of [...this.peers.values()]) {
      if (isStuck(p.pc.connectionState, now - p.createdAt)) { this.closePeer(p.id); this.cooldown.set(p.id, now + 500); }
    }
    const all = this.mode === 'room';
    const plan = planPeers(me, others, new Set(this.peers.keys()), all ? Infinity : CONNECT_RADIUS, all ? Infinity : DROP_RADIUS);
    for (const id of plan.drop) this.closePeer(id);
    for (const id of plan.connect) {
      if ((this.cooldown.get(id) ?? 0) > now) continue;
      this.createPeer(id, isInitiator(selfId, id));
    }
    const pos = new Map(others.map((o) => [o.id, o]));
    for (const p of this.peers.values()) {
      const o = pos.get(p.id);
      const g = !o || muted.has(p.id) ? 0 : voiceGainIn(this.mode, Math.hypot(o.x - me.x, o.z - me.z));
      p.gainValue = g;
      if (p.el && p.el.paused && p.el.srcObject) { p.el.play().then(() => { p.blocked = false; }, () => { p.blocked = true; }); }   // autoplay can block the first play(): retry until it works
      if (p.gain) p.gain.gain.setTargetAtTime(g, this.audio().currentTime, 0.05);
      else if (p.el && p.path === 'element') p.el.volume = g;
      if (p.analyser) {
        p.analyser.getFloatTimeDomainData(this.buf);
        let sum = 0; for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
        p.level = Math.sqrt(sum / this.buf.length);
      }
    }
  }

  speaking(id: string): boolean { const p = this.peers.get(id); return !!p && p.gainValue > 0 && p.level > SPEAK_LEVEL; }
  info() {
    return [...this.peers.values()].map((p) => ({ id: p.id, state: p.pc.connectionState, ice: p.pc.iceConnectionState, playing: !!p.el && !p.el.paused, blocked: p.blocked, gain: p.gainValue, level: p.level, path: p.path, jb: (p.receiver as unknown as { jitterBufferTarget?: number | null } | null)?.jitterBufferTarget ?? null }));
  }
  /** Bytes of audio received from a peer, from WebRTC stats. */
  async received(id: string): Promise<number> {
    const p = this.peers.get(id); if (!p) return 0;
    let n = 0; (await p.pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') n += r.bytesReceived ?? 0; });
    return n;
  }
}
export { CONNECT_RADIUS, DROP_RADIUS };







