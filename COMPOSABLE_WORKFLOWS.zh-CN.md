# 远程工作流组合

复用调用方已有的 MeiGen 连接及实时工具 schema。原生 HTTP 与 npm 4.0 连接桥使用同一服务；保留已确认的 prompt、模型、比例、参考图、数量和预算。BYOK/本地文件工作流继续使用 meigen@3.4.0，除非用户明确选择迁移。

1. 使用 list_models/list_skills 获取当前输入约束、能力和价格。
2. 通过支持的上传方式或真实 URL 准备参考文件，远程端无法读取本机路径。
3. 每个逻辑步骤提交前持久化 requestId 与精确参数；支持时使用 wait=false。
4. 中断后用原 requestId 或返回的 ID 查询 check_generation/check_skill，遵从 nextAction，不盲目新建付费任务。
5. 将实际完成的 URL 传给后续步骤；调用方控制并发并预留在途成本，后端限制仍有效，不保证跨步骤原子预算。
6. 返回结果、任务句柄、部分失败和退款状态，由宿主负责预览/下载。收藏需明确意图或事先授权。

## 模型选择

- **视频时长。** 先选分辨率。若 `capabilities.video.durationsByResolution` 列出该分辨率，只选对应秒数。其余分辨率按 `outputDuration` 选择。
- **Midjourney。** 通用和 Niji 共用 `list_models` 返回的 `midjourney`。读取 `capabilities.midjourney.versions` 和 `defaultVersion`，用 `midjourneyOptions.version` 选择版本。目录提供 `"9"` 时，选择该版本可用 `resolution` 指定 `1K` 或 `2K`，无需传旧质量档。提示词中的 `--v`、`--version` 或 `--niji` 优先。显示版本名称（如 `v9`），提交对应值（如 `"9"`）。新请求中，菜单已下架的旧版本自动升级到同系列最新版。v7 和 Niji 7 仍然可选。风格参考或个性化配置与版本冲突时，服务端可移除冲突项后重试。恢复请求时保留原请求 ID 和参数。`preview_generation` 报价与正式提交时使用同一版本、质量和参考图。仅指定旧质量档的请求沿用 8.2。
- **Nano Banana 3。** 目录中有此模型时，可生成静态图，也可用最近一次的结果作参考图继续编辑。桌面画布支持 1K、2K 可编辑分层。复杂画面可混合位图、路径和可编辑文字，层数因图而异，阴影能否随动取决于 SVG 中的关联。用参考图中的外观指明修改对象，图层 ID 仅在画布文档内有效。
- **8K 普通图。** 当前模型的 `extra_config.resolutions` 列出 `8K` 时，用 `resolution: "8K"` 生成普通图或编辑参考图，并从 `extra_config.pricing["8K"]` 读取单价。MCP 暂未提供将已有图片放大到 8K 的专用超分操作。

### Nano Banana 3 积分

| 操作 | 1K | 2K | 4K | 8K |
| --- | ---: | ---: | ---: | ---: |
| 在 MCP 生成或编辑位图，每张 | 12 | 15 | 28 | 70 |
| 在桌面 Web 生成可编辑分层图或拆分已有图片，每张 | 48 | 60 | — | — |
| 在桌面画布对已有分层图应用 AI 批注，每次提交 | 32 | 40 | — | — |

OAuth 登录后，提交前用所选分辨率和张数调用 `preview_generation` 获取总价。使用旧版 API 密钥时，从 `list_models` 返回的 `extra_config.pricing` 读取所选分辨率的单价，再乘以张数，此时账户余额仍待核实。在画布上，可以给多个图层写批注，一起点「应用修改」只收一次。移动、缩放、旋转、调色、改可编辑文字、保存和下载均免费。

参阅 [迁移说明](MIGRATION.md)和实时服务端指引。历史本地工作流保留在 v3.4.0 Git 标签。
