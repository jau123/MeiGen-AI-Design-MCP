# Remote workflow composition

Use the caller's existing MeiGen connection and live tool schemas. Native HTTP and the npm 4.0 bridge call the same service. Preserve the approved prompt, model, ratio, references, count and budget. BYOK/local-file workflows stay on meigen@3.4.0 unless the user chooses migration.

1. Read list_models/list_skills for current inputs, capabilities and prices.
2. Prepare real supported reference URLs/uploads; the remote server cannot read local paths.
3. Persist one requestId and exact inputs per logical step before submission. Use wait=false when supported.
4. After interruption, query check_generation/check_skill with the same requestId or returned ID. Follow nextAction; never invent a replacement paid job as a retry.
5. Chain actual completed URLs into dependent steps. The caller bounds concurrency and reserves estimated in-flight costs; backend limits remain authoritative. No atomic multi-step budget is promised.
6. Return structured results, handles, partial failures and refunds. The host owns preview/download. Saving a favorite requires explicit intent or prior opt-in.

## Model choices

- **Midjourney.** Keep the model ID returned by `list_models`. Choose a version from `capabilities.midjourney.versions` and carry the same version, quality and references through `preview_generation` and submission. An explicit `--v` or `--niji` in the prompt takes precedence. A legacy quality-only request keeps version 8.2.
- **Nano Banana 3.** When listed, generate a still or send the latest image as a reference for another edit. MCP offers 1K, 2K and 4K raster output. Desktop canvas supports editable layers at 1K or 2K. A complex composition can mix raster objects, paths and editable text. Layer count varies, and shadows follow only where the SVG links them to an object. Address an object by its appearance in the reference image. Layer IDs belong to the canvas document.
- **8K.** Nano 3’s dedicated upscale operation requires over about 2.1 MP or a longest edge of at least 4,096 px for a direct 8K upscale. The current MCP tools expose no Nano 3 8K operation. Offer an available tier and its quote when the user asks for 8K.

See [migration](MIGRATION.md) and live server instructions. Historical local composition examples remain in the v3.4.0 Git tag.
