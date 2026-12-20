# -*- coding: utf-8 -*-
"""用本机 Chrome 无头渲染 art/*.html -> icon.png / poster.png（2 倍分辨率）"""
import os
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
SCALE = 2

JOBS = [("art/icon.html", "icon.png", 1080, 1080),
        ("art/poster.html", "poster.png", 1080, 1440)]


def render(src, out, w, h):
    src_path = os.path.join(ROOT, src).replace("\\", "/")
    out_path = os.path.join(ROOT, out)
    subprocess.run([
        CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
        "--force-device-scale-factor=%d" % SCALE,
        "--virtual-time-budget=3000",
        "--window-size=%d,%d" % (w, h),
        "--screenshot=%s" % out_path,
        "file:///" + src_path,
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(out, os.path.getsize(out_path) // 1024, "KB")


for job in JOBS:
    render(*job)
