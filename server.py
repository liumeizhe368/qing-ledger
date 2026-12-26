import http.server
import socket
import socketserver
import os

PORT = 8765
DIRECTORY = os.path.dirname(os.path.abspath(__file__))


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".webmanifest": "application/manifest+json",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)


def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


if __name__ == "__main__":
    lan_ip = get_lan_ip()
    print("=" * 56)
    print("  轻账本 (QingLedger) 本地预览服务已启动！")
    print("=" * 56)
    print(f"  电脑访问地址:  http://localhost:{PORT}")
    print(f"  手机同一Wi-Fi访问:  http://{lan_ip}:{PORT}")
    print("-" * 56)
    print("  提示：")
    print("  1. 手机和电脑连接同一个 Wi-Fi，在手机浏览器输入上面的地址即可体验。")
    print("  2. 想长期脱离电脑离线使用，建议免费部署到 Cloudflare Pages / Vercel。")
    print("  按 Ctrl+C 可随时停止服务。")
    print("=" * 56)
    with socketserver.TCPServer(("0.0.0.0", PORT), QuietHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务已停止。")
