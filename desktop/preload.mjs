import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('vyutpattiDesktop', {
  platform: process.platform,
  packaged: true,
});
