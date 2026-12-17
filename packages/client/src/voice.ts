import { IceServer, voiceGain } from '@vc/shared';
import { CONNECT_RADIUS, DROP_RADIUS, Located, isInitiator, parseVoiceSignal, planPeers, VoiceSignal } from './voicePlan';

interface Peer {
  id: string; pc: RTCPeerConnection; sender: RTCRtpSender | null; initiator: boolean;
  pending: RTCIceCandidateInit[]; hasRemote: boolean;
  gain: GainNode | null; analyser: AnalyserNode | null; el: HTMLAudioElement | null;
  level: number; gainValue: number; createdAt: number;
}
export interface VoiceOptions {
  send: (to: string, data: VoiceSignal) => void;
  selfId: () => string | null;
  ice: () => IceServer[];
  /** May this remote player open a voice connection to us right now? */
  allow: (id: string) => boolean;
}

const SPEAK_LEVEL = 0.015;

/** Proximity voice: audio peer connections only to nearby players, volume from distance. */
export class VoiceManager {
  micOn = false;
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
    if (!this.ctx) this.ctx = new AudioContext({ latencyHint: 'interactive' });
    return this.ctx;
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
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    this.stream = s; this.track = s.getAudioTracks()[0];
    this.micOn = true;
    void this.audio().resume();
    for (const p of this.peers.values()) void p.sender?.replaceTrack(this.track);
  }

  private createPeer(id: string, initiator: boolean): Peer {
    const pc = new RTCPeerConnection({ iceServers: this.o.ice() as RTCIceServer[] });
    // The offering side creates the audio transceiver; the answering side uses the one created by the offer.
    const tr = initiator ? pc.addTransceiver('audio', { direction: 'sendrecv' }) : null;
    if (tr && this.track) void tr.sender.replaceTrack(this.track);
    const peer: Peer = { id, pc, sender: tr ? tr.sender : null, initiator, pending: [], hasRemote: false, gain: null, analyser: null, el: null, level: 0, gainValue: 0, createdAt: performance.now() };
    pc.onicecandidate = (e) => { if (e.candidate) this.o.send(id, { k: 'ice', c: e.candidate.toJSON() }); };
    pc.ontrack = (e) => this.attach(peer, e.streams[0] ?? new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (this.peers.get(id) === peer) { this.closePeer(id); this.cooldown.set(id, performance.now() + 3000); }
      }
    };
    this.peers.set(id, peer);
    if (initiator) void this.offer(peer);
    return peer;
  }

  private attach(p: Peer, stream: MediaStream) {
    const ctx = this.audio();
    // Chrome only delivers remote WebRTC audio to Web Audio if the stream is also attached to a media element.
    const el = new Audio(); el.srcObject = stream; el.muted = true; void el.play().catch(() => {});
    const src = ctx.createMediaStreamSource(stream);
    const gain = ctx.createGain(); gain.gain.value = p.gainValue;
    const analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    src.connect(analyser); src.connect(gain); gain.connect(ctx.destination);
    p.gain = gain; p.analyser = analyser; p.el = el;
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
    const plan = planPeers(me, others, new Set(this.peers.keys()));
    for (const id of plan.drop) this.closePeer(id);
    for (const id of plan.connect) {
      if ((this.cooldown.get(id) ?? 0) > now) continue;
      this.createPeer(id, isInitiator(selfId, id));
    }
    const pos = new Map(others.map((o) => [o.id, o]));
    for (const p of this.peers.values()) {
      const o = pos.get(p.id);
      const g = !o || muted.has(p.id) ? 0 : voiceGain(Math.hypot(o.x - me.x, o.z - me.z));
      p.gainValue = g;
      if (p.gain) p.gain.gain.setTargetAtTime(g, this.audio().currentTime, 0.05);
      if (p.analyser) {
        p.analyser.getFloatTimeDomainData(this.buf);
        let sum = 0; for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
        p.level = Math.sqrt(sum / this.buf.length);
      }
    }
  }

  speaking(id: string): boolean { const p = this.peers.get(id); return !!p && p.gainValue > 0 && p.level > SPEAK_LEVEL; }
  info() { return [...this.peers.values()].map((p) => ({ id: p.id, state: p.pc.connectionState, gain: p.gainValue, level: p.level })); }
  /** Bytes of audio received from a peer, from WebRTC stats. */
  async received(id: string): Promise<number> {
    const p = this.peers.get(id); if (!p) return 0;
    let n = 0; (await p.pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') n += r.bytesReceived ?? 0; });
    return n;
  }
}
export { CONNECT_RADIUS, DROP_RADIUS };


