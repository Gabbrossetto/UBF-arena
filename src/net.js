// Native P2P Online Multiplayer via PeerJS (WebRTC DataChannel — 100% static GitHub Pages compatible)
const ROOM_PREFIX = 'kof-arena-p2p-';
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

export class OnlineClient {
  constructor({ onStatus, onMessage, onPeerConnected, onPeerDisconnected, onPing }) {
    this.onStatus = onStatus || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onPeerConnected = onPeerConnected || (() => {});
    this.onPeerDisconnected = onPeerDisconnected || (() => {});
    this.onPing = onPing || (() => {});

    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest' | null
    this.roomCode = '';
    this.pingMs = 0;
    this._pingTimer = null;
  }

  get connected() {
    return Boolean(this.conn && this.conn.open);
  }

  _ensurePeerLib() {
    if (typeof window.Peer === 'undefined') {
      this.onStatus('Biblioteca online indisponível (verifique sua conexão com a internet).', 'error');
      return false;
    }
    return true;
  }

  _genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  createRoom() {
    if (!this._ensurePeerLib()) return;
    this.disconnect();
    this.role = 'host';
    this.roomCode = this._genCode();
    const peerId = ROOM_PREFIX + this.roomCode;
    this.onStatus(`Criando sala ${this.roomCode}...`, 'wait');

    this.peer = new window.Peer(peerId, {
      config: { iceServers: ICE_SERVERS },
    });

    this.peer.on('open', () => {
      this.onStatus(`Sala ${this.roomCode} aberta! Aguardando oponente...`, 'wait');
    });

    this.peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this._attachConn(conn);
    });

    this.peer.on('error', (err) => {
      const msg = err && err.type === 'unavailable-id'
        ? 'Código em uso, clique em Criar Sala novamente.'
        : `Erro de conexão (${err?.type || 'rede'}). Tente novamente.`;
      this.onStatus(msg, 'error');
    });
  }

  joinRoom(rawCode) {
    if (!this._ensurePeerLib()) return;
    const code = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-4);
    if (code.length < 4) {
      this.onStatus('Digite o código de 4 caracteres da sala (ex: A7K2).', 'error');
      return;
    }
    this.disconnect();
    this.role = 'guest';
    this.roomCode = code;
    this.onStatus(`Conectando à sala ${code}...`, 'wait');

    this.peer = new window.Peer(undefined, {
      config: { iceServers: ICE_SERVERS },
    });

    this.peer.on('open', () => {
      const conn = this.peer.connect(ROOM_PREFIX + code, {
        reliable: false,
        serialization: 'json',
      });
      this._attachConn(conn);
    });

    this.peer.on('error', (err) => {
      const msg = err && err.type === 'peer-unavailable'
        ? `Sala ${code} não encontrada. Confira o código com seu amigo.`
        : `Erro ao conectar (${err?.type || 'rede'}).`;
      this.onStatus(msg, 'error');
    });
  }

  _attachConn(conn) {
    this.conn = conn;

    conn.on('open', () => {
      this.onStatus(`Conectado na sala ${this.roomCode}!`, 'ok');
      this._startPing();
      this.onPeerConnected(this.role, this.roomCode);
    });

    conn.on('data', (data) => {
      if (!data || typeof data !== 'object') return;
      if (data.type === 'ping') {
        this.send({ type: 'pong', t: data.t });
        return;
      }
      if (data.type === 'pong') {
        this.pingMs = Math.max(1, Math.round(performance.now() - data.t));
        this.onPing(this.pingMs);
        return;
      }
      this.onMessage(data);
    });

    conn.on('close', () => {
      this._stopPing();
      this.conn = null;
      this.onStatus('Oponente desconectou da sala.', 'error');
      this.onPeerDisconnected();
    });

    conn.on('error', () => {
      this.onStatus('Falha no canal P2P. Tente reconectar.', 'error');
    });
  }

  _startPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      if (this.connected) {
        this.send({ type: 'ping', t: performance.now() });
      }
    }, 1500);
  }

  _stopPing() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  send(payload) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(payload);
      } catch (_) {}
    }
  }

  disconnect() {
    this._stopPing();
    if (this.conn) {
      try { this.conn.close(); } catch (_) {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
    this.role = null;
    this.roomCode = '';
    this.pingMs = 0;
  }
}
