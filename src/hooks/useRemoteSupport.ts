import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RemoteControlAction,
  RemoteHint,
  RemotePointer,
  RemoteRole,
  RemoteSessionStatus,
  SharedSeniorSnapshot,
  WebRtcSignalPayload,
} from '../types/remoteSupport';
import { getWebSocketUrl } from '../utils/apiBase';

interface UseRemoteSupportOptions {
  snapshot: SharedSeniorSnapshot;
  onRemoteControlAction: (action: RemoteControlAction) => void;
  onRemoteHintReceived: (hint: RemoteHint) => void;
  onRemotePointerReceived: (pointer: RemotePointer) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function useRemoteSupport({
  snapshot,
  onRemoteControlAction,
  onRemoteHintReceived,
  onRemotePointerReceived,
}: UseRemoteSupportOptions) {
  const [role, setRole] = useState<RemoteRole>('none');
  const [status, setStatus] = useState<RemoteSessionStatus>('idle');
  const [sessionCode, setSessionCode] = useState<string>('');
  const [helperName, setHelperName] = useState<string>('');
  const [pendingHelperName, setPendingHelperName] = useState<string>('');
  const [allowControl, setAllowControlState] = useState<boolean>(false);
  const [remoteSnapshot, setRemoteSnapshot] = useState<SharedSeniorSnapshot | null>(null);
  const [activePointer, setActivePointer] = useState<RemotePointer | null>(null);
  const [latestHint, setLatestHint] = useState<RemoteHint | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [screenVideoActive, setScreenVideoActive] = useState<boolean>(false);
  const [remoteVideoStream, setRemoteVideoStream] = useState<MediaStream | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pointerTimerRef = useRef<number | null>(null);
  const snapshotRef = useRef<SharedSeniorSnapshot>(snapshot);
  const onControlRef = useRef(onRemoteControlAction);
  const onHintRef = useRef(onRemoteHintReceived);
  const onPointerRef = useRef(onRemotePointerReceived);

  snapshotRef.current = snapshot;
  onControlRef.current = onRemoteControlAction;
  onHintRef.current = onRemoteHintReceived;
  onPointerRef.current = onRemotePointerReceived;

  const stopWebRtc = useCallback((notifyPeer = false) => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setScreenVideoActive(false);
    setRemoteVideoStream(null);
    if (notifyPeer && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'webrtc:signal',
          payload: { kind: 'stop' } satisfies WebRtcSignalPayload,
        })
      );
    }
  }, []);

  const closeSocket = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
  }, []);

  const showPointerBriefly = useCallback((pointer: RemotePointer) => {
    setActivePointer(pointer);
    if (pointerTimerRef.current !== null) {
      window.clearTimeout(pointerTimerRef.current);
    }
    pointerTimerRef.current = window.setTimeout(() => {
      setActivePointer(null);
      pointerTimerRef.current = null;
    }, 6500);
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const handleWebRtcSignal = useCallback(
    async (payload: WebRtcSignalPayload, currentRole: RemoteRole) => {
      if (payload.kind === 'stop') {
        stopWebRtc(false);
        return;
      }

      if (payload.kind === 'offer' && payload.sdp && currentRole === 'helper') {
        stopWebRtc(false);
        const pc = new RTCPeerConnection(RTC_CONFIG);
        pcRef.current = pc;

        pc.ontrack = (event) => {
          const [stream] = event.streams;
          if (stream) {
            setRemoteVideoStream(stream);
            setScreenVideoActive(true);
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            sendWs({
              type: 'webrtc:signal',
              payload: { kind: 'ice', candidate: event.candidate.toJSON() },
            });
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
            setRemoteVideoStream(null);
            setScreenVideoActive(false);
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWs({
          type: 'webrtc:signal',
          payload: { kind: 'answer', sdp: answer },
        });
        return;
      }

      if (payload.kind === 'answer' && payload.sdp && currentRole === 'senior' && pcRef.current) {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        return;
      }

      if (payload.kind === 'ice' && payload.candidate && pcRef.current) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(payload.candidate));
        } catch {
          // Ignore stale ICE candidates
        }
      }
    },
    [sendWs, stopWebRtc]
  );

  const openSocket = useCallback(
    (nextRole: RemoteRole, onOpenSend: () => Record<string, unknown>) => {
      stopWebRtc(false);
      closeSocket();
      setErrorMessage('');
      setStatusMessage('');

      const wsUrl = getWebSocketUrl('/ws/remote');
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      setRole(nextRole);

      ws.onopen = () => {
        ws.send(JSON.stringify(onOpenSend()));
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = typeof msg.type === 'string' ? msg.type : '';

        if (type === 'senior:created' && typeof msg.code === 'string') {
          setSessionCode(msg.code);
          setStatus('waiting_for_helper');
          setAllowControlState(false);
          setStatusMessage('Ihr Hilfe-Code ist bereit. Teilen Sie ihn mit einer vertrauten Person.');
          return;
        }

        if (type === 'senior:helper_request' && typeof msg.helperName === 'string') {
          setPendingHelperName(msg.helperName);
          setStatus('approval_needed');
          return;
        }

        if (type === 'senior:helper_rejected_ack' || type === 'session:helper_cancelled') {
          setPendingHelperName('');
          setStatus('waiting_for_helper');
          return;
        }

        if (type === 'helper:waiting_approval' && typeof msg.code === 'string') {
          setSessionCode(msg.code);
          setStatus('waiting_for_approval');
          setStatusMessage('Anfrage gesendet. Der Senior muss die Hilfe jetzt auf seinem Gerät bestätigen.');
          return;
        }

        if (type === 'helper:rejected') {
          setStatus('idle');
          setRole('none');
          setErrorMessage(
            typeof msg.message === 'string'
              ? msg.message
              : 'Die Anfrage wurde abgelehnt.'
          );
          closeSocket();
          return;
        }

        if (type === 'session:connected') {
          setPendingHelperName('');
          if (typeof msg.helperName === 'string') setHelperName(msg.helperName);
          if (typeof msg.code === 'string') setSessionCode(msg.code);
          setAllowControlState(Boolean(msg.allowControl));
          if (msg.snapshot && typeof msg.snapshot === 'object') {
            setRemoteSnapshot(msg.snapshot as SharedSeniorSnapshot);
          }
          setStatus('connected');
          setErrorMessage('');
          setStatusMessage('Verbindung hergestellt.');
          return;
        }

        if (type === 'helper:state_sync' && msg.snapshot && typeof msg.snapshot === 'object') {
          setRemoteSnapshot(msg.snapshot as SharedSeniorSnapshot);
          return;
        }

        if (type === 'session:control_updated') {
          setAllowControlState(Boolean(msg.allowControl));
          return;
        }

        if (type === 'senior:pointer' && msg.pointer && typeof msg.pointer === 'object') {
          const pointer = msg.pointer as RemotePointer;
          showPointerBriefly(pointer);
          onPointerRef.current(pointer);
          return;
        }

        if (type === 'helper:pointer_ack' && msg.pointer && typeof msg.pointer === 'object') {
          showPointerBriefly(msg.pointer as RemotePointer);
          return;
        }

        if (type === 'senior:hint' && msg.hint && typeof msg.hint === 'object') {
          const hint = msg.hint as RemoteHint;
          setLatestHint(hint);
          onHintRef.current(hint);
          return;
        }

        if (type === 'helper:hint_ack' && msg.hint && typeof msg.hint === 'object') {
          setLatestHint(msg.hint as RemoteHint);
          return;
        }

        if (type === 'senior:control' && msg.action && typeof msg.action === 'object') {
          onControlRef.current(msg.action as RemoteControlAction);
          return;
        }

        if (type === 'webrtc:signal' && msg.payload && typeof msg.payload === 'object') {
          void handleWebRtcSignal(msg.payload as WebRtcSignalPayload, nextRole);
          return;
        }

        if (type === 'session:helper_left') {
          stopWebRtc(false);
          setHelperName('');
          setAllowControlState(false);
          setStatus('waiting_for_helper');
          setStatusMessage(
            typeof msg.reason === 'string'
              ? msg.reason
              : 'Der Helfer hat die Verbindung getrennt.'
          );
          return;
        }

        if (type === 'session:ended') {
          stopWebRtc(false);
          setStatus('idle');
          setRole('none');
          setSessionCode('');
          setHelperName('');
          setPendingHelperName('');
          setAllowControlState(false);
          setRemoteSnapshot(null);
          setLatestHint(null);
          setActivePointer(null);
          setStatusMessage(
            typeof msg.reason === 'string' ? msg.reason : 'Fernhilfe beendet.'
          );
          closeSocket();
          return;
        }

        if (type === 'session:error' && typeof msg.message === 'string') {
          setErrorMessage(msg.message);
        }
      };

      ws.onerror = () => {
        setErrorMessage('Verbindung zum Fernhilfe-Server konnte nicht hergestellt werden.');
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
      };
    },
    [closeSocket, handleWebRtcSignal, showPointerBriefly, stopWebRtc]
  );

  // Sync senior state automatically whenever anything changes during active session
  useEffect(() => {
    if (role === 'senior' && (status === 'connected' || status === 'waiting_for_helper' || status === 'approval_needed')) {
      sendWs({
        type: 'senior:state_sync',
        snapshot,
      });
    }
  }, [role, status, snapshot, sendWs]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pointerTimerRef.current !== null) {
        window.clearTimeout(pointerTimerRef.current);
      }
      stopWebRtc(false);
      closeSocket();
    };
  }, [closeSocket, stopWebRtc]);

  const startSeniorSession = useCallback(() => {
    openSocket('senior', () => ({
      type: 'senior:create',
      snapshot: snapshotRef.current,
    }));
  }, [openSocket]);

  const approveHelper = useCallback(
    (approved: boolean) => {
      sendWs({ type: 'senior:approve_helper', approved });
    },
    [sendWs]
  );

  const setAllowControl = useCallback(
    (allowed: boolean) => {
      sendWs({ type: 'senior:set_control', allowControl: allowed });
    },
    [sendWs]
  );

  const joinAsHelper = useCallback(
    (code: string, name: string) => {
      const cleanCode = code.replace(/\s+/g, '');
      setHelperName(name.trim() || 'Angehörige');
      openSocket('helper', () => ({
        type: 'helper:join',
        code: cleanCode,
        helperName: name.trim() || 'Angehörige',
      }));
    },
    [openSocket]
  );

  const sendPointer = useCallback(
    (xPercent: number, yPercent: number, label = 'Hier tippen') => {
      sendWs({ type: 'helper:pointer', xPercent, yPercent, label });
    },
    [sendWs]
  );

  const sendHint = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      sendWs({ type: 'helper:hint', text: text.trim() });
    },
    [sendWs]
  );

  const sendControlAction = useCallback(
    (action: RemoteControlAction) => {
      sendWs({ type: 'helper:control', action });
    },
    [sendWs]
  );

  const startScreenVideoShare = useCallback(async () => {
    setErrorMessage('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setErrorMessage(
        'Echte Bildschirmaufnahme wird in diesem Browser nicht unterstützt. Die Live-Spiegelung der App ist bereits aktiv.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      stopWebRtc(false);
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
        track.onended = () => {
          stopWebRtc(true);
        };
      });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'webrtc:signal',
            payload: { kind: 'ice', candidate: event.candidate.toJSON() },
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendWs({
        type: 'webrtc:signal',
        payload: { kind: 'offer', sdp: offer },
      });
      setScreenVideoActive(true);
    } catch {
      setErrorMessage(
        'Bildschirmfreigabe wurde abgebrochen oder ist im Vorschaufenster eingeschränkt. Die Live-Spiegelung von Milo Help.me bleibt aktiv.'
      );
    }
  }, [sendWs, stopWebRtc]);

  const endSession = useCallback(() => {
    sendWs({ type: 'session:end' });
    stopWebRtc(false);
    closeSocket();
    setRole('none');
    setStatus('idle');
    setSessionCode('');
    setHelperName('');
    setPendingHelperName('');
    setAllowControlState(false);
    setRemoteSnapshot(null);
    setLatestHint(null);
    setActivePointer(null);
    setErrorMessage('');
  }, [closeSocket, sendWs, stopWebRtc]);

  const dismissHint = useCallback(() => {
    setLatestHint(null);
  }, []);

  return {
    role,
    status,
    sessionCode,
    helperName,
    pendingHelperName,
    allowControl,
    remoteSnapshot,
    activePointer,
    latestHint,
    errorMessage,
    statusMessage,
    screenVideoActive,
    remoteVideoStream,
    startSeniorSession,
    approveHelper,
    setAllowControl,
    joinAsHelper,
    sendPointer,
    sendHint,
    sendControlAction,
    startScreenVideoShare,
    stopScreenVideoShare: () => stopWebRtc(true),
    endSession,
    dismissHint,
  };
}
