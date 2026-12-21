# Remote workflow composition

Use the caller's existing MeiGen connection and live tool schemas. Native HTTP and the npm 4.0 bridge call the same service. Preserve the approved prompt, model, ratio, references, count and budget. BYOK/local-file workflows stay on meigen@3.4.0 unless the user chooses migration.

1. Read list_models/list_skills for current inputs, capabilities and prices.
2. Prepare real supported reference URLs/uploads; the remote server cannot read local paths.
3. Persist one requestId and exact inputs per logical step before submission. Use wait=false when supported.
4. After interruption, query check_generation/check_skill with the same requestId or returned ID. Follow nextAction; never invent a replacement paid job as a retry.
5. Chain actual completed URLs into dependent steps. The caller bounds concurrency and reserves estimated in-flight costs; backend limits remain authoritative. No atomic multi-step budget is promised.
6. Return structured results, handles, partial failures and refunds. The host owns preview/download. Saving a favorite requires explicit intent or prior opt-in.

## Model choices

- **Video duration.** Choose the resolution first. If `capabilities.video.durationsByResolution` lists it, use one of the durations for that resolution. Otherwise follow `outputDuration`.
- **Midjourney.** Use the same `midjourney` ID from `list_models` for standard and Niji images. Read `capabilities.midjourney.versions` and `defaultVersion`. Select the version with `midjourneyOptions.version`. For version `"9"` when listed, choose `1K` or `2K` via `resolution` and omit the legacy quality preset. An inline `--v`, `--version` or `--niji` takes precedence. Display the version label (for example, `v9`) and submit its value (`"9"`). On new requests, older versions removed from the menu automatically use the latest version in the same family. Both v7 and Niji 7 remain available. If a style reference or profile conflicts with the selected version, the server can retry without that field. Keep the original request ID and inputs for recovery. Keep the same version, quality and references for `preview_generation` and submission. A legacy quality-only request keeps 8.2.
- **Nano Banana 3.** When listed, generate a still or send the latest image as a reference for another edit. Desktop canvas supports editable layers at 1K or 2K. A complex composition can mix raster objects, paths and editable text. Layer count varies, and shadows follow only where the SVG links them to an object. Address an object by its appearance in the reference image. Layer IDs belong to the canvas document.
- **8K raster output.** When the model’s `extra_config.resolutions` lists `8K`, pass `resolution: "8K"` to generate an image or edit a reference. Quote `extra_config.pricing["8K"]` per image. MCP does not offer the separate operation for upscaling an existing image to 8K.

### Nano Banana 3 credits

| Action | 1K | 2K | 4K | 8K |
| --- | ---: | ---: | ---: | ---: |
| Generate or edit a raster image through MCP, per image | 12 | 15 | 28 | 70 |
| Generate an editable layered image or split an existing image in desktop Web, per image | 48 | 60 | — | — |
| Apply AI comments to an existing layered image in the desktop canvas, per submission | 32 | 40 | — | — |

With OAuth, use `preview_generation` to quote the selected resolution and image count before submitting. With a legacy API key, multiply the selected resolution’s `extra_config.pricing` rate from `list_models` by the requested image count. The account balance remains unverified. In the canvas, applying comments to several layers together incurs one charge. Moving, scaling, rotating, adjusting colors, editing an editable text layer, saving and downloading are free.

See [migration](MIGRATION.md) and live server instructions. Historical local composition examples remain in the v3.4.0 Git tag.
