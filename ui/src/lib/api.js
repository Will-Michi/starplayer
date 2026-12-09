import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

export const api = {
  status: () => invoke("status"),
  playFile: (path) => invoke("play_file", { path }),
  pause: () => invoke("pause"),
  resume: () => invoke("resume"),
  seek: (seconds) => invoke("seek", { seconds }),
  setVolume: (volume) => invoke("set_volume", { volume }),

  async pickAudioFile() {
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: "Audio",
          extensions: ["mp3", "flac", "ogg", "wav", "m4a", "aac"],
        },
      ],
    });
    return typeof selected === "string" ? selected : null;
  },
};