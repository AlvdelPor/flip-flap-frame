// Obsluga polaczenia Web Bluetooth z ESP32
const BLE_CONFIG = {
  deviceName: 'FlipFlapFrame',
  serviceUUID: '4fafc201-1fb5-459e-8fcc-c5c9c331914b',
  cmdUUID: 'beb5483e-36e1-4688-b7f5-ea07361b26a8',
  stateUUID: '1c95d5e3-d8f7-413a-bf3d-7a2e5d7be87e'
};

class FrameBLE {
  constructor() {
    this.device = null;
    this.cmdChar = null;
    this.stateChar = null;
    this.connected = false;
    this.encoder = new TextEncoder();
    this.decoder = new TextDecoder();
    this.writeQueue = Promise.resolve();

    this.onState = null;
    this.onConnectionChange = null;
  }

  isSupported() {
    return Boolean(navigator.bluetooth);
  }

  async connect() {
    if (!this.isSupported()) {
      throw new Error('Use Chrome on Android for BLE');
    }

    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ name: BLE_CONFIG.deviceName }],
      optionalServices: [BLE_CONFIG.serviceUUID]
    });

    this.device.addEventListener('gattserverdisconnected', () => {
      this._handleDisconnect();
    });

    const server = await this.device.gatt.connect();
    const service = await server.getPrimaryService(BLE_CONFIG.serviceUUID);

    this.cmdChar = await service.getCharacteristic(BLE_CONFIG.cmdUUID);
    this.stateChar = await service.getCharacteristic(BLE_CONFIG.stateUUID);

    await this.stateChar.startNotifications();
    this.stateChar.addEventListener('characteristicvaluechanged', (event) => {
      const raw = this.decoder.decode(event.target.value).trim();
      this._parseState(raw);
    });

    this.connected = true;
    if (this.onConnectionChange) this.onConnectionChange(true);

    // Pobierz aktualny stan ramki od razu po polaczeniu
    await this.send('SYNC');
  }

  disconnect() {
    if (this.device && this.device.gatt.connected) {
      this.device.gatt.disconnect();
    } else {
      this._handleDisconnect();
    }
  }

  send(command) {
    if (!this.connected || !this.cmdChar) {
      return Promise.reject(new Error('Not connected'));
    }

    // Kolejkowanie zapisow zapobiega bledom GATT przy szybkich kliknieciach
    this.writeQueue = this.writeQueue.then(async () => {
      const payload = this.encoder.encode(command);
      if (this.cmdChar.properties.writeWithoutResponse) {
        await this.cmdChar.writeValueWithoutResponse(payload);
      } else {
        await this.cmdChar.writeValue(payload);
      }
    }).catch((err) => {
      console.warn('BLE send error:', err);
    });

    return this.writeQueue;
  }

  _parseState(raw) {
    // Format z ESP32: photo,intervalSec,isMoving,demoActive,remSec
    const parts = raw.split(',').map(Number);
    if (parts.length < 5 || parts.some(Number.isNaN)) return;

    if (this.onState) {
      this.onState({
        photo: parts[0],
        interval: parts[1],
        moving: parts[2] === 1,
        demo: parts[3] === 1,
        remaining: parts[4]
      });
    }
  }

  _handleDisconnect() {
    this.connected = false;
    this.cmdChar = null;
    this.stateChar = null;
    if (this.onConnectionChange) this.onConnectionChange(false);
  }
}

window.frameBLE = new FrameBLE();