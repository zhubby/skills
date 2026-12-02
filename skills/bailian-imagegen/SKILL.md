---
name: bailian-imagegen
description: "通过阿里云百炼生成或编辑位图。用户指定百炼、DashScope 或百炼千问图像模型，要求文生图、参考图生成、改图或生成透明图像时使用。"
---

# 百炼图像生成

## 生成与编辑

1. 新建图像用 `generate`，也可用 `--image` 提供风格、构图或主体参考。修改已有图像用 `edit`，将待修改图像作为第一个 `--image` 传入。多张输入按传入顺序编号，在提示词中说明每张图的用途。
2. 提示词写明主体、用途、构图和风格。图中必须出现的文字逐字保留。改图时写明要改的部分和要保留的细节。提示词已经定稿时，可用 `--no-prompt-extend` 关闭百炼的提示词改写。
3. 用 Python 3 运行本技能的 `scripts/image_gen.py`。默认使用 `qwen-image-3.0-pro`。用户指定模型时用 `--model`。需要透明背景时，优先用 `qwen-image-2.1-pro` 或 `qwen-image-2.1-turbo`，在提示词中明确要求透明背景。用实际像素确认透明效果后再交付。
4. 同一提示词的多个变体用 `--n`，范围为 1–6。不同素材分别提交各自的提示词。用户指定分辨率时用 `--size 宽x高`，省略时由模型选择。
5. 优先保存到用户指定的路径。项目素材保存到对应的素材目录。仅预览时可保存到临时目录，并在对话中展示成图。脚本逐行返回 PNG 的本地路径。检查主体、构图、文字及编辑中应保留的细节。需要迭代时调整出现偏差的部分，并使用新文件名保存。

从技能目录运行以下命令，或将脚本路径替换为已安装技能中的实际路径。

```bash
python3 scripts/image_gen.py generate \
  --prompt '山间木屋的清晨，暖色室内灯光，横构图' \
  --size 1536x1024 --output ./cabin.png

python3 scripts/image_gen.py edit \
  --image ./product.png --prompt '将背景改成浅灰，保留产品外形、颜色和原有文字' \
  --output ./product-edited.png
```

## 配置百炼

- 将对应地域的 API Key 配置为环境变量 `DASHSCOPE_API_KEY`。脚本只从环境读取密钥。
- 默认使用北京 `cn-beijing`。新加坡用 `--region ap-southeast-1` 或设置 `BAILIAN_REGION`。北京和新加坡各自使用本地域的 API Key。
- 使用百炼业务空间专属域名时，传入 `--workspace-id` 或设置 `BAILIAN_WORKSPACE_ID`。省略业务空间 ID 时使用该地域的 DashScope 公用域名。
- 需要核对尺寸、参考图限制、返回字段或排查服务错误时，读取 [百炼 API 参考](references/dashscope.md)。
