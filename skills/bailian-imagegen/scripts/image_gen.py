#!/usr/bin/env python3
# [INPUT]: 接收提示词、参考图、输出路径和百炼地域凭据。
# [OUTPUT]: 请求百炼同步生成图像，写入 PNG 并逐行输出本地路径。
# [POS]: 为生成和编辑共用的 CLI，依赖 Python 标准库。
# [PROTOCOL]: Update this header on change, then check AGENTS.md

import argparse
import base64
import binascii
import json
import os
import re
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


DEFAULT_MODEL = "qwen-image-3.0-pro"
MODEL_REFERENCE_LIMITS = {
    DEFAULT_MODEL: 3,
    "qwen-image-3.0": 3,
    "qwen-image-2.1-pro": 10,
    "qwen-image-2.1-turbo": 10,
}
INLINE_IMAGE_MODELS = {DEFAULT_MODEL, "qwen-image-3.0"}
REGIONAL_HOSTS = {
    "cn-beijing": "dashscope.aliyuncs.com",
    "ap-southeast-1": "dashscope-intl.aliyuncs.com",
}
API_PATH = "/api/v1/services/aigc/multimodal-generation/generation"
INPUT_MIME_TYPES = {
    ".bmp": "image/bmp",
    ".gif": "image/gif",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".tif": "image/tiff",
    ".tiff": "image/tiff",
    ".webp": "image/webp",
}
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


class ImageGenError(Exception):
    pass


def image_size(value):
    match = re.fullmatch(r"([1-9][0-9]{0,4})[xX*]([1-9][0-9]{0,4})", value)
    if match:
        width, height = map(int, match.groups())
        if 512**2 <= width * height <= 2048**2 and max(width, height) <= 8 * min(width, height):
            return f"{width}*{height}"
    raise argparse.ArgumentTypeError("使用宽x高，总像素为 512² 至 2048²，宽高比为 1:8 至 8:1。")


def parse_args():
    parser = argparse.ArgumentParser(description="用阿里云百炼生成或编辑图像。")
    commands = parser.add_subparsers(dest="command", required=True)
    for command, help_text in (("generate", "文生图或参考图生成"), ("edit", "编辑已有图像")):
        options = commands.add_parser(command, help=help_text)
        prompts = options.add_mutually_exclusive_group(required=True)
        prompts.add_argument("--prompt", help="图像提示词")
        prompts.add_argument("--prompt-file", type=Path, help="UTF-8 提示词文件")
        options.add_argument("--output", type=Path, required=True, help="输出 PNG 路径")
        options.add_argument("--image", action="append", default=[], help="本地图像或公网 URL，可重复")
        options.add_argument("--model", choices=MODEL_REFERENCE_LIMITS, default=DEFAULT_MODEL)
        options.add_argument("--region", choices=REGIONAL_HOSTS, help="凭据所属地域，默认北京")
        options.add_argument("--workspace-id", help="百炼业务空间 ID")
        options.add_argument("--size", type=image_size, help="输出宽x高，省略时由模型选择")
        options.add_argument("--n", type=int, choices=range(1, 7), default=1, help="同一提示词的输出张数")
        options.add_argument("--negative-prompt", help="负向提示词，适用于千问图像 3.0 系列")
        options.add_argument("--no-prompt-extend", action="store_true", help="关闭百炼提示词改写")
        options.add_argument("--watermark", action="store_true", help="启用百炼水印")
    return parser.parse_args()


def endpoint_for(args):
    region = args.region or os.getenv("BAILIAN_REGION") or "cn-beijing"
    if region not in REGIONAL_HOSTS:
        raise ImageGenError(f"地域须为 {', '.join(REGIONAL_HOSTS)}。")
    workspace = args.workspace_id or os.getenv("BAILIAN_WORKSPACE_ID")
    host = REGIONAL_HOSTS[region]
    if workspace:
        if not re.fullmatch(r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?", workspace):
            raise ImageGenError("业务空间 ID 格式无效。")
        host = f"{workspace}.{region}.maas.aliyuncs.com"
    return f"https://{host}{API_PATH}"


def reference_image(value):
    if value.startswith(("http://", "https://")):
        if not urlsplit(value).hostname:
            raise ImageGenError("参考图 URL 缺少主机名。")
        return value
    path = Path(value).expanduser()
    mime = INPUT_MIME_TYPES.get(path.suffix.lower())
    if not mime or not path.is_file():
        raise ImageGenError(f"参考图不存在或格式不受支持：{path}")
    limit = 10_000_000
    with path.open("rb") as file:
        data = file.read(limit + 1)
    if not data or len(data) > limit:
        raise ImageGenError(f"参考图须为非空图像，且不得超过 10 MB：{path}")
    encoded = base64.b64encode(data).decode("ascii")
    return f"data:{mime};base64,{encoded}"


def request_body(args):
    if args.command == "edit" and not args.image:
        raise ImageGenError("edit 至少需要一个 --image。")
    limit = MODEL_REFERENCE_LIMITS[args.model]
    if len(args.image) > limit:
        raise ImageGenError(f"{args.model} 最多支持 {limit} 张参考图。")
    prompt = args.prompt_file.read_text(encoding="utf-8") if args.prompt_file else args.prompt
    if not prompt.strip():
        raise ImageGenError("提示词不能为空。")
    parameters = {"n": args.n, "prompt_extend": not args.no_prompt_extend, "watermark": args.watermark}
    if args.size:
        parameters["size"] = args.size
    if args.model in INLINE_IMAGE_MODELS:
        parameters["response_format"] = "b64_json"
    if args.negative_prompt is not None:
        if args.model not in INLINE_IMAGE_MODELS:
            raise ImageGenError(f"{args.model} 不支持 --negative-prompt。")
        parameters["negative_prompt"] = args.negative_prompt
    content = [{"image": reference_image(image)} for image in args.image]
    content.append({"text": prompt})
    return {
        "model": args.model,
        "input": {"messages": [{"role": "user", "content": content}]},
        "parameters": parameters,
    }


def api_error(response, status=None):
    details = [f"HTTP {status}"] if status else []
    for key in ("code", "request_id"):
        value = response.get(key)
        if isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9_.:-]{1,100}", value):
            details.append(value)
    return ImageGenError(f"百炼请求失败（{'，'.join(details) or '接口返回错误'}）。")


def generate_images(endpoint, key, body):
    request = Request(endpoint, data=json.dumps(body).encode("utf-8"), method="POST")
    request.add_header("Content-Type", "application/json")
    request.add_unredirected_header("Authorization", f"Bearer {key}")
    try:
        with urlopen(request, timeout=600) as response:
            result = json.load(response)
    except HTTPError as error:
        with error:
            try:
                details = json.load(error)
            except (ValueError, OSError):
                details = {}
        raise api_error(details if isinstance(details, dict) else {}, error.code) from None
    except (URLError, TimeoutError):
        raise ImageGenError("无法完成百炼请求，请检查网络或请求状态。") from None
    except ValueError:
        raise ImageGenError("百炼返回了无法解析的响应。") from None

    if not isinstance(result, dict):
        raise ImageGenError("百炼响应格式无效。")
    if result.get("code"):
        raise api_error(result)
    try:
        images = [
            item["image"]
            for choice in result["output"]["choices"]
            for item in choice["message"]["content"]
            if "image" in item
        ]
    except (KeyError, TypeError):
        images = []
    count = body["parameters"]["n"]
    if len(images) != count or not all(isinstance(image, str) for image in images):
        request_id = result.get("request_id", "未知")
        raise ImageGenError(f"百炼未返回所需的 {count} 张图像。请求 ID：{request_id}")
    return images


def image_bytes(image):
    if image.startswith("data:image/png;base64,"):
        try:
            data = base64.b64decode(image.split(",", 1)[1], validate=True)
        except binascii.Error:
            raise ImageGenError("百炼返回的 Base64 图像无效。") from None
    elif image.startswith("https://"):
        try:
            with urlopen(image, timeout=60) as response:
                data = response.read()
        except (URLError, TimeoutError):
            raise ImageGenError("下载百炼生成的图像失败。") from None
    else:
        raise ImageGenError("百炼返回的图像地址或数据格式无效。")
    if not data.startswith(PNG_SIGNATURE):
        raise ImageGenError("百炼返回的文件不是 PNG 图像。")
    return data


def output_paths(output, count):
    output = output.expanduser().absolute()
    if output.suffix.lower() != ".png":
        raise ImageGenError("输出路径须使用 .png 扩展名。")
    if count == 1:
        return [output]
    return [output.with_name(f"{output.stem}-{index}{output.suffix}") for index in range(1, count + 1)]


def save_images(images, destinations):
    directory = destinations[0].parent
    directory.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".bailian-imagegen-", dir=directory) as folder:
        staged = []
        for index, image in enumerate(images):
            path = Path(folder) / f"{index}.png"
            path.write_bytes(image_bytes(image))
            staged.append(path)
        published = []
        try:
            for path, destination in zip(staged, destinations):
                os.link(path, destination)
                published.append(destination)
        except OSError:
            for destination in published:
                destination.unlink(missing_ok=True)
            raise


def main():
    args = parse_args()
    try:
        destinations = output_paths(args.output, args.n)
        for path in destinations:
            if path.exists() or path.is_symlink():
                raise ImageGenError(f"输出路径已存在：{path}")
        key = os.getenv("DASHSCOPE_API_KEY", "").strip()
        if not key:
            raise ImageGenError("请配置百炼地域对应的 DASHSCOPE_API_KEY 环境变量。")
        body = request_body(args)
        images = generate_images(endpoint_for(args), key, body)
        save_images(images, destinations)
    except (ImageGenError, UnicodeError, OSError) as error:
        print(f"错误：{error}", file=sys.stderr)
        return 1
    for path in destinations:
        print(path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
