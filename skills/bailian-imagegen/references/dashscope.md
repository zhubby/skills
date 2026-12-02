# 百炼千问图像 API

## 模型与参数

| 模型 | 参考图上限 | 输出 |
| --- | --- | --- |
| `qwen-image-3.0-pro` | 3 | 默认模型。支持负向提示词。 |
| `qwen-image-3.0` | 3 | 平衡质量和响应时间。支持负向提示词。 |
| `qwen-image-2.1-pro` | 10 | 图生图可按提示词生成普通或透明 PNG。 |
| `qwen-image-2.1-turbo` | 10 | 图生图支持透明 PNG，适合优先考虑速度的任务。 |

- `--image` 接受 JPG、JPEG、PNG、BMP、TIFF、WebP、GIF 本地文件或公网 HTTP(S) URL。百炼要求单张输入最多 10 MB，宽高各为 1–8000 像素，长边与短边之比最多 10:1。本地路径经 Base64 编码后随请求提交。
- `--size` 接受 `宽x高`，例如 `1536x1024`。总像素为 `512²` 至 `2048²`，宽高比为 `1:8` 至 `8:1`。脚本转换为百炼使用的 `宽*高`。省略时由模型选择。
- `--prompt-file` 读取 UTF-8 提示词。`--watermark` 添加百炼水印。`--negative-prompt` 适用于 3.0 系列。
- `--n 1` 使用给定的 `.png` 路径。`--n 2` 对 `scene.png` 生成 `scene-1.png` 和 `scene-2.png`。如果路径已存在，选用新的输出文件名。

## 请求契约

脚本向地域域名的 `/api/v1/services/aigc/multimodal-generation/generation` 同步发送 `POST`。请求以 `Authorization: Bearer` 认证。`input.messages[0].content` 保留参考图顺序，并在末尾加入一个 `text` 条目。

| 地域 | 公用域名 | 业务空间专属域名 |
| --- | --- | --- |
| `cn-beijing` | `dashscope.aliyuncs.com` | `{WorkspaceId}.cn-beijing.maas.aliyuncs.com` |
| `ap-southeast-1` | `dashscope-intl.aliyuncs.com` | `{WorkspaceId}.ap-southeast-1.maas.aliyuncs.com` |

响应中的图像位于 `output.choices[].message.content[].image`。3.0 系列通过 `parameters.response_format=b64_json` 返回 Data URL。2.1 系列返回有效期 24 小时的签名 URL。脚本在同一次运行中将图像保存到本地。

## 故障诊断

- 认证失败时，核对 API Key、业务空间和地域是否对应。
- 参数错误时，核对模型、参考图数量和尺寸。如果模型在当前业务空间不可用，核对百炼控制台的模型开通状态。
- 服务报错时，记录错误码和请求 ID。请求超时后，先确认服务端状态再决定是否重跑，避免重复生成。

[千问图像生成与编辑 API](https://help.aliyun.com/zh/model-studio/qwen-image-generation-and-editing-api-reference) · [获取百炼 API Key](https://help.aliyun.com/zh/model-studio/get-api-key) · [错误码](https://help.aliyun.com/zh/model-studio/error-code)
