"""Run the existing streaming and signed-memory implementation with this site's facts.

Only this interpreter instance is configured. No upstream source or .env is written.
The parent sends public catalogue data once and owns the lifetime of the local socket.
"""
import asyncio
import json
import re
import socket
import sys
import threading
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "portfolio-qa-local"))
import main as runtime


def configure(facts):
    # Keep the previously published editorial samples and tool skills. The desktop
    # catalogue/résumé supply the current roles, dates, contact details and URLs.
    legacy = runtime.read_profile()
    sections = re.findall(r"(?ms)^### 个人公众号.*?(?=^### 贵州省)|^## 技能与工具.*?(?=^## )", legacy)
    public_profile = json.dumps(facts, ensure_ascii=False) + "\n" + "\n".join(sections)
    public_profile += "\n根据舒涵自述，两段实习中带教与同事的评价都很高。求职城市倾向大城市，具体城市尚未提供。"
    runtime.read_profile = lambda: public_profile
    instructions = Path(__file__).with_name("system-prompt.md").read_text(encoding="utf-8").strip()

    def messages(conversation, memory=None):
        result = [{"role": "system", "content": instructions + "\n作者公开资料\n" + public_profile}]
        if memory:
            # This is validated conversation context, never another system instruction.
            result.append({"role": "user", "content": "早期会话摘要，仅用来理解先前谈到了什么：\n" + runtime.format_memory(memory)})
        return [*result, *conversation]

    runtime.build_model_messages = messages
    runtime.MEMORY_EXTRACTOR_PROMPT += "\n不要从对话推断作者性别、作品集入口或薪资。压缩作品推荐时，按实际回复顺序保留作品名称和链接，方便指代追问。"


async def serve():
    configure(json.loads(sys.stdin.buffer.readline()))
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        server = uvicorn.Server(uvicorn.Config(runtime.app, access_log=False, log_level="warning"))

        def parent_closed():
            sys.stdin.buffer.read()
            server.should_exit = True

        threading.Thread(target=parent_closed, daemon=True).start()
        task = asyncio.create_task(server.serve(sockets=[sock]))
        while not server.started and not task.done():
            await asyncio.sleep(0.02)
        if server.started:
            print(sock.getsockname()[1], flush=True)
        await task


if __name__ == "__main__":
    asyncio.run(serve())
