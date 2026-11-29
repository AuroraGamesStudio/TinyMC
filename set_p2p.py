#!/usr/bin/env python3
"""设置自建联机服务器地址（写进 src/js/netconfig.js 的 NET_CONFIG.p2p）。

联机（本地房间的信令 + /api/p2p/has）只连这个地址；其余功能仍用 NET_CONFIG.rooms
（原作者服务器）。地址可以是一个：

  wss://你的域名          ← 推荐：HTTPS 反代，浏览器不会拦截
  ws://IP:8780           ← 只在本地/HTTP 页面可用（HTTPS 页面会被混合内容拦截）

用法：
  python3 set_p2p.py wss://mc.example.com
  python3 set_p2p.py --show
  python3 set_p2p.py --clear
改完记得重新打包：python3 build_payload.py && python3 pack_for_toy.py
"""
import os
import re
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
NETCONFIG = os.path.join(BASE, "src", "js", "netconfig.js")


def read():
    with open(NETCONFIG, encoding="utf-8") as f:
        return f.read()


def current(text):
    m = re.search(r"\bp2p:\s*'([^']*)'", text)
    return m.group(1) if m else None


def write(url):
    text = read()
    if current(text) is None:
        sys.exit("netconfig.js 里找不到 p2p 字段")
    text = re.sub(r"(\bp2p:\s*)'[^']*'", lambda m: m.group(1) + "'" + url + "'", text, count=1)
    with open(NETCONFIG, "w", encoding="utf-8") as f:
        f.write(text)


def main():
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        print(__doc__)
        return
    if args[0] == "--show":
        print("p2p =", repr(current(read())))
        return
    if args[0] == "--clear":
        write("")
        print("已清空 p2p（联机会回退到 NET_CONFIG.rooms）")
        return
    url = args[0].strip().rstrip("/")
    if not re.match(r"^(wss?|https?)://[^\s'\"<>]+$", url):
        sys.exit("地址要是 wss:// / ws:// / https:// / http:// 开头，例如 wss://mc.example.com")
    # 统一带协议：ws -> 服务端拼接 /p2p，https 也会被代码换成 wss，这里只做提示
    write(url)
    print("p2p =", url)
    if url.startswith("http"):
        print("提示：代码会把 http(s) 自动换成 ws(s)，效果一样")
    if url.startswith("ws://"):
        print("注意：Toy 页面是 HTTPS，浏览器会拦截 ws:// 明文连接，请优先用 wss://")
    print("下一步：python3 build_payload.py && python3 pack_for_toy.py")


if __name__ == "__main__":
    main()
