// App entry. Build the driver (WebGPU when available, else CPU — identical core),
// wire controls + the __LENIA__ hook + the router, and start the render loop.
// Self-contained: styles are injected, fonts are vendored locally (no third-party
// request) — the air-gapped boot still renders an evolving field (AC10).

import { createDriver } from "../sim/gpu/index";
import { createControls } from "./controls";
import { installHook } from "./hook";
import { createRouter } from "./routes";
import { injectStyles } from "./styles";

async function boot(): Promise<void> {
  injectStyles();
  const root = document.getElementById("app");
  if (!root) return;

  const driver = await createDriver({ backend: "auto", size: 128 });
  const controls = createControls(driver);
  installHook(driver, controls);

  const router = createRouter(root, driver, controls);
  router.start();
}

void boot();
