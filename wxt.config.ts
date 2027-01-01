import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  srcDir: "src",
  publicDir: "public",
  modules: ["@wxt-dev/module-react"],
  vite: () => ({
    plugins: [tailwindcss() as never],
  }),
  manifest: {
    name: "BITS Assignment Tracker",
    short_name: "BITS Tracker",
    description:
      "Track BITS Pilani B.Sc. CS Coursera assignments, deadlines, grades, and live sessions in one place.",
    icons: {
      16: "icon/16.png",
      32: "icon/32.png",
      48: "icon/48.png",
      128: "icon/128.png",
    },
    permissions: ["storage", "alarms", "notifications"],
    host_permissions: ["https://www.coursera.org/*"],
    action: {
      default_title: "BITS Assignment Tracker",
      default_icon: {
        16: "icon/16.png",
        32: "icon/32.png",
        48: "icon/48.png",
        128: "icon/128.png",
      },
    },
  },
});
