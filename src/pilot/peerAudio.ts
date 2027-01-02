// Local audio only. No external ICE/TURN provider, no audio upload or recording.
export class PeerAudio {
  readonly pc: RTCPeerConnection;
  readonly remote = new MediaStream();
  private closed = false;
  readonly local: MediaStream;
  constructor(local: MediaStream) {
    this.local = local;
    this.pc = new RTCPeerConnection({
      iceServers: [],
      bundlePolicy: "max-bundle",
    });
    local.getAudioTracks().forEach((track) => this.pc.addTrack(track, local));
    this.pc.addEventListener("track", (e) => {
      if (
        !this.closed &&
        e.track.kind === "audio" &&
        !this.remote.getTracks().some((t) => t.id === e.track.id)
      )
        this.remote.addTrack(e.track);
    });
  }
  async gather() {
    if (this.pc.iceGatheringState === "complete") return;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.pc.removeEventListener("icegatheringstatechange", change);
        resolve();
      };
      const change = () => {
        if (this.pc.iceGatheringState === "complete") done();
      };
      const timer = setTimeout(done, 5000);
      this.pc.addEventListener("icegatheringstatechange", change);
      change();
    });
  }
  async offer() {
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await this.gather();
    if (!this.pc.localDescription) throw new Error("Offre audio indisponible.");
    return this.pc.localDescription.toJSON();
  }
  async answer(offer: RTCSessionDescriptionInit) {
    await this.pc.setRemoteDescription(offer);
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await this.gather();
    if (!this.pc.localDescription)
      throw new Error("Réponse audio indisponible.");
    return this.pc.localDescription.toJSON();
  }
  async receiveAnswer(answer: RTCSessionDescriptionInit) {
    if (!this.pc.remoteDescription) await this.pc.setRemoteDescription(answer);
  }
  get connected() {
    return !this.closed && this.pc.connectionState === "connected";
  }
  mute(muted: boolean) {
    this.local.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }
  async inboundBytes() {
    const report = await this.pc.getStats();
    let bytes = 0;
    report.forEach((row) => {
      if (
        row.type === "inbound-rtp" &&
        (row.kind === "audio" || row.mediaType === "audio")
      )
        bytes += Number(row.bytesReceived || 0);
    });
    return bytes;
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.local.getTracks().forEach((t) => t.stop());
    this.remote.getTracks().forEach((t) => t.stop());
    this.pc.close();
  }
}
