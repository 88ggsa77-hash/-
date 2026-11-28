// IndexedDB Local Persistence Layer for Sada (صدى)
const DB_NAME = 'sada_music_db';
const DB_VERSION = 1;

class SadaDatabase {
  constructor() {
    this.db = null;
  }

  async open() {
    if (this.db) return this.db;
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains('tracks')) {
          const trackStore = db.createObjectStore('tracks', { keyPath: 'id' });
          trackStore.createIndex('album', 'album', { unique: false });
          trackStore.createIndex('artist', 'artist', { unique: false });
          trackStore.createIndex('folder', 'folder', { unique: false });
          trackStore.createIndex('isFavorite', 'isFavorite', { unique: false });
          trackStore.createIndex('addedAt', 'addedAt', { unique: false });
          trackStore.createIndex('lastPlayedAt', 'lastPlayedAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('playlists')) {
          const playlistStore = db.createObjectStore('playlists', { keyPath: 'id' });
          playlistStore.createIndex('createdAt', 'createdAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('lyrics')) {
          db.createObjectStore('lyrics', { keyPath: 'trackId' });
        }

        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        resolve(this.db);
      };

      request.onerror = () => reject(request.error);
    });
  }

  async tx(storeName, mode, operation) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = operation(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async getAllTracks() {
    const items = await this.tx('tracks', 'readonly', (store) => store.getAll());
    return (items || []).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  }

  async getTrack(id) {
    return this.tx('tracks', 'readonly', (store) => store.get(id));
  }

  async putTrack(track) {
    return this.tx('tracks', 'readwrite', (store) => store.put(track));
  }

  async deleteTrack(id) {
    await this.tx('tracks', 'readwrite', (store) => store.delete(id));
    await this.tx('lyrics', 'readwrite', (store) => store.delete(id));
    const playlists = await this.getAllPlaylists();
    for (const pl of playlists) {
      if (pl.trackIds.includes(id)) {
        pl.trackIds = pl.trackIds.filter((tid) => tid !== id);
        await this.putPlaylist(pl);
      }
    }
  }

  async toggleFavorite(id) {
    const track = await this.getTrack(id);
    if (!track) return null;
    track.isFavorite = !track.isFavorite;
    await this.putTrack(track);
    return track;
  }

  async recordPlay(id) {
    const track = await this.getTrack(id);
    if (!track) return null;
    track.playCount = (track.playCount || 0) + 1;
    track.lastPlayedAt = Date.now();
    await this.putTrack(track);
    return track;
  }

  async getAllPlaylists() {
    const items = await this.tx('playlists', 'readonly', (store) => store.getAll());
    return (items || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  async putPlaylist(playlist) {
    return this.tx('playlists', 'readwrite', (store) => store.put(playlist));
  }

  async deletePlaylist(id) {
    return this.tx('playlists', 'readwrite', (store) => store.delete(id));
  }

  async getLyrics(trackId) {
    return this.tx('lyrics', 'readonly', (store) => store.get(trackId));
  }

  async putLyrics(trackId, rawLrc, lines) {
    return this.tx('lyrics', 'readwrite', (store) =>
      store.put({
        trackId,
        rawLrc,
        lines,
        updatedAt: Date.now()
      })
    );
  }

  async getMeta(key, defaultValue = null) {
    const record = await this.tx('meta', 'readonly', (store) => store.get(key));
    return record ? record.value : defaultValue;
  }

  async setMeta(key, value) {
    return this.tx('meta', 'readwrite', (store) => store.put({ key, value }));
  }
}

export const db = new SadaDatabase();
