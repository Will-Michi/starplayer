import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

export const api = {
  status: () => invoke("status"),
  playFile: (path) => invoke("play_file", { path }),
  pause: () => invoke("pause"),
  resume: () => invoke("resume"),
  seek: (seconds) => invoke("seek", { seconds }),
  setVolume: (volume) => invoke("set_volume", { volume }),
  scanFolder: (path) => invoke("scan_folder", { path }),

  async pickFolder() {
    const selected = await open({ directory: true, multiple: false });
    return typeof selected === "string" ? selected : null;
  },
};