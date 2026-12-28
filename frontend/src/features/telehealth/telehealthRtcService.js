/**
 * Cross-platform WebRTC engine with graceful fallback for Expo Go (no native build required).
 * - Web: Uses browser-native RTCPeerConnection + navigator.mediaDevices.getUserMedia.
 * - Native custom dev build: Detects optional react-native-webrtc if linked.
 * - Expo Go / unsupported runtime: Cleanly runs interactive simulated_stage mode.
 */
import { Platform } from 'react-native';

function detectNativeWebRtc() {
  if (Platform.OS === 'web') return null;
  const g = /** @type {any} */ (globalThis);
  if (g?.RTCPeerConnection && g?.navigator?.mediaDevices?.getUserMedia) {
    return {
      RTCPeerConnection: g.RTCPeerConnection,
      mediaDevices: g.navigator.mediaDevices,
      RTCSessionDescription: g.RTCSessionDescription,
      RTCIceCandidate: g.RTCIceCandidate,
    };
  }
  return null;
}

export function getRtcCapabilities() {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.RTCPeerConnection !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  ) {
    return { mode: 'webrtc_web', supported: true };
  }
  if (detectNativeWebRtc()) {
    return { mode: 'webrtc_native', supported: true };
  }
  return { mode: 'simulated_stage', supported: false };
}

export function classifyNetworkQuality({ rttMs = null, packetLossPct = 0 } = {}) {
  if (rttMs === null || !Number.isFinite(rttMs)) return 'Good';
  if (rttMs < 150 && packetLossPct < 1.5) return 'HD';
  if (rttMs < 350 && packetLossPct < 4) return 'Good';
  return 'Weak';
}

export function createTelehealthRtcController({
  onLocalStream,
  onRemoteStream,
  onIceCandidate,
  onConnectionState,
  onNetworkQuality,
  onError,
} = {}) {
  const caps = getRtcCapabilities();
  let pc = null;
  let localStream = null;
  let remoteStream = null;
  let facingMode = 'user';
  let pendingIce = [];
  let statsTimer = null;

  const getCtor = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return {
        PC: window.RTCPeerConnection,
        SD: window.RTCSessionDescription,
        IC: window.RTCIceCandidate,
        md: navigator.mediaDevices,
      };
    }
    const native = detectNativeWebRtc();
    if (native) {
      return {
        PC: native.RTCPeerConnection,
        SD: native.RTCSessionDescription,
        IC: native.RTCIceCandidate,
        md: native.mediaDevices,
      };
    }
    return null;
  };

  const stopStats = () => {
    if (statsTimer) {
      clearInterval(statsTimer);
      statsTimer = null;
    }
  };

  const startStats = () => {
    stopStats();
    if (!pc || typeof pc.getStats !== 'function') return;
    statsTimer = setInterval(async () => {
      if (!pc) return;
      try {
        const stats = await pc.getStats();
        let rttMs = null;
        let packetsLost = 0;
        let packetsReceived = 0;
        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.currentRoundTripTime != null) {
            rttMs = report.currentRoundTripTime * 1000;
          }
          if (report.type === 'inbound-rtp' && report.kind === 'video') {
            packetsLost += report.packetsLost || 0;
            packetsReceived += report.packetsReceived || 0;
          }
        });
        const total = packetsLost + packetsReceived;
        const packetLossPct = total > 0 ? (packetsLost / total) * 100 : 0;
        onNetworkQuality?.(classifyNetworkQuality({ rttMs, packetLossPct }));
      } catch {
        // Ignore transient stats errors
      }
    }, 3000);
  };

  const initLocalMedia = async ({ video = true, audio = true } = {}) => {
    const api = getCtor();
    if (!api?.md?.getUserMedia) {
      onLocalStream?.(null);
      return { stream: null, videoGranted: false, audioGranted: false, fallbackReason: 'simulated_stage' };
    }

    try {
      const stream = await api.md.getUserMedia({
        video: video
          ? { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }
          : false,
        audio: audio
          ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
          : false,
      });
      localStream = stream;
      onLocalStream?.(stream);
      return { stream, videoGranted: video, audioGranted: audio, fallbackReason: null };
    } catch {
      // Graceful fallback to audio-only when camera permission denied or unavailable
      if (video && audio) {
        try {
          const audioOnly = await api.md.getUserMedia({ video: false, audio: true });
          localStream = audioOnly;
          onLocalStream?.(audioOnly);
          onError?.('Camera unavailable — joined in audio-only mode. Check browser permissions to enable video.');
          return { stream: audioOnly, videoGranted: false, audioGranted: true, fallbackReason: 'audio_only' };
        } catch {
          // Fall through to avatar stage
        }
      }
      onLocalStream?.(null);
      onError?.('Camera & microphone access unavailable. You can continue using Clinical Chat or check permissions.');
      return { stream: null, videoGranted: false, audioGranted: false, fallbackReason: 'permission_denied' };
    }
  };

  const createPeerConnection = (iceServers = []) => {
    const api = getCtor();
    if (!api?.PC) return null;
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      pc = null;
    }
    pendingIce = [];
    const safeServers =
      Array.isArray(iceServers) && iceServers.length > 0
        ? iceServers
        : [{ urls: 'stun:stun.l.google.com:19302' }];
    pc = new api.PC({ iceServers: safeServers });

    if (localStream && typeof localStream.getTracks === 'function') {
      localStream.getTracks().forEach((track) => {
        try {
          pc.addTrack(track, localStream);
        } catch {
          // ignore duplicate track
        }
      });
    }

    pc.ontrack = (event) => {
      const stream = event?.streams?.[0] || null;
      if (stream) {
        remoteStream = stream;
        onRemoteStream?.(stream);
      }
    };

    pc.onicecandidate = (event) => {
      if (event?.candidate) {
        const serialized =
          typeof event.candidate.toJSON === 'function'
            ? event.candidate.toJSON()
            : event.candidate;
        onIceCandidate?.(serialized);
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc?.connectionState || 'new';
      onConnectionState?.(state);
      if (state === 'connected') startStats();
      else if (state === 'disconnected' || state === 'failed' || state === 'closed') {
        stopStats();
        if (state === 'disconnected' || state === 'failed') {
          onNetworkQuality?.('Reconnecting');
        }
      }
    };

    return pc;
  };

  const flushPendingIce = async () => {
    const api = getCtor();
    if (!pc || !api?.IC || !pc.remoteDescription) return;
    while (pendingIce.length > 0) {
      const cand = pendingIce.shift();
      try {
        await pc.addIceCandidate(new api.IC(cand));
      } catch {
        // ignore stale ICE candidate
      }
    }
  };

  const createOffer = async () => {
    if (!pc) return null;
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    return { type: offer.type, sdp: offer.sdp };
  };

  const handleOffer = async (sdpPayload) => {
    const api = getCtor();
    if (!pc || !api?.SD || !sdpPayload) return null;
    await pc.setRemoteDescription(new api.SD(sdpPayload));
    await flushPendingIce();
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    return { type: answer.type, sdp: answer.sdp };
  };

  const handleAnswer = async (sdpPayload) => {
    const api = getCtor();
    if (!pc || !api?.SD || !sdpPayload) return;
    await pc.setRemoteDescription(new api.SD(sdpPayload));
    await flushPendingIce();
  };

  const addIceCandidate = async (candPayload) => {
    const api = getCtor();
    if (!candPayload || !api?.IC) return;
    if (!pc || !pc.remoteDescription) {
      pendingIce.push(candPayload);
      return;
    }
    try {
      await pc.addIceCandidate(new api.IC(candPayload));
    } catch {
      // ignore stale candidate
    }
  };

  const toggleAudio = (enabled) => {
    if (!localStream || typeof localStream.getAudioTracks !== 'function') return;
    localStream.getAudioTracks().forEach((t) => {
      t.enabled = Boolean(enabled);
    });
  };

  const toggleVideo = (enabled) => {
    if (!localStream || typeof localStream.getVideoTracks !== 'function') return;
    localStream.getVideoTracks().forEach((t) => {
      t.enabled = Boolean(enabled);
    });
  };

  const flipCamera = async () => {
    const api = getCtor();
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    facingMode = nextFacing;
    if (!localStream || !api?.md?.getUserMedia) return facingMode;

    try {
      const nextStream = await api.md.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const newTrack = nextStream.getVideoTracks()[0];
      if (!newTrack) return facingMode;

      const oldTracks = localStream.getVideoTracks();
      oldTracks.forEach((t) => {
        localStream.removeTrack(t);
        t.stop();
      });
      localStream.addTrack(newTrack);

      if (pc && typeof pc.getSenders === 'function') {
        const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
        if (sender && typeof sender.replaceTrack === 'function') {
          await sender.replaceTrack(newTrack);
        }
      }
      onLocalStream?.(localStream);
    } catch {
      // Revert facing state quietly if device only has one camera
      facingMode = nextFacing === 'user' ? 'environment' : 'user';
    }
    return facingMode;
  };

  const cleanup = () => {
    stopStats();
    pendingIce = [];
    if (localStream && typeof localStream.getTracks === 'function') {
      localStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    }
    localStream = null;
    remoteStream = null;
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      pc = null;
    }
    onLocalStream?.(null);
    onRemoteStream?.(null);
  };

  return {
    capabilities: caps,
    initLocalMedia,
    createPeerConnection,
    createOffer,
    handleOffer,
    handleAnswer,
    addIceCandidate,
    toggleAudio,
    toggleVideo,
    flipCamera,
    cleanup,
    getFacingMode: () => facingMode,
    getLocalStream: () => localStream,
    getRemoteStream: () => remoteStream,
  };
}
