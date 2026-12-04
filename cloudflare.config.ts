// Carrot Flight as one Worker: public/ is served as static assets, src/worker.ts answers /ws and /info,
// and the Relay Durable Object carries the multiplayer.
import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
	worker: {
		name: "carrot-flight",
		compatibilityDate: "2026-09-25",   // the newest date the pinned local runtime supports
		entrypoint: "./src/worker.ts",
		// no custom domain yet, so carrot-flight.<subdomain>.workers.dev is the one URL; previews stay off
		workersDev: false,                // dev URLs off: flying.olemart.in is the only URL
		domains: ["flying.olemart.in"],
		previewUrls: false,
		assets: { notFoundHandling: "none" },
		env: {
			RELAY: bindings.durableObject({ worker: "carrot-flight", exportName: "Relay" }),
		},
		exports: {
			Relay: exports.durableObject({ storage: "sqlite" }),
		},
	},
});
